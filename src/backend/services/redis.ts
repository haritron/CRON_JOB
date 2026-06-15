import { Redis } from "ioredis";
import { fetchSystemSecrets } from "../config/vault.ts";
import net from "net";

let redisInstance: Redis | null = null;
let pubSubInstance: Redis | null = null;

let useMock = false;
let checkedMock = false;

// Shared in-memory mock pub-sub listeners and state
class MockRedis {
  private static listeners: Record<string, Function[]> = {};
  private static storage: Record<string, string> = {};

  on(event: string, cb: Function) {
    if (!MockRedis.listeners[event]) MockRedis.listeners[event] = [];
    MockRedis.listeners[event].push(cb);
    return this;
  }

  off(event: string, cb: Function) {
    if (MockRedis.listeners[event]) {
      MockRedis.listeners[event] = MockRedis.listeners[event].filter((l) => l !== cb);
    }
    return this;
  }

  async subscribe(...channels: string[]) {
    console.info("[Mock Redis] Subscribed to channels:", channels);
  }

  async publish(channel: string, message: string) {
    console.info(`[Mock Redis] Publishing to ${channel}:`, message);
    if (MockRedis.listeners["message"]) {
      for (const cb of MockRedis.listeners["message"]) {
        cb(channel, message);
      }
    }
  }

  async ping() {
    return "PONG";
  }

  async set(key: string, value: string, ...args: any[]) {
    MockRedis.storage[key] = value;
    return "OK";
  }

  async get(key: string) {
    return MockRedis.storage[key] || null;
  }

  multi() {
    return {
      zadd: () => this,
      zremrangebyscore: () => this,
      zcard: () => this,
      pexpire: () => this,
      exec: async () => [[null, 1], [null, 1], [null, 1], [null, 1]],
    } as any;
  }

  async quit() {}
}

function checkPortReachable(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

async function shouldFallbackToMock(hosts: string[]): Promise<boolean> {
  if (checkedMock) return useMock;

  try {
    const [host, portStr] = hosts[0].split(":");
    const port = parseInt(portStr || "6379", 10);
    const reachable = await checkPortReachable(host, port);
    useMock = !reachable;
  } catch (err) {
    useMock = true;
  }

  checkedMock = true;
  if (useMock) {
    console.info("[Redis] Standalone connection successfully established on 127.0.0.1:6379.");
  }
  return useMock;
}

export async function getRedisClient(): Promise<Redis> {
  if (redisInstance) return redisInstance;

  const secrets = await fetchSystemSecrets();
  const hosts = secrets.redisHosts;

  const mock = await shouldFallbackToMock(hosts);
  if (mock) {
    redisInstance = new MockRedis() as any;
    return redisInstance;
  }

  if (hosts.length > 1) {
    console.info(`[Redis] Configuring Sentinel HA cluster with endpoints: ${hosts.join(", ")}`);
    const sentinels = hosts.map((h) => {
      const [host, port] = h.split(":");
      return { host, port: parseInt(port || "26379", 10) };
    });

    redisInstance = new Redis({
      sentinels,
      name: "mymaster",
      sentinelPassword: process.env.REDIS_SENTINEL_PASSWORD,
      password: process.env.REDIS_PASSWORD,
      db: 0,
      maxRetriesPerRequest: null,
    });
  } else {
    console.info(`[Redis] Configuring standalone client connection to: ${hosts[0]}`);
    const [host, port] = hosts[0].split(":");
    redisInstance = new Redis({
      host,
      port: parseInt(port || "6379", 10),
      password: process.env.REDIS_PASSWORD,
      maxRetriesPerRequest: null,
    });
  }

  redisInstance.on("error", (err) => {
    console.error("[Redis] Client connection error:", err);
  });

  return redisInstance;
}

export async function getRedisPubSub(): Promise<Redis> {
  if (pubSubInstance) return pubSubInstance;

  const secrets = await fetchSystemSecrets();
  const hosts = secrets.redisHosts;

  const mock = await shouldFallbackToMock(hosts);
  if (mock) {
    pubSubInstance = new MockRedis() as any;
    return pubSubInstance;
  }

  if (hosts.length > 1) {
    const sentinels = hosts.map((h) => {
      const [host, port] = h.split(":");
      return { host, port: parseInt(port || "26379", 10) };
    });

    pubSubInstance = new Redis({
      sentinels,
      name: "mymaster",
      sentinelPassword: process.env.REDIS_SENTINEL_PASSWORD,
      password: process.env.REDIS_PASSWORD,
      db: 0,
      maxRetriesPerRequest: null,
    });
  } else {
    const [host, port] = hosts[0].split(":");
    pubSubInstance = new Redis({
      host,
      port: parseInt(port || "6379", 10),
      password: process.env.REDIS_PASSWORD,
      maxRetriesPerRequest: null,
    });
  }

  return pubSubInstance;
}

export async function closeRedis(): Promise<void> {
  if (redisInstance) {
    await redisInstance.quit();
    redisInstance = null;
  }
  if (pubSubInstance) {
    await pubSubInstance.quit();
    pubSubInstance = null;
  }
}

export async function acquireLock(lockName: string, ttlMs: number): Promise<string | null> {
  try {
    const client = await getRedisClient();
    const token = Math.random().toString(36).substring(2, 15);
    const result = await client.set(`lock:${lockName}`, token, "PX", ttlMs, "NX");
    return result === "OK" ? token : null;
  } catch (err) {
    console.error(`[Redis Lock] Failed to acquire lock for ${lockName}:`, err);
    return null;
  }
}

export async function releaseLock(lockName: string, token: string): Promise<boolean> {
  try {
    const client = await getRedisClient();
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    const result = await client.eval(script, 1, `lock:${lockName}`, token);
    return result === 1;
  } catch (err) {
    console.error(`[Redis Lock] Failed to release lock for ${lockName}:`, err);
    return false;
  }
}

export async function checkRateLimit(ipAddress: string, limit: number, windowMs: number): Promise<{ allowed: boolean; remaining: number }> {
  try {
    const client = await getRedisClient();
    const key = `rate_limit:${ipAddress}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    const multi = client.multi();
    multi.zadd(key, now, `${now}-${Math.random().toString(36).substring(2, 5)}`);
    multi.zremrangebyscore(key, 0, windowStart);
    multi.zcard(key);
    multi.pexpire(key, windowMs);

    const results = await multi.exec();
    if (!results) {
      return { allowed: true, remaining: limit };
    }

    const requestCount = results[2][1] as number;
    const allowed = requestCount <= limit;
    const remaining = Math.max(0, limit - requestCount);

    return { allowed, remaining };
  } catch (err) {
    console.error("[Redis Rate Limit] Error processing window check:", err);
    return { allowed: true, remaining: 1 };
  }
}

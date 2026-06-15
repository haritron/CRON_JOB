import os from "os";
import { exec } from "child_process";
import { promisify } from "util";
import { getRedisClient } from "../backend/services/redis.ts";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";

dotenv.config();

const execAsync = promisify(exec);
const AGENT_ID = process.env.AGENT_ID || `agent_${os.hostname()}_${Math.random().toString(36).substring(2, 7)}`;
const HEARTBEAT_INTERVAL = 10000; // 10 seconds

let redisClient: any = null;
let heartbeatTimer: NodeJS.Timeout | null = null;

async function getRedisConnection(): Promise<any> {
  if (redisClient) return redisClient;
  redisClient = await getRedisClient();
  return redisClient;
}

// Read CPU/Memory telemetry metrics
function getSystemMetrics() {
  const cpus = os.cpus();
  let totalCpu = 0;
  cpus.forEach((cpu) => {
    const total = Object.values(cpu.times).reduce((a, b) => a + b, 0);
    const idle = cpu.times.idle;
    totalCpu += (total - idle) / total;
  });
  const cpuUsage = (totalCpu / cpus.length) * 100;

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memUsage = ((totalMem - freeMem) / totalMem) * 100;

  return {
    cpuUsage: Math.round(cpuUsage * 10) / 10,
    memUsage: Math.round(memUsage * 10) / 10,
  };
}

async function sendHeartbeat() {
  try {
    const redis = await getRedisConnection();
    const metrics = getSystemMetrics();

    const heartbeatPayload = {
      agentId: AGENT_ID,
      hostname: os.hostname(),
      ipAddress: getLocalIpAddress(),
      timestamp: new Date().toISOString(),
      status: "ONLINE",
      ...metrics,
    };

    // Publish heartbeat event for real-time dashboard listeners
    await redis.publish("agent:heartbeat", JSON.stringify(heartbeatPayload));
    
    // Store latest state in Redis cache with 30s expiration
    await redis.set(`agent:state:${AGENT_ID}`, JSON.stringify(heartbeatPayload), "EX", 30);
    
    console.debug(`[Agent ${AGENT_ID}] Heartbeat sent. CPU: ${metrics.cpuUsage}%, MEM: ${metrics.memUsage}%`);
  } catch (err: any) {
    console.error(`[Agent ${AGENT_ID}] Failed sending heartbeat:`, err?.message || err);
  }
}

function getLocalIpAddress(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "127.0.0.1";
}

export function startAgent() {
  console.info(`[Agent ${AGENT_ID}] Initializing SRE monitoring agent...`);
  
  // Dispatch initial heartbeat
  sendHeartbeat();
  
  // Set up execution timer loop
  heartbeatTimer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);
}

export function stopAgent() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (redisClient) {
    if (typeof redisClient.quit === "function") {
      redisClient.quit();
    }
    redisClient = null;
  }
  console.info(`[Agent ${AGENT_ID}] Agent shutdown completed.`);
}

// Run agent directly if executing file
const isMain = () => {
  try {
    const mainPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
    const modulePath = fileURLToPath(import.meta.url);
    return mainPath === modulePath;
  } catch {
    return false;
  }
};

if (isMain()) {
  startAgent();
  
  process.on("SIGINT", () => {
    stopAgent();
    process.exit(0);
  });
}

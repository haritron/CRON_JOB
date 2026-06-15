import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyWebSocket from "@fastify/websocket";
import fastifyJwt from "@fastify/jwt";
import fastifyCookie from "@fastify/cookie";
import path from "path";
import fs from "fs";

import { fetchSystemSecrets } from "./src/backend/config/vault.ts";
import { getRedisClient, getRedisPubSub, checkRateLimit } from "./src/backend/services/redis.ts";
import { getPrismaClient } from "./src/backend/services/db.ts";
import { runTemporalWorker } from "./src/backend/temporal/worker.ts";
import { startAgent } from "./src/agent/agent.ts";
import { runKafkaConsumer } from "./src/backend/services/kafkaConsumer.ts";

// Routes Imports
import { authRoutes } from "./src/backend/routes/auth.ts";
import { jobRoutes } from "./src/backend/routes/jobs.ts";
import { telemetryRoutes } from "./src/backend/routes/telemetry.ts";
import { metricsRoutes } from "./src/backend/routes/metrics.ts";
import { healthRoutes } from "./src/backend/routes/health.ts";

async function buildServer() {
  const secrets = await fetchSystemSecrets();
  const PORT = parseInt(process.env.PORT || "3000", 10);

  const fastify = Fastify({
    logger: {
      level: "info",
      serializers: {
        req(request) {
          return {
            method: request.method,
            url: request.url,
            ip: request.ip,
          };
        },
      },
    },
  });

  // 1. Setup CORS Protection
  await fastify.register(cors, {
    origin: true,
    credentials: true,
  });

  // 1.5 Setup Sliding-Window Rate Limiting for all API endpoints
  fastify.addHook("preHandler", async (request, reply) => {
    if (request.url.startsWith("/api")) {
      const ip = request.ip;
      const { allowed, remaining } = await checkRateLimit(ip, 100, 60000); // 100 requests per minute
      
      reply.header("X-RateLimit-Limit", 100);
      reply.header("X-RateLimit-Remaining", remaining);
      
      if (!allowed) {
        reply.status(429).send({
          error: "TOO_MANY_REQUESTS",
          message: "Rate limit exceeded. Please try again in a minute.",
        });
      }
    }
  });

  // 2. Setup Cookies & JWT Support
  await fastify.register(fastifyCookie);
  await fastify.register(fastifyJwt, {
    secret: secrets.jwtSecret,
    cookie: {
      cookieName: "refreshToken",
      signed: false,
    },
  });

  // 3. Register Native WebSockets plugin
  await fastify.register(fastifyWebSocket);

  // 4. Register REST Endpoints
  await fastify.register(authRoutes, { prefix: "/api/auth" });
  await fastify.register(jobRoutes, { prefix: "/api" });
  await fastify.register(telemetryRoutes, { prefix: "/api" });
  await fastify.register(metricsRoutes);
  await fastify.register(healthRoutes);

  // 5. Native WebSocket Stream Endpoint
  fastify.route({
    method: "GET",
    url: "/ws",
    handler: (connection: any, req) => {
      // Stream handler logic
      console.info("[WS] WebSocket client connection opened.");
    },
    wsHandler: async (connection: any, req) => {
      console.info("[WS] WebSocket upgrade handshaked cleanly.");
      
      const redisPubSub = await getRedisPubSub();
      
      // Subscribe to Redis Pub/Sub channels to bridge real-time updates
      const onMessage = (channel: string, message: string) => {
        connection.socket.send(JSON.stringify({ channel, data: JSON.parse(message) }));
      };
      
      redisPubSub.on("message", onMessage);
      
      // Auto-subscribe to standard streams
      await redisPubSub.subscribe("agent:heartbeat");
      await redisPubSub.subscribe("cron:run:update");
      await redisPubSub.subscribe("alert:trigger");

      connection.socket.on("close", () => {
        console.info("[WS] WebSocket client connection closed.");
        redisPubSub.off("message", onMessage);
      });
      
      connection.socket.on("message", (message) => {
        // Echo validation or ping/pong checks
        const data = message.toString();
        if (data === "ping") {
          connection.socket.send("pong");
        }
      });
    },
  });

  // 6. Integrated static files or SPA router for UI production builds
  const distPath = path.join(process.cwd(), "dist");
  if (fs.existsSync(distPath)) {
    console.info("[Server] Registering static folder delivery handler for production UI build assets.");
    
    const MIME_TYPES: Record<string, string> = {
      ".html": "text/html",
      ".js": "application/javascript",
      ".mjs": "application/javascript",
      ".css": "text/css",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon",
      ".json": "application/json",
      ".woff": "font/woff",
      ".woff2": "font/woff2",
      ".ttf": "font/ttf",
      ".otf": "font/otf",
    };

    // In production, we serve files from dist directory
    fastify.addHook("onRequest", async (request, reply) => {
      const url = request.url.split("?")[0];
      if (url.startsWith("/api") || url.startsWith("/ws") || url.startsWith("/metrics") || url.startsWith("/health")) return;
      
      // Deliver index.html or target asset
      const filePath = path.join(distPath, url === "/" ? "index.html" : url);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const mimeType = MIME_TYPES[ext] || "application/octet-stream";
        const stream = fs.createReadStream(filePath);
        return reply.type(mimeType).send(stream);
      } else {
        const indexFilePath = path.join(distPath, "index.html");
        if (fs.existsSync(indexFilePath)) {
          const indexStream = fs.createReadStream(indexFilePath);
          return reply.type("text/html").send(indexStream);
        }
      }
    });
  }

  // Start Background SRE engines
  await runTemporalWorker();
  startAgent();
  runKafkaConsumer();

  // Listen to interface
  fastify.listen({ port: PORT, host: "0.0.0.0" }, (err, address) => {
    if (err) {
      console.error("Critical server launch failure:", err);
      process.exit(1);
    }
    console.info(`[Server] Observability Engine core listening on ${address}`);
  });
}

buildServer().catch((error) => {
  console.error("Fatal exception during server boot operations:", error);
});

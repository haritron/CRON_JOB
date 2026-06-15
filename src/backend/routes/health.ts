import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { getPrismaClient } from "../services/db.ts";
import { getRedisClient } from "../services/redis.ts";

export const healthRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const prisma = await getPrismaClient();

  // 1. Liveness check (checks if process is running)
  fastify.get("/health/live", async (request, reply) => {
    return reply.status(200).send({ status: "UP" });
  });

  // 2. Readiness check (checks if DB and Redis are fully connected)
  fastify.get("/health/ready", async (request, reply) => {
    let dbStatus = "DOWN";
    let redisStatus = "DOWN";
    let statusCode = 200;

    // Check PostgreSQL
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbStatus = "UP";
    } catch (err: any) {
      dbStatus = `DOWN: ${err?.message || err}`;
      statusCode = 503;
    }

    // Check Redis
    try {
      const redis = await getRedisClient();
      const ping = await redis.ping();
      if (ping === "PONG") {
        redisStatus = "UP";
      } else {
        redisStatus = `DOWN: Unexpected response ${ping}`;
        statusCode = 503;
      }
    } catch (err: any) {
      redisStatus = `DOWN: ${err?.message || err}`;
      statusCode = 503;
    }

    return reply.status(statusCode).send({
      status: statusCode === 200 ? "UP" : "DEGRADED",
      components: {
        database: dbStatus,
        redis: redisStatus,
      },
    });
  });
};

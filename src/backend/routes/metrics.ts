import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { getPrismaClient } from "../services/db.ts";

export const metricsRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const prisma = await getPrismaClient();

  fastify.get("/metrics", async (request, reply) => {
    const memUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();

    // Fetch metric counts from database
    const jobsCount = await prisma.cronJob.count();
    const executionsCount = await prisma.execution.count();
    const activeAgents = await prisma.agent.count({ where: { status: "ONLINE" } });
    const alertsOpen = await prisma.alert.count({ where: { status: "OPEN" } });

    const metrics = [
      `# HELP process_memory_rss_bytes Resident set size in bytes`,
      `# TYPE process_memory_rss_bytes gauge`,
      `process_memory_rss_bytes ${memUsage.rss}`,
      ``,
      `# HELP process_memory_heap_used_bytes Heap used size in bytes`,
      `# TYPE process_memory_heap_used_bytes gauge`,
      `process_memory_heap_used_bytes ${memUsage.heapUsed}`,
      ``,
      `# HELP process_cpu_system_seconds Total system CPU time in seconds`,
      `# TYPE process_cpu_system_seconds counter`,
      `process_cpu_system_seconds ${cpuUsage.system / 1000000}`,
      ``,
      `# HELP cron_jobs_total Total registered cron configurations count`,
      `# TYPE cron_jobs_total gauge`,
      `cron_jobs_total ${jobsCount}`,
      ``,
      `# HELP cron_executions_total Cumulative cron executions count`,
      `# TYPE cron_executions_total counter`,
      `cron_executions_total ${executionsCount}`,
      ``,
      `# HELP active_agents_count Count of online distributed agents`,
      `# TYPE active_agents_count gauge`,
      `active_agents_count ${activeAgents}`,
      ``,
      `# HELP open_alerts_count Count of active unresolved alerts`,
      `# TYPE open_alerts_count gauge`,
      `open_alerts_count ${alertsOpen}`,
    ].join("\n");

    reply.header("Content-Type", "text/plain; version=0.0.4");
    return reply.send(metrics);
  });
};

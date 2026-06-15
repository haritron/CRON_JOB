import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { getPrismaClient } from "../services/db.ts";
import { getTemporalClient } from "../services/temporal.ts";
import { checkPermissions } from "../utils/authGuard.ts";
import { z } from "zod";

const jobCreateSchema = z.object({
  name: z.string().min(3),
  command: z.string(),
  schedule: z.string(),
  description: z.string().optional(),
  slaTimeoutMs: z.number().int().min(1000).default(30000),
  retryPolicy: z.number().int().min(0).default(3),
});

export const jobRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const prisma = await getPrismaClient();

  // Authentication & authorization hook
  fastify.addHook("preHandler", async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch (err) {
      return reply.status(401).send({ error: "Authentication required." });
    }
  });

  // 1. Get all jobs for current Tenant
  fastify.get("/jobs", async (request: any, reply) => {
    const tenantId = request.user.tenantId;
    const jobs = await prisma.cronJob.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
    });
    return reply.send(jobs);
  });

  // 2. Register new cron job
  fastify.post("/jobs", async (request: any, reply) => {
    await checkPermissions(["ADMIN", "OPERATOR"])(request, reply);
    if (reply.sent) return;

    try {
      const { name, command, schedule, description, slaTimeoutMs, retryPolicy } = jobCreateSchema.parse(request.body);
      const tenantId = request.user.tenantId;

      const newJob = await prisma.cronJob.create({
        data: {
          tenantId,
          name,
          command,
          schedule,
          description,
          slaTimeoutMs,
          retryPolicy,
        },
      });

      // Write Audit Log
      await prisma.auditLog.create({
        data: {
          action: "CRON_JOB_CREATE",
          userId: request.user.userId,
          ipAddress: request.ip,
          details: JSON.stringify({ jobId: newJob.id, name: newJob.name }),
        },
      });

      return reply.status(201).send(newJob);
    } catch (err: any) {
      return reply.status(400).send({ error: err?.message || String(err) });
    }
  });

  // 3. Trigger manual cron workflow execution via Temporal
  fastify.post("/jobs/:id/trigger", async (request: any, reply) => {
    await checkPermissions(["ADMIN", "OPERATOR"])(request, reply);
    if (reply.sent) return;

    const tenantId = request.user.tenantId;
    const jobId = request.params.id;

    const job = await prisma.cronJob.findFirst({
      where: { id: jobId, tenantId },
    });

    if (!job) {
      return reply.status(404).send({ error: "Cron Job definition not found." });
    }

    try {
      const temporal = await getTemporalClient();
      const workflowId = `manual-trigger-${jobId}-${Date.now()}`;

      // Start stateful orchestrator workflow
      const handle = await temporal.workflow.start("executeCronJobWorkflow", {
        taskQueue: "cron-observability-queue",
        workflowId,
        args: [
          {
            jobId: job.id,
            tenantId: job.tenantId,
            name: job.name,
            command: job.command,
            schedule: job.schedule,
            slaTimeoutMs: job.slaTimeoutMs,
            retryPolicy: job.retryPolicy,
          },
        ],
      });

      // Log manual trigger action
      await prisma.auditLog.create({
        data: {
          action: "CRON_JOB_TRIGGER",
          userId: request.user.userId,
          ipAddress: request.ip,
          details: JSON.stringify({ jobId: job.id, workflowId }),
        },
      });

      return reply.send({
        message: "Temporal SRE execution workflow successfully dispatched.",
        workflowId,
        runId: handle.firstExecutionRunId,
      });
    } catch (err: any) {
      return reply.status(500).send({ error: "Failed to dispatch workflow.", details: err?.message });
    }
  });

  // 4. Delete cron job
  fastify.delete("/jobs/:id", async (request: any, reply) => {
    await checkPermissions(["ADMIN"])(request, reply);
    if (reply.sent) return;

    const tenantId = request.user.tenantId;
    const jobId = request.params.id;

    const job = await prisma.cronJob.findFirst({
      where: { id: jobId, tenantId },
    });

    if (!job) {
      return reply.status(404).send({ error: "Cron Job definition not found." });
    }

    await prisma.cronJob.delete({ where: { id: jobId } });

    await prisma.auditLog.create({
      data: {
        action: "CRON_JOB_DELETE",
        userId: request.user.userId,
        ipAddress: request.ip,
        details: JSON.stringify({ jobId }),
      },
    });

    return reply.send({ message: "Job configuration deleted successfully." });
  });
};

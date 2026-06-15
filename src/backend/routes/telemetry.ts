import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { getPrismaClient } from "../services/db.ts";
import { checkPermissions } from "../utils/authGuard.ts";
import { fetchSystemSecrets } from "../config/vault.ts";

export const telemetryRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const prisma = await getPrismaClient();

  // Middleware checking session token
  fastify.addHook("preHandler", async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch (err) {
      return reply.status(401).send({ error: "Authentication required." });
    }
  });

  // 1. Get executions history logbook list
  fastify.get("/runs", async (request: any, reply) => {
    const tenantId = request.user.tenantId;

    const runs = await prisma.execution.findMany({
      where: {
        job: { tenantId },
      },
      include: {
        job: { select: { name: true, command: true, slaTimeoutMs: true } },
        logs: true,
      },
      orderBy: { startTime: "desc" },
      take: 200, // limit to latest 200 items
    });

    // Map to frontend expected shape
    const formattedRuns = runs.map((r) => {
      const stdout = r.logs.find((l) => l.streamType === "STDOUT")?.logContent || "";
      const stderr = r.logs.find((l) => l.streamType === "STDERR")?.logContent || "";
      return {
        id: r.id,
        jobId: r.jobId,
        jobName: r.job.name,
        command: r.job.command,
        startTime: r.startTime.toISOString(),
        endTime: r.endTime?.toISOString() || null,
        durationMs: r.durationMs || 0.0,
        exitCode: r.exitCode !== null ? r.exitCode : -1,
        status: r.status.toLowerCase(),
        isAnomaly: r.status === "FAILED" || r.status === "SLOW",
        stdout,
        stderr,
        analysis: r.analysis || undefined,
      };
    });

    return reply.send(formattedRuns);
  });

  // 1.5. Analyze execution run using Gemini AI
  fastify.post("/runs/:id/analyze", async (request: any, reply) => {
    const runId = request.params.id;
    const tenantId = request.user.tenantId;

    // Fetch the run details, checking ownership via the job relation
    const execution = await prisma.execution.findFirst({
      where: {
        id: runId,
        job: { tenantId },
      },
      include: {
        job: true,
        logs: true,
      },
    });

    if (!execution) {
      return reply.status(404).send({ error: "Execution run not found." });
    }

    // If already analyzed, just return it
    if (execution.analysis) {
      return reply.send({ analysis: execution.analysis });
    }

    const stdout = execution.logs.find((l) => l.streamType === "STDOUT")?.logContent || "";
    const stderr = execution.logs.find((l) => l.streamType === "STDERR")?.logContent || "";

    try {
      const secrets = await fetchSystemSecrets();
      const apiKey = secrets.geminiApiKey;

      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        // Fallback mock diagnostic report if API key is not configured/default
        const fallbackAnalysis = `### AI SRE Diagnostic Narration (Sandbox Mode)

**Observation**:
The job \`${execution.job.name}\` executed the command \`${execution.job.command}\` and terminated with code **${execution.exitCode}** in **${execution.durationMs}ms**.

**Analysis**:
- Because \`GEMINI_API_KEY\` is set to the default value or is missing, the observability engine generated this automated fallback mock report.
- The standard error logs contain:
  \`\`\`
  ${stderr || "(None)"}
  \`\`\`

**Root Cause**:
- Subprocess exited with a non-zero return code. If you executed a command that does not exist or has incorrect flags, it will fail.

**Remediation Steps**:
1. Check the command spelling in your job settings.
2. Verify that any scripts referenced (like Node or Python scripts) actually exist in the workspace directory.
3. Test running the command manually in your terminal with the \`monitor.py\` CLI wrapper:
   \`\`\`bash
   python monitor.py ${execution.job.command}
   \`\`\`
`;
        // Update database
        await prisma.execution.update({
          where: { id: runId },
          data: { analysis: fallbackAnalysis },
        });

        return reply.send({ analysis: fallbackAnalysis });
      }

      // Initialize Gemini SDK
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey });

      const prompt = `You are a Senior Site Reliability Engineer (SRE).
Analyze this failed or anomalous cron job execution run and provide a clear, plain-language SRE explanation of why it failed or ran slow, along with actionable technical recommendations.

Context:
- Job Name: ${execution.job.name}
- Shell Command: ${execution.job.command}
- Exit Code: ${execution.exitCode}
- Duration: ${execution.durationMs}ms (SLA Threshold: ${execution.job.slaTimeoutMs}ms)

Standard Output (stdout):
${stdout || "(empty)"}

Standard Error (stderr):
${stderr || "(empty)"}

Please format your response in professional Markdown. Include:
1. **Narration**: A clear explanation of what went wrong in plain language.
2. **Root Cause Analysis (RCA)**: The underlying technical reason for the failure or performance overrun.
3. **Remediation Steps**: Step-by-step instructions for engineers to fix the issue.
`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

      const analysisText = response.text || "AI SRE diagnostics generated empty report.";

      // Update database
      await prisma.execution.update({
        where: { id: runId },
        data: { analysis: analysisText },
      });

      return reply.send({ analysis: analysisText });
    } catch (err: any) {
      console.error("[AI Audit] Gemini API connection failure:", err);
      return reply.status(500).send({ error: "Gemini AI connection failed", details: err?.message });
    }
  });

  // 2. Get dashboard statistics aggregates
  fastify.get("/stats", async (request: any, reply) => {
    const tenantId = request.user.tenantId;

    const totalJobs = await prisma.cronJob.count({ where: { tenantId } });
    const totalRuns = await prisma.execution.count({ where: { job: { tenantId } } });
    const successfulRuns = await prisma.execution.count({
      where: {
        job: { tenantId },
        status: "SUCCESS",
      },
    });

    const slowRunsCount = await prisma.execution.count({
      where: {
        job: { tenantId },
        status: "SLOW",
      },
    });

    const failedRunsCount = await prisma.execution.count({
      where: {
        job: { tenantId },
        status: "FAILED",
      },
    });

    const avgDuration = await prisma.execution.aggregate({
      where: { job: { tenantId } },
      _avg: { durationMs: true },
    });

    const successRate = totalRuns > 0 ? (successfulRuns / totalRuns) * 100 : 100.0;

    return reply.send({
      totalJobs,
      totalRuns,
      successRate: Math.round(successRate * 10) / 10,
      slowRunsCount,
      failedRunsCount,
      averageDurationMs: Math.round((avgDuration._avg.durationMs || 0) * 10) / 10,
    });
  });

  // 3. Get audit logs
  fastify.get("/audit-logs", async (request: any, reply) => {
    // Only administrators can view compliance logs
    await checkPermissions(["ADMIN"])(request, reply);
    if (reply.sent) return;

    const tenantId = request.user.tenantId;
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        user: { tenantId },
      },
      include: {
        user: { select: { email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return reply.send(auditLogs);
  });
};

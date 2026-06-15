import { getPrismaClient } from "../services/db.ts";
import { getKafkaProducer } from "../services/kafka.ts";
import { getRedisClient } from "../services/redis.ts";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export interface RunCommandResult {
  exitCode: number;
  durationMs: number;
  stdout: string;
  stderr: string;
  isSlow: boolean;
}

export async function runSubprocessCommand(params: {
  executionId: string;
  command: string;
  timeoutMs: number;
  retryCount: number;
}): Promise<RunCommandResult> {
  const allowedCommands = ["ping", "node", "python", "python3", "echo", "ls", "dir", "whoami", "ipconfig", "git"];
  const execName = params.command.split(" ")[0];

  if (!allowedCommands.includes(execName)) {
    return {
      exitCode: -1,
      durationMs: 0,
      stdout: "",
      stderr: `Security Error: Command blocked by sandbox rules. '${execName}' is not whitelisted.`,
      isSlow: false,
    };
  }

  const startTime = Date.now();
  try {
    const { stdout, stderr } = await execAsync(params.command, { timeout: params.timeoutMs });
    const durationMs = Date.now() - startTime;
    const isSlow = durationMs > params.timeoutMs;

    return {
      exitCode: 0,
      durationMs,
      stdout,
      stderr,
      isSlow,
    };
  } catch (err: any) {
    const durationMs = Date.now() - startTime;
    return {
      exitCode: err?.code || -1,
      durationMs,
      stdout: err?.stdout || "",
      stderr: err?.stderr || err?.message || String(err),
      isSlow: false,
    };
  }
}

export async function logExecutionStart(params: {
  executionId: string;
  jobId: string;
  triggerType: string;
}): Promise<void> {
  const prisma = await getPrismaClient();
  await prisma.execution.create({
    data: {
      id: params.executionId,
      jobId: params.jobId,
      startTime: new Date(),
      status: "RUNNING",
      triggerType: params.triggerType,
    },
  });

  const producer = await getKafkaProducer();
  await producer.send({
    topic: "cron.telemetry.runs",
    messages: [
      {
        key: params.executionId,
        value: JSON.stringify({
          executionId: params.executionId,
          jobId: params.jobId,
          status: "RUNNING",
          timestamp: new Date().toISOString(),
        }),
      },
    ],
  });
}

export async function logExecutionSuccess(params: {
  executionId: string;
  durationMs: number;
  stdout: string;
  stderr: string;
}): Promise<void> {
  const prisma = await getPrismaClient();
  await prisma.execution.update({
    where: { id: params.executionId },
    data: {
      endTime: new Date(),
      durationMs: params.durationMs,
      exitCode: 0,
      status: "SUCCESS",
    },
  });

  await prisma.executionLog.createMany({
    data: [
      { executionId: params.executionId, streamType: "STDOUT", logContent: params.stdout },
      { executionId: params.executionId, streamType: "STDERR", logContent: params.stderr },
    ],
  });

  const producer = await getKafkaProducer();
  await producer.send({
    topic: "cron.telemetry.runs",
    messages: [
      {
        key: params.executionId,
        value: JSON.stringify({
          executionId: params.executionId,
          status: "SUCCESS",
          durationMs: params.durationMs,
          timestamp: new Date().toISOString(),
        }),
      },
    ],
  });
}

export async function logExecutionFailure(params: {
  executionId: string;
  durationMs: number;
  exitCode: number;
  stdout: string;
  stderr: string;
  status: "FAILED" | "SLOW";
}): Promise<void> {
  const prisma = await getPrismaClient();
  await prisma.execution.update({
    where: { id: params.executionId },
    data: {
      endTime: new Date(),
      durationMs: params.durationMs,
      exitCode: params.exitCode,
      status: params.status,
    },
  });

  await prisma.executionLog.createMany({
    data: [
      { executionId: params.executionId, streamType: "STDOUT", logContent: params.stdout },
      { executionId: params.executionId, streamType: "STDERR", logContent: params.stderr },
    ],
  });

  // Create alert record in PostgreSQL
  await prisma.alert.create({
    data: {
      executionId: params.executionId,
      severity: params.status === "FAILED" ? "CRITICAL" : "WARNING",
      message: `Job execution failed/slowed down with code ${params.exitCode}. Duration: ${params.durationMs}ms`,
      status: "OPEN",
    },
  });

  const producer = await getKafkaProducer();
  await producer.send({
    topic: "cron.telemetry.runs",
    messages: [
      {
        key: params.executionId,
        value: JSON.stringify({
          executionId: params.executionId,
          status: params.status,
          exitCode: params.exitCode,
          durationMs: params.durationMs,
          timestamp: new Date().toISOString(),
        }),
      },
    ],
  });
}

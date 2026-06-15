import { proxyActivities } from "@temporalio/workflow";
import type * as activities from "./activities.ts";

const { runSubprocessCommand, logExecutionStart, logExecutionSuccess, logExecutionFailure } =
  proxyActivities<typeof activities>({
    startToCloseTimeout: "1 hour",
  });

export interface CronJobParams {
  jobId: string;
  tenantId: string;
  name: string;
  command: string;
  schedule: string;
  slaTimeoutMs: number;
  retryPolicy: number;
}

export async function executeCronJobWorkflow(params: CronJobParams): Promise<void> {
  const executionId = `exec_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  // 1. Record start in database & emit to Kafka
  await logExecutionStart({
    executionId,
    jobId: params.jobId,
    triggerType: "SCHEDULED",
  });

  try {
    // 2. Execute target cron command activity
    const result = await runSubprocessCommand({
      executionId,
      command: params.command,
      timeoutMs: params.slaTimeoutMs,
      retryCount: params.retryPolicy,
    });

    if (result.exitCode === 0 && !result.isSlow) {
      // 3. Mark run successful
      await logExecutionSuccess({
        executionId,
        durationMs: result.durationMs,
        stdout: result.stdout,
        stderr: result.stderr,
      });
    } else {
      // 4. Mark run failed/slow (anomalous)
      await logExecutionFailure({
        executionId,
        durationMs: result.durationMs,
        exitCode: result.exitCode,
        stdout: result.stdout,
        stderr: result.stderr,
        status: result.isSlow ? "SLOW" : "FAILED",
      });
    }
  } catch (err: any) {
    // 5. Handle unexpected worker failures
    await logExecutionFailure({
      executionId,
      durationMs: 0,
      exitCode: -1,
      stdout: "",
      stderr: `Temporal execution crash: ${err?.message || err}`,
      status: "FAILED",
    });
  }
}

import { Connection, Client } from "@temporalio/client";
import { fetchSystemSecrets } from "../config/vault.ts";

let temporalClient: Client | null = null;

export async function getTemporalClient(): Promise<Client> {
  if (temporalClient) return temporalClient;

  const secrets = await fetchSystemSecrets();
  const address = process.env.TEMPORAL_ADDR || "localhost:7233";

  try {
    console.info(`[Temporal] Connecting to Temporal server at: ${address}`);
    const connection = await Connection.connect({ address });
    temporalClient = new Client({
      connection,
      namespace: process.env.TEMPORAL_NAMESPACE || "observability-prod",
    });
    console.info("[Temporal] Connection successfully initialized.");
  } catch (err: any) {
    console.error(`[Temporal] Failed connecting to Temporal server: ${err?.message || err}`);
    
    if (process.env.NODE_ENV === "production") {
      // Production Mode: Fail closed to ensure auditing and security
      throw new Error(`Temporal Orchestration service unavailable: ${err?.message || err}`);
    }

    // Developer Mode: Fallback to standalone direct executor proxy
    console.warn("[Temporal Sandbox] Standalone direct fallback mode active.");
    temporalClient = {
      workflow: {
        start: async (workflowName: string, options: any) => {
          console.warn("[Temporal Offline Proxy] Executing workflow directly (Local Executor):", workflowName);
          const args = options.args?.[0];
          if (args) {
            // Run the workflow logic locally in the background!
            (async () => {
              try {
                // Dynamically import activities to avoid circular dependency issues at boot
                const { logExecutionStart, runSubprocessCommand, logExecutionSuccess, logExecutionFailure } = await import("../temporal/activities.ts");
                const executionId = `exec_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
                
                await logExecutionStart({
                  executionId,
                  jobId: args.jobId,
                  triggerType: "MANUAL",
                });
                
                const result = await runSubprocessCommand({
                  executionId,
                  command: args.command,
                  timeoutMs: args.slaTimeoutMs,
                  retryCount: args.retryPolicy,
                });
                
                if (result.exitCode === 0 && !result.isSlow) {
                  await logExecutionSuccess({
                    executionId,
                    durationMs: result.durationMs,
                    stdout: result.stdout,
                    stderr: result.stderr,
                  });
                } else {
                  await logExecutionFailure({
                    executionId,
                    durationMs: result.durationMs,
                    exitCode: result.exitCode,
                    stdout: result.stdout,
                    stderr: result.stderr,
                    status: result.isSlow ? "SLOW" : "FAILED",
                  });
                }
              } catch (e) {
                console.error("[Temporal Offline Proxy] Local workflow execution error:", e);
              }
            })();
          }
          return {
            workflowId: options?.workflowId || "mock_id",
            firstExecutionRunId: "mock_run_id",
          } as any;
        },
      },
    } as any;
  }

  return temporalClient!;
}

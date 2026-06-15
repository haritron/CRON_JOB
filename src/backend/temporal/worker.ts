import { Worker } from "@temporalio/worker";
import * as activities from "./activities.ts";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runTemporalWorker(): Promise<void> {
  try {
    const worker = await Worker.create({
      workflowsPath: path.resolve(__dirname, "./workflows.ts"),
      activities,
      taskQueue: "cron-observability-queue",
    });

    console.info("[Temporal Worker] Starting worker process on queue 'cron-observability-queue'...");
    // Run worker in background non-blocking
    worker.run().catch((err) => {
      console.error("[Temporal Worker] Worker thread critical error:", err);
    });
  } catch (err: any) {
    console.warn(`[Temporal Worker] Failed starting worker thread: ${err?.message || err}. Running without worker background threads.`);
  }
}

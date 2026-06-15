import { getKafkaConsumer } from "./kafka.ts";
import { getRedisClient } from "./redis.ts";

export async function runKafkaConsumer(): Promise<void> {
  try {
    const consumer = await getKafkaConsumer("telemetry-broadcast-group");
    await consumer.subscribe({ topic: "cron.telemetry.runs", fromBeginning: false });

    console.info("[Kafka Consumer] Subscribed to topic 'cron.telemetry.runs' for frontend real-time updates.");

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        const payloadStr = message.value?.toString();
        if (!payloadStr) return;

        try {
          const eventData = JSON.parse(payloadStr);
          const redis = await getRedisClient();

          console.info(`[Kafka Consumer] Processing run telemetry message: ${eventData.executionId} - Status: ${eventData.status}`);

          // 1. Broadcast update to Redis Pub/Sub for active WebSockets
          await redis.publish("cron:run:update", JSON.stringify(eventData));

          // 2. If anomalous, trigger a real-time alert event
          if (eventData.status === "FAILED" || eventData.status === "SLOW") {
            const alertPayload = {
              severity: eventData.status === "FAILED" ? "CRITICAL" : "WARNING",
              message: `Job run ${eventData.executionId} completed with status ${eventData.status} (exitCode: ${eventData.exitCode || -1}).`,
              executionId: eventData.executionId,
            };
            await redis.publish("alert:trigger", JSON.stringify(alertPayload));
          }
        } catch (err) {
          console.error("[Kafka Consumer] Error parsing or broadcasting message:", err);
        }
      },
    });
  } catch (err: any) {
    console.warn(`[Kafka Consumer] Failed starting background consumer thread: ${err?.message || err}. Running without Kafka real-time streaming bridge.`);
  }
}

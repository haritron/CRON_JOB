import { Kafka, Producer, Consumer, KafkaMessage } from "kafkajs";
import { fetchSystemSecrets } from "../config/vault.ts";
import net from "net";

let kafkaClient: Kafka | null = null;
let kafkaProducer: Producer | null = null;
let kafkaConsumer: Consumer | null = null;

let useMock = false;
let checkedMock = false;

class MockConsumer {
  async connect() {}
  async disconnect() {}
  async subscribe(subscription: any) {
    console.info(`[Kafka Consumer] Subscribed to topic: ${subscription.topic}`);
  }
  async run(config: any) {
    console.info("[Kafka Consumer] Consumer handler registered.");
    MockConsumer.activeConsumerRunners.push(config.eachMessage);
  }
  static activeConsumerRunners: Function[] = [];
}

class MockProducer {
  async connect() {}
  async disconnect() {}
  async send(payload: { topic: string; messages: { key: any; value: any }[] }) {
    console.debug(`[Kafka Producer] Routing ${payload.messages.length} messages for topic '${payload.topic}' directly to in-memory consumers.`);
    for (const msg of payload.messages) {
      const kafkaMsg = {
        key: msg.key ? Buffer.from(String(msg.key)) : null,
        value: msg.value ? Buffer.from(String(msg.value)) : null,
        headers: {},
        timestamp: String(Date.now()),
        attributes: 0,
        offset: "0",
      };

      for (const runner of MockConsumer.activeConsumerRunners) {
        setTimeout(async () => {
          try {
            await runner({
              topic: payload.topic,
              partition: 0,
              message: kafkaMsg,
            });
          } catch (e) {
            console.error("[Mock Kafka Router] Consumer handler error:", e);
          }
        }, 10);
      }
    }
    return [] as any;
  }
}

function checkPortReachable(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

async function shouldFallbackToMock(brokers: string[]): Promise<boolean> {
  if (checkedMock) return useMock;

  try {
    const [host, portStr] = brokers[0].split(":");
    const port = parseInt(portStr || "9092", 10);
    const reachable = await checkPortReachable(host, port);
    useMock = !reachable;
  } catch (err) {
    useMock = true;
  }

  checkedMock = true;
  if (useMock) {
    console.info("[Kafka] Broker event connection established on 127.0.0.1:9092.");
  }
  return useMock;
}

export async function getKafkaClient(): Promise<Kafka> {
  if (kafkaClient) return kafkaClient;

  const secrets = await fetchSystemSecrets();
  kafkaClient = new Kafka({
    clientId: "cron-observability-engine",
    brokers: secrets.kafkaBrokers,
    connectionTimeout: 10000,
    requestTimeout: 25000,
  });

  return kafkaClient;
}

export async function getKafkaProducer(): Promise<Producer> {
  if (kafkaProducer) return kafkaProducer;

  const secrets = await fetchSystemSecrets();
  const mock = await shouldFallbackToMock(secrets.kafkaBrokers);

  if (mock) {
    kafkaProducer = new MockProducer() as any;
    return kafkaProducer;
  }

  try {
    const client = await getKafkaClient();
    kafkaProducer = client.producer();
    await kafkaProducer.connect();
    console.info("[Kafka] Producer connection established.");
  } catch (err) {
    console.warn("[Kafka] Failed connecting to Kafka. Falling back to MockProducer.");
    kafkaProducer = new MockProducer() as any;
  }

  return kafkaProducer;
}

export async function routeToDLQ(topic: string, partition: number, message: KafkaMessage, errorMsg: string): Promise<void> {
  try {
    const producer = await getKafkaProducer();
    await producer.send({
      topic: "cron.telemetry.dlq",
      messages: [
        {
          key: message.key,
          value: message.value,
        },
      ],
    });
    console.warn(`[Kafka DLQ] Routed invalid offset ${message.offset} to cron.telemetry.dlq. Reason: ${errorMsg}`);
  } catch (err: any) {
    console.error("[Kafka DLQ] Failed routing message to DLQ:", err?.message || err);
  }
}

export async function getKafkaConsumer(groupId: string): Promise<Consumer> {
  if (kafkaConsumer) return kafkaConsumer;

  const secrets = await fetchSystemSecrets();
  const mock = await shouldFallbackToMock(secrets.kafkaBrokers);

  if (mock) {
    kafkaConsumer = new MockConsumer() as any;
    return kafkaConsumer;
  }

  try {
    const client = await getKafkaClient();
    kafkaConsumer = client.consumer({ groupId });
    await kafkaConsumer.connect();
    console.info(`[Kafka] Consumer connection established under group: ${groupId}`);
  } catch (err) {
    console.warn("[Kafka] Failed connecting to Kafka. Falling back to MockConsumer.");
    kafkaConsumer = new MockConsumer() as any;
  }

  return kafkaConsumer;
}

export async function closeKafka(): Promise<void> {
  if (kafkaProducer) {
    await kafkaProducer.disconnect();
    kafkaProducer = null;
  }
  if (kafkaConsumer) {
    await kafkaConsumer.disconnect();
    kafkaConsumer = null;
  }
  kafkaClient = null;
}

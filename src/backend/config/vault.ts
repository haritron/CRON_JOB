import dotenv from "dotenv";
import path from "path";

dotenv.config();

export interface SystemSecrets {
  databaseUrl: string;
  jwtSecret: string;
  kafkaBrokers: string[];
  redisHosts: string[];
  geminiApiKey: string;
  sessionSecret: string;
}

export async function fetchSystemSecrets(): Promise<SystemSecrets> {
  const vaultAddr = process.env.VAULT_ADDR;
  const vaultToken = process.env.VAULT_TOKEN;

  const dbPath = path.resolve(process.cwd(), "prisma/dev.db");

  // Standard production values from local env
  const fallbackSecrets: SystemSecrets = {
    databaseUrl: process.env.DATABASE_URL || `file:${dbPath}`,
    jwtSecret: process.env.JWT_SECRET || "super-secret-jwt-key-for-observability-engine",
    kafkaBrokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(","),
    redisHosts: (process.env.REDIS_HOSTS || "localhost:6379").split(","),
    geminiApiKey: process.env.GEMINI_API_KEY || "MY_GEMINI_API_KEY",
    sessionSecret: process.env.SESSION_SECRET || "secure-session-fallback-secret-key-32-bytes",
  };

  if (!vaultAddr || !vaultToken) {
    console.warn("[Vault] VAULT_ADDR or VAULT_TOKEN not configured. Defaulting to local system environment variables.");
    return fallbackSecrets;
  }

  try {
    const url = `${vaultAddr}/v1/secret/data/observability`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "X-Vault-Token": vaultToken,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`Vault returned HTTP status ${response.status}`);
    }

    const json = await response.json();
    const secrets = json.data?.data;

    if (!secrets) {
      throw new Error("Invalid secrets payload structure from HashiCorp Vault");
    }

    console.info("[Vault] System credentials loaded and validated successfully from HashiCorp Vault.");
    return {
      databaseUrl: secrets.DATABASE_URL || fallbackSecrets.databaseUrl,
      jwtSecret: secrets.JWT_SECRET || fallbackSecrets.jwtSecret,
      kafkaBrokers: secrets.KAFKA_BROKERS ? secrets.KAFKA_BROKERS.split(",") : fallbackSecrets.kafkaBrokers,
      redisHosts: secrets.REDIS_HOSTS ? secrets.REDIS_HOSTS.split(",") : fallbackSecrets.redisHosts,
      geminiApiKey: secrets.GEMINI_API_KEY || fallbackSecrets.geminiApiKey,
      sessionSecret: secrets.SESSION_SECRET || fallbackSecrets.sessionSecret,
    };
  } catch (err: any) {
    console.error(`[Vault] Failed to retrieve dynamic secrets from Vault: ${err?.message}. Standard fallback mode activated.`);
    return fallbackSecrets;
  }
}

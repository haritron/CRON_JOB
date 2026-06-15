import { PrismaClient } from "@prisma/client";
import { fetchSystemSecrets } from "../config/vault.ts";

let prisma: PrismaClient | null = null;

export async function getPrismaClient(): Promise<PrismaClient> {
  if (!prisma) {
    const secrets = await fetchSystemSecrets();
    const dbUrl = secrets.databaseUrl || process.env.DATABASE_URL;

    console.info("[Prisma] Configuring PostgreSQL datasource connection pool.");
    prisma = new PrismaClient({
      datasources: {
        db: {
          url: dbUrl,
        },
      },
      log: ["info", "warn", "error"],
    });
  }
  return prisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}

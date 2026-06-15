import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database configuration...");

  // 1. Roles and Permissions
  const adminRole = await prisma.role.upsert({
    where: { name: "ADMIN" },
    update: {},
    create: { name: "ADMIN" },
  });

  const operatorRole = await prisma.role.upsert({
    where: { name: "OPERATOR" },
    update: {},
    create: { name: "OPERATOR" },
  });

  const viewerRole = await prisma.role.upsert({
    where: { name: "VIEWER" },
    update: {},
    create: { name: "VIEWER" },
  });

  // Create permissions
  const createJobPerm = await prisma.permission.upsert({
    where: { action: "job:create" },
    update: {},
    create: { action: "job:create" },
  });

  const executeJobPerm = await prisma.permission.upsert({
    where: { action: "job:execute" },
    update: {},
    create: { action: "job:execute" },
  });

  const configureSystemPerm = await prisma.permission.upsert({
    where: { action: "system:configure" },
    update: {},
    create: { action: "system:configure" },
  });

  // Link permissions to roles
  await prisma.role.update({
    where: { id: adminRole.id },
    data: {
      permissions: {
        connect: [{ id: createJobPerm.id }, { id: executeJobPerm.id }, { id: configureSystemPerm.id }],
      },
    },
  });

  await prisma.role.update({
    where: { id: operatorRole.id },
    data: {
      permissions: {
        connect: [{ id: createJobPerm.id }, { id: executeJobPerm.id }],
      },
    },
  });

  // 2. Tenants & Users
  const tenant = await prisma.tenant.create({
    data: { name: "Observability Command" },
  });

  let passwordToHash = "password123";

  if (process.env.NODE_ENV === "production") {
    console.warn("⚠️ [Security Safeguard] Production mode detected. Checking credentials...");
    const customPassword = process.env.SEED_ADMIN_PASSWORD;
    if (!customPassword || customPassword === "password123") {
      console.error("❌ [Security Safeguard] CRITICAL: Seeding default credentials in production is strictly BLOCKED.");
      throw new Error(
        "CRITICAL SECURITY FAILURE: Cannot seed default admin account with default credentials in production. " +
        "You must set SEED_ADMIN_PASSWORD in the environment to a secure, non-default value."
      );
    }
    passwordToHash = customPassword;
    console.log("ℹ️ [Security Safeguard] Secure password provided via SEED_ADMIN_PASSWORD env variable.");
  } else {
    console.warn("⚠️ [Security Safeguard] Sandbox mode. Seeding default admin credentials ('sre@government.gov' / 'password123').");
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(passwordToHash, salt, 100000, 64, "sha512").toString("hex");
  const passwordHash = `pbkdf2$${salt}$${hash}`;

  const adminUser = await prisma.user.create({
    data: {
      email: "sre@government.gov",
      passwordHash,
      tenantId: tenant.id,
      roleId: adminRole.id,
    },
  });

  // 3. Import from db.json if it exists, otherwise use fallback seeding
  const dbJsonPath = "../db.json";

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const resolvedDbJsonPath = path.resolve(__dirname, dbJsonPath);

  let importedJobs: any[] = [];
  let importedRuns: any[] = [];

  if (fs.existsSync(resolvedDbJsonPath)) {
    try {
      console.log(`Loading legacy logs and job registry from db.json: ${resolvedDbJsonPath}`);
      const rawData = fs.readFileSync(resolvedDbJsonPath, "utf-8");
      const parsed = JSON.parse(rawData);
      importedJobs = parsed.jobs || [];
      importedRuns = parsed.runs || [];
    } catch (err) {
      console.warn("⚠️ Failed to parse db.json, falling back to default mock data.", err);
    }
  }

  const jobMap = new Map<string, string>();

  if (importedJobs.length > 0) {
    console.log(`Seeding ${importedJobs.length} jobs imported from db.json...`);
    for (const job of importedJobs) {
      const createdJob = await prisma.cronJob.create({
        data: {
          id: job.id.includes("-") && job.id.length === 36 ? job.id : undefined, // use valid UUID or autogenerate
          tenantId: tenant.id,
          name: job.name,
          command: job.command,
          schedule: job.schedule === "manual-run" ? "0 0 * * *" : job.schedule, // normalize schedule
          description: job.description || `Imported task: ${job.name}`,
          historicalAverageMs: job.historicalAverageMs || 0.0,
        },
      });
      jobMap.set(job.id, createdJob.id);
    }
  } else {
    // Default fallback cron jobs - Enterprise Production-Grade Examples
    console.log("Seeding default enterprise cron job definitions...");
    
    const job1 = await prisma.cronJob.create({
      data: {
        tenantId: tenant.id,
        name: "Nightly Database Backup",
        command: "python3 pg_backup.py",
        schedule: "0 2 * * *",
        description: "Performs binary archive backup of the core database schema to partitioned S3 bucket store.",
        slaTimeoutMs: 600000, // 10 minutes
        retryPolicy: 3,
      },
    });

    const job2 = await prisma.cronJob.create({
      data: {
        tenantId: tenant.id,
        name: "National Patient Sync Pipeline",
        command: "node sync_patient_records.js",
        schedule: "*/15 * * * *",
        description: "Synchronizes patient registration files and immunization registries with the central cloud systems.",
        slaTimeoutMs: 180000, // 3 minutes
        retryPolicy: 5,
      },
    });

    const job3 = await prisma.cronJob.create({
      data: {
        tenantId: tenant.id,
        name: "Audit Log Compliance Archival",
        command: "python3 archive_compliance_logs.py",
        schedule: "0 0 * * *",
        description: "Aggregates daily access logs and signs integrity hashes using HSM-backed signing keys.",
        slaTimeoutMs: 300000, // 5 minutes
        retryPolicy: 2,
      },
    });

    const job4 = await prisma.cronJob.create({
      data: {
        tenantId: tenant.id,
        name: "Gateway API Diagnostics Check",
        command: "node ping_gateway.js",
        schedule: "*/5 * * * *",
        description: "Pings microservice endpoints to verify SLA response latency and readiness probes.",
        slaTimeoutMs: 5000, // 5 seconds
        retryPolicy: 1,
      },
    });

    jobMap.set("backup_job", job1.id);
    jobMap.set("sync_job", job2.id);
    jobMap.set("archive_job", job3.id);
    jobMap.set("health_job", job4.id);
  }

  // 4. Seed Historical Runs
  if (importedRuns.length > 0) {
    console.log(`Seeding ${importedRuns.length} runs imported from db.json...`);
    for (const run of importedRuns) {
      const dbJobId = jobMap.get(run.jobId);
      if (!dbJobId) continue;

      const startTime = new Date(run.startTime);
      const endTime = run.endTime ? new Date(run.endTime) : null;
      const status = run.status.toUpperCase(); // Normalize: SUCCESS, FAILED, SLOW

      const createdExecution = await prisma.execution.create({
        data: {
          id: run.id.includes("-") && run.id.length === 36 ? run.id : undefined,
          jobId: dbJobId,
          startTime,
          endTime,
          durationMs: run.durationMs,
          exitCode: run.exitCode,
          status: status === "CLEAN" ? "SUCCESS" : status, // normalize "clean" to SUCCESS
          triggerType: run.triggerReason ? run.triggerReason.toUpperCase() : "MANUAL",
        },
      });

      // Write execution logs
      if (run.stdout || run.stderr) {
        await prisma.executionLog.createMany({
          data: [
            { executionId: createdExecution.id, streamType: "STDOUT", logContent: run.stdout || "" },
            { executionId: createdExecution.id, streamType: "STDERR", logContent: run.stderr || "" },
          ],
        });
      }

      // Write alerts for failed/slow processes
      if (run.isAnomaly || status === "FAILED" || status === "SLOW") {
        await prisma.alert.create({
          data: {
            executionId: createdExecution.id,
            severity: status === "FAILED" ? "CRITICAL" : "WARNING",
            message: `Imported run anomaly: Job exited with code ${run.exitCode || -1}. Duration: ${run.durationMs}ms`,
            status: "OPEN",
          },
        });
      }
    }
  } else {
    // Generate default historical runs for the enterprise jobs
    console.log("Seeding default historical runs...");
    const baseTime = Date.now();
    const backupJobId = jobMap.get("backup_job")!;
    const syncJobId = jobMap.get("sync_job")!;
    const archiveJobId = jobMap.get("archive_job")!;
    const healthJobId = jobMap.get("health_job")!;

    // Seed runs for Patient Sync Pipeline (job2)
    for (let i = 0; i < 15; i++) {
      const startTime = new Date(baseTime - (15 - i) * 15 * 60 * 1000);
      const duration = 1200 + Math.random() * 800; // 1.2-2.0s duration
      const endTime = new Date(startTime.getTime() + duration);
      await prisma.execution.create({
        data: {
          jobId: syncJobId,
          startTime,
          endTime,
          durationMs: duration,
          exitCode: 0,
          status: "SUCCESS",
          triggerType: "SCHEDULED"
        }
      });
    }

    // Seed runs for Nightly Database Backup (job1) - simulate a slow run anomaly
    for (let i = 0; i < 5; i++) {
      const startTime = new Date(baseTime - (5 - i) * 24 * 60 * 60 * 1000); // Daily
      const isSlow = i === 3;
      const duration = isSlow ? 720000 : (150000 + Math.random() * 50000); // 2.5-3.3m normal, 12m slow (SLA is 10m)
      const endTime = new Date(startTime.getTime() + duration);
      
      const createdExecution = await prisma.execution.create({
        data: {
          jobId: backupJobId,
          startTime,
          endTime,
          durationMs: duration,
          exitCode: 0,
          status: isSlow ? "SLOW" : "SUCCESS",
          triggerType: "SCHEDULED"
        }
      });

      if (isSlow) {
        await prisma.alert.create({
          data: {
            executionId: createdExecution.id,
            severity: "WARNING",
            message: `SLA warning: Job exceeded historical limit of 3.3m (Duration: 12.0m)`,
            status: "OPEN"
          }
        });
      }
    }

    // Seed runs for Gateway API Diagnostics Check (job4) - simulate a failure anomaly
    for (let i = 0; i < 20; i++) {
      const startTime = new Date(baseTime - (20 - i) * 5 * 60 * 1000); // every 5m
      const isFailed = i === 12;
      const duration = isFailed ? 5000 : (200 + Math.random() * 100); // timeout or fast
      const endTime = new Date(startTime.getTime() + duration);
      
      const createdExecution = await prisma.execution.create({
        data: {
          jobId: healthJobId,
          startTime,
          endTime,
          durationMs: duration,
          exitCode: isFailed ? 1 : 0,
          status: isFailed ? "FAILED" : "SUCCESS",
          triggerType: "SCHEDULED"
        }
      });

      if (isFailed) {
        await prisma.executionLog.createMany({
          data: [
            { executionId: createdExecution.id, streamType: "STDOUT", logContent: "Starting health ping to api.gov.internal..." },
            { executionId: createdExecution.id, streamType: "STDERR", logContent: "Connection timed out. Remote server unreachable." },
          ]
        });

        await prisma.alert.create({
          data: {
            executionId: createdExecution.id,
            severity: "CRITICAL",
            message: "Diagnostics validation crash: connection timed out to remote gateway server.",
            status: "OPEN"
          }
        });
      }
    }
  }

  console.log("Database and historical telemetry seeded successfully.");
}

main()
  .catch((e) => {
    console.error("Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

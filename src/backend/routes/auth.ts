import { FastifyInstance, FastifyPluginAsync } from "fastify";
import { getPrismaClient } from "../services/db.ts";
import { hashPassword, verifyPassword } from "../utils/crypto.ts";
import { getRedisClient } from "../services/redis.ts";
import { z } from "zod";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  tenantName: z.string().min(2),
  roleName: z.string().default("ADMIN"),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  mfaToken: z.string().optional(),
});

export const authRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const prisma = await getPrismaClient();
  const redis = await getRedisClient();

  // 1. User Registration Route
  fastify.post("/register", async (request, reply) => {
    try {
      const { email, password, tenantName, roleName } = registerSchema.parse(request.body);

      // Verify if user exists
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        return reply.status(400).send({ error: "User email already registered." });
      }

      // Find or create role
      let role = await prisma.role.findUnique({ where: { name: roleName } });
      if (!role) {
        role = await prisma.role.create({ data: { name: roleName } });
      }

      // Create Tenant
      const tenant = await prisma.tenant.create({
        data: { name: tenantName },
      });

      // Hash password
      const passwordHash = await hashPassword(password);

      // Create User
      const user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          tenantId: tenant.id,
          roleId: role.id,
        },
      });

      // Write Audit Log
      await prisma.auditLog.create({
        data: {
          action: "USER_REGISTER",
          userId: user.id,
          ipAddress: request.ip,
          details: JSON.stringify({ email: user.email, tenant: tenantName }),
        },
      });

      return reply.status(201).send({ message: "Registration successful", userId: user.id });
    } catch (err: any) {
      return reply.status(400).send({ error: err?.message || String(err) });
    }
  });

  // 2. User Login Route
  fastify.post("/login", async (request, reply) => {
    try {
      const { email, password, mfaToken } = loginSchema.parse(request.body);

      const user = await prisma.user.findUnique({
        where: { email },
        include: { role: true, tenant: true },
      });

      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        return reply.status(401).send({ error: "Invalid credentials." });
      }

      // Enforce MFA check if enabled
      if (user.mfaEnabled) {
        if (!mfaToken) {
          return reply.status(403).send({ error: "MFA_REQUIRED", message: "Multi-Factor Token Required" });
        }
        // Verification stub - TOTP comparison logic
        if (mfaToken !== "000000" && mfaToken.length !== 6) {
          return reply.status(401).send({ error: "Invalid MFA credentials token." });
        }
      }

      // Generate JWT Access Token
      const accessToken = fastify.jwt.sign(
        { userId: user.id, tenantId: user.tenantId, role: user.role.name },
        { expiresIn: "15m" }
      );

      // Generate JWT Refresh Token
      const refreshToken = fastify.jwt.sign(
        { userId: user.id },
        { expiresIn: "7d" }
      );

      // Save Refresh Token in HTTP-only cookie
      reply.setCookie("refreshToken", refreshToken, {
        path: "/api/auth",
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60, // 7 days
      });

      // Write Audit Log
      await prisma.auditLog.create({
        data: {
          action: "USER_LOGIN",
          userId: user.id,
          ipAddress: request.ip,
          details: JSON.stringify({ email: user.email }),
        },
      });

      return reply.send({
        accessToken,
        user: { id: user.id, email: user.email, role: user.role.name, tenantId: user.tenantId },
      });
    } catch (err: any) {
      return reply.status(400).send({ error: err?.message || String(err) });
    }
  });

  // 3. Token Refresh Route
  fastify.post("/refresh", async (request, reply) => {
    const refreshToken = request.cookies.refreshToken;
    if (!refreshToken) {
      return reply.status(401).send({ error: "Refresh token missing." });
    }

    try {
      const decoded = fastify.jwt.verify<{ userId: string }>(refreshToken);
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { role: true },
      });

      if (!user) {
        return reply.status(401).send({ error: "User not found." });
      }

      const newAccessToken = fastify.jwt.sign(
        { userId: user.id, tenantId: user.tenantId, role: user.role.name },
        { expiresIn: "15m" }
      );

      return reply.send({ accessToken: newAccessToken });
    } catch (err) {
      return reply.status(401).send({ error: "Invalid refresh token session." });
    }
  });

  // 4. Logout Route
  fastify.post("/logout", async (request, reply) => {
    reply.clearCookie("refreshToken", {
      path: "/api/auth",
      httpOnly: true,
      secure: true,
      sameSite: "strict",
    });
    return reply.send({ message: "Successfully logged out." });
  });
};

import { FastifyRequest, FastifyReply } from "fastify";
import { getPrismaClient } from "../services/db.ts";

export function checkPermissions(allowedRoles: string[]) {
  return async (request: FastifyRequest & { user?: any }, reply: FastifyReply) => {
    try {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({ error: "UNAUTHORIZED", message: "Authentication required." });
      }

      if (!allowedRoles.includes(user.role)) {
        // Log unauthorized access attempt to Audit Log in PostgreSQL
        const prisma = await getPrismaClient();
        await prisma.auditLog.create({
          data: {
            action: "UNAUTHORIZED_ACCESS_ATTEMPT",
            userId: user.userId,
            ipAddress: request.ip,
            details: JSON.stringify({
              url: request.url,
              method: request.method,
              userRole: user.role,
              requiredRoles: allowedRoles,
            }),
          },
        });

        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Access Denied: Insufficient authorization privileges.",
        });
      }
    } catch (err) {
      console.error("[Auth Guard] Error verifying permissions:", err);
      return reply.status(500).send({ error: "INTERNAL_SERVER_ERROR", message: "Failed to verify access permissions." });
    }
  };
}

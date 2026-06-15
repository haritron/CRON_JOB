import crypto from "crypto";

export async function hashPassword(password: string): Promise<string> {
  try {
    // Dynamic import to use argon2 if compilation was successful
    const argon2 = await import("argon2");
    return await argon2.hash(password);
  } catch (err) {
    // Pure node fallback using PBKDF2 for sandbox OS compatibility
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
    return `pbkdf2$${salt}$${hash}`;
  }
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    const argon2 = await import("argon2");
    return await argon2.verify(hash, password);
  } catch (err) {
    if (!hash.startsWith("pbkdf2$")) return false;
    const [, salt, originalHash] = hash.split("$");
    const checkHash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
    return checkHash === originalHash;
  }
}

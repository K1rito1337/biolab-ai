import { createHmac, timingSafeEqual, randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";

const scrypt = promisify(scryptCallback);
export const AUTH_COOKIE = "biolab_session";
export const sessionMaxAge = 60 * 60 * 24 * 7;

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must contain at least 32 characters.");
  return value;
}
function signature(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
export function createSession(user: { id: string; email: string }) {
  const payload = Buffer.from(JSON.stringify({ userId: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) + sessionMaxAge })).toString("base64url");
  return `${payload}.${signature(payload)}`;
}
export function verifySession(token?: string | null): { userId: string; email: string } | null {
  if (!token) return null;
  const [payload, supplied, extra] = token.split(".");
  if (!payload || !supplied || extra) return null;
  try {
    const expected = signature(payload);
    const a = Buffer.from(supplied); const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.userId !== "string" || typeof data.email !== "string" || typeof data.exp !== "number" || data.exp <= Date.now() / 1000) return null;
    return { userId: data.userId, email: data.email };
  } catch { return null; }
}
export async function getCurrentUser() {
  const store = await cookies();
  return verifySession(store.get(AUTH_COOKIE)?.value);
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = await scrypt(password, salt, 64) as Buffer;
  const expected = Buffer.from(hash, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

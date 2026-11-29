import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { createSession, AUTH_COOKIE, sessionMaxAge, hashPassword } from "../../../lib/auth";
const sql = neon(process.env.DATABASE_URL!);
async function ensureSchema() {
  await sql`CREATE TABLE IF NOT EXISTS users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  await sql`CREATE TABLE IF NOT EXISTS experiments (id SERIAL PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, temperature DOUBLE PRECISION, result TEXT, status TEXT NOT NULL DEFAULT 'Completed', ph DOUBLE PRECISION, hours DOUBLE PRECISION, concentration DOUBLE PRECISION, parameters JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  await sql`ALTER TABLE experiments ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE`;
}
export async function POST(request: Request) {
  try {
    if (!process.env.DATABASE_URL) return NextResponse.json({ error: "DATABASE_URL is not configured." }, { status: 503 });
    if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) return NextResponse.json({ error: "AUTH_SECRET must contain at least 32 characters." }, { status: 503 });
    await ensureSchema();
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Name must contain 2–80 characters." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    if (password.length < 8 || password.length > 200) return NextResponse.json({ error: "Password must contain at least 8 characters." }, { status: 400 });
    const passwordHash = await hashPassword(password);
    const created = await sql`INSERT INTO users (name, email, password_hash) VALUES (${name}, ${email}, ${passwordHash}) ON CONFLICT (email) DO NOTHING RETURNING id, email`;
    if (!created.length) return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    const user = created[0] as { id: string; email: string };
    const users = await sql`SELECT COUNT(*)::int AS count FROM users`;
    if (Number((users[0] as {count:number}).count) === 1) await sql`UPDATE experiments SET user_id = ${user.id} WHERE user_id IS NULL`;
    const response = NextResponse.json({ success: true, user: { name, email } }, { status: 201 });
    response.cookies.set(AUTH_COOKIE, createSession(user), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: sessionMaxAge });
    return response;
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json({ error: "Could not create account. Check database configuration." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { createSession, AUTH_COOKIE, sessionMaxAge, verifyPassword } from "../../../lib/auth";
const sql = neon(process.env.DATABASE_URL!);
export async function POST(request: Request) {
  try {
    if (!process.env.DATABASE_URL) return NextResponse.json({ error: "DATABASE_URL is not configured." }, { status: 503 });
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
    const rows = await sql`SELECT id, name, email, password_hash FROM users WHERE email = ${email} LIMIT 1`;
    if (!rows.length || !(await verifyPassword(password, String((rows[0] as {password_hash:string}).password_hash)))) return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
    const user = rows[0] as { id: string; name: string; email: string };
    const response = NextResponse.json({ success: true, user: { name: user.name, email: user.email } });
    response.cookies.set(AUTH_COOKIE, createSession(user), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: sessionMaxAge });
    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Unable to sign in. Check server configuration." }, { status: 500 });
  }
}

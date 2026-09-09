import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createSession, verifyPassword } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";

export async function POST(req: Request) {
  try {
    await ensureSeed();
    const { loginId, password, role } = await req.json();
    if (!loginId || !password) {
      return NextResponse.json({ error: "Application ID and password are required." }, { status: 400 });
    }
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.loginId, String(loginId).trim().toUpperCase()))
      .limit(1);
    const user = rows[0];
    if (!user || !verifyPassword(String(password), user.passwordHash)) {
      return NextResponse.json({ error: "Invalid credentials. Please check your ID and password." }, { status: 401 });
    }
    if (role && user.role !== role) {
      return NextResponse.json(
        { error: `This account is not registered as ${role}. Use the correct login tab.` },
        { status: 403 }
      );
    }
    await createSession(user.id, user.role);
    return NextResponse.json({ ok: true, role: user.role, name: user.name });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Login failed. Try again." }, { status: 500 });
  }
}

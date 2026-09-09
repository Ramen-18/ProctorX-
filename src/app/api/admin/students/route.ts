import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireRole, hashPassword } from "@/lib/auth";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";

export async function GET() {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await db
    .select({ id: users.id, loginId: users.loginId, name: users.name, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.role, "student"))
    .orderBy(desc(users.id));
  return NextResponse.json({ students: rows });
}

export async function POST(req: Request) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Student name is required" }, { status: 400 });

  // Generate a unique application ID + random password
  const year = new Date().getFullYear().toString().slice(2);
  let loginId = "";
  for (let i = 0; i < 20; i++) {
    const candidate = `STU${year}${crypto.randomInt(1000, 9999)}`;
    const exists = await db.select({ id: users.id }).from(users).where(eq(users.loginId, candidate)).limit(1);
    if (exists.length === 0) {
      loginId = candidate;
      break;
    }
  }
  if (!loginId) return NextResponse.json({ error: "Could not generate ID, retry" }, { status: 500 });

  const password = crypto.randomBytes(4).toString("hex"); // 8-char password
  const [student] = await db
    .insert(users)
    .values({ loginId, passwordHash: hashPassword(password), name, role: "student" })
    .returning();

  return NextResponse.json({
    student: { id: student.id, loginId: student.loginId, name: student.name },
    password, // shown once to the admin
  });
}

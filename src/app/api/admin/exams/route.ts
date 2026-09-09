import { NextResponse } from "next/server";
import { db } from "@/db";
import { exams, questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { desc, sql } from "drizzle-orm";

export async function GET() {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await db
    .select({
      id: exams.id,
      title: exams.title,
      description: exams.description,
      durationMinutes: exams.durationMinutes,
      isActive: exams.isActive,
      maxViolations: exams.maxViolations,
      questionCount: sql<number>`(select count(*)::int from ${questions} where ${questions.examId} = ${exams.id})`,
    })
    .from(exams)
    .orderBy(desc(exams.id));
  return NextResponse.json({ exams: rows });
}

export async function POST(req: Request) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  if (!body.title) return NextResponse.json({ error: "Title required" }, { status: 400 });
  const [exam] = await db
    .insert(exams)
    .values({
      title: String(body.title),
      description: String(body.description ?? ""),
      durationMinutes: Number(body.durationMinutes) || 60,
      isActive: Boolean(body.isActive ?? true),
      maxViolations: Number(body.maxViolations) || 6,
    })
    .returning();
  return NextResponse.json({ exam });
}

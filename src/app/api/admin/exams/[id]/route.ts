import { NextResponse } from "next/server";
import { db } from "@/db";
import { exams, questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { asc, eq } from "drizzle-orm";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const examId = Number(id);
  const [exam] = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
  if (!exam) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.examId, examId))
    .orderBy(asc(questions.orderIndex), asc(questions.id));
  return NextResponse.json({ exam, questions: qs });
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = await req.json();
  const [exam] = await db
    .update(exams)
    .set({
      ...(body.title !== undefined ? { title: String(body.title) } : {}),
      ...(body.description !== undefined ? { description: String(body.description) } : {}),
      ...(body.durationMinutes !== undefined
        ? { durationMinutes: Number(body.durationMinutes) || 60 }
        : {}),
      ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
      ...(body.maxViolations !== undefined
        ? { maxViolations: Number(body.maxViolations) || 6 }
        : {}),
    })
    .where(eq(exams.id, Number(id)))
    .returning();
  return NextResponse.json({ exam });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  await db.delete(exams).where(eq(exams.id, Number(id)));
  return NextResponse.json({ ok: true });
}

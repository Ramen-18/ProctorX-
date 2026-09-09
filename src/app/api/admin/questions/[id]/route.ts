import { NextResponse } from "next/server";
import { db } from "@/db";
import { questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { eq } from "drizzle-orm";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = await req.json();
  const [q] = await db
    .update(questions)
    .set({
      ...(body.text !== undefined ? { text: String(body.text) } : {}),
      ...(body.subject !== undefined ? { subject: String(body.subject) } : {}),
      ...(body.options !== undefined ? { options: body.options.map(String) } : {}),
      ...(body.correctIndex !== undefined ? { correctIndex: Number(body.correctIndex) } : {}),
      ...(body.marks !== undefined ? { marks: Number(body.marks) } : {}),
      ...(body.negativeMarks !== undefined ? { negativeMarks: Number(body.negativeMarks) } : {}),
      ...(body.orderIndex !== undefined ? { orderIndex: Number(body.orderIndex) } : {}),
    })
    .where(eq(questions.id, Number(id)))
    .returning();
  return NextResponse.json({ question: q });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  await db.delete(questions).where(eq(questions.id, Number(id)));
  return NextResponse.json({ ok: true });
}

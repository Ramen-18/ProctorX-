import { NextResponse } from "next/server";
import { db } from "@/db";
import { questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = await req.json();
  const options: string[] = Array.isArray(body.options) ? body.options.map(String) : [];
  if (!body.text || options.length < 2) {
    return NextResponse.json({ error: "Question text and at least 2 options required" }, { status: 400 });
  }
  const [q] = await db
    .insert(questions)
    .values({
      examId: Number(id),
      orderIndex: Number(body.orderIndex) || 0,
      subject: String(body.subject || "General"),
      text: String(body.text),
      options,
      correctIndex: Number(body.correctIndex) || 0,
      marks: Number(body.marks) || 4,
      negativeMarks: Number.isFinite(Number(body.negativeMarks)) ? Number(body.negativeMarks) : 1,
    })
    .returning();
  return NextResponse.json({ question: q });
}

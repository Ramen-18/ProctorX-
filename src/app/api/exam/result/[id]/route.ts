import { NextResponse } from "next/server";
import { db } from "@/db";
import { attempts, exams, violations } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { and, asc, eq } from "drizzle-orm";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const cond =
    session.role === "admin"
      ? eq(attempts.id, Number(id))
      : and(eq(attempts.id, Number(id)), eq(attempts.userId, session.userId));

  const rows = await db
    .select({
      id: attempts.id,
      status: attempts.status,
      score: attempts.score,
      totalMarks: attempts.totalMarks,
      correctCount: attempts.correctCount,
      wrongCount: attempts.wrongCount,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
      answers: attempts.answers,
      examTitle: exams.title,
    })
    .from(attempts)
    .innerJoin(exams, eq(attempts.examId, exams.id))
    .where(cond)
    .limit(1);

  const attempt = rows[0];
  if (!attempt) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const vios = await db
    .select({
      id: violations.id,
      type: violations.type,
      detail: violations.detail,
      reason: violations.reason,
      createdAt: violations.createdAt,
    })
    .from(violations)
    .where(eq(violations.attemptId, attempt.id))
    .orderBy(asc(violations.id));

  return NextResponse.json({ attempt, violations: vios });
}

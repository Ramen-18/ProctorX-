import { NextResponse } from "next/server";
import { db } from "@/db";
import { attempts, questions, type AnswerState } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { and, eq } from "drizzle-orm";

export async function POST(req: Request) {
  const session = await requireRole("student");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { attemptId, answers, terminated } = await req.json();
  const [attempt] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, Number(attemptId)), eq(attempts.userId, session.userId)))
    .limit(1);
  if (!attempt) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  if (attempt.status !== "in_progress") {
    return NextResponse.json({ ok: true, attemptId: attempt.id, alreadySubmitted: true });
  }

  const finalAnswers: Record<string, AnswerState> =
    answers && typeof answers === "object" ? answers : attempt.answers;

  const qs = await db.select().from(questions).where(eq(questions.examId, attempt.examId));

  let score = 0;
  let totalMarks = 0;
  let correctCount = 0;
  let wrongCount = 0;
  for (const q of qs) {
    totalMarks += q.marks;
    const a = finalAnswers[String(q.id)];
    if (a && a.selected !== null && a.selected !== undefined) {
      if (a.selected === q.correctIndex) {
        score += q.marks;
        correctCount++;
      } else {
        score -= q.negativeMarks;
        wrongCount++;
      }
    }
  }

  await db
    .update(attempts)
    .set({
      answers: finalAnswers,
      submittedAt: new Date(),
      status: terminated ? "terminated" : "submitted",
      score,
      totalMarks,
      correctCount,
      wrongCount,
    })
    .where(eq(attempts.id, attempt.id));

  return NextResponse.json({ ok: true, attemptId: attempt.id, score, totalMarks });
}

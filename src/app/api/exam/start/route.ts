import { NextResponse } from "next/server";
import { db } from "@/db";
import { attempts, exams, questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { and, asc, eq } from "drizzle-orm";

export async function POST(req: Request) {
  const session = await requireRole("student");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { examId } = await req.json();
  const [exam] = await db
    .select()
    .from(exams)
    .where(and(eq(exams.id, Number(examId)), eq(exams.isActive, true)))
    .limit(1);
  if (!exam) return NextResponse.json({ error: "Exam not found or inactive" }, { status: 404 });

  // Resume in-progress attempt if it exists and is not expired
  const existing = await db
    .select()
    .from(attempts)
    .where(
      and(
        eq(attempts.examId, exam.id),
        eq(attempts.userId, session.userId),
        eq(attempts.status, "in_progress")
      )
    )
    .limit(1);

  let attempt = existing[0];
  if (attempt && new Date(attempt.expiresAt).getTime() < Date.now()) {
    // Expired — mark submitted with current answers (auto-submit handled at submit endpoint)
    attempt = undefined as unknown as typeof attempt;
  }

  // Block a fresh attempt if one was already submitted/terminated
  if (!attempt) {
    const done = await db
      .select({ id: attempts.id, status: attempts.status })
      .from(attempts)
      .where(and(eq(attempts.examId, exam.id), eq(attempts.userId, session.userId)))
      .limit(10);
    const finished = done.find((d) => d.status !== "in_progress");
    if (finished) {
      return NextResponse.json(
        { error: "You have already attempted this exam.", attemptId: finished.id },
        { status: 409 }
      );
    }
    const expiresAt = new Date(Date.now() + exam.durationMinutes * 60 * 1000);
    const [created] = await db
      .insert(attempts)
      .values({ examId: exam.id, userId: session.userId, expiresAt, answers: {} })
      .returning();
    attempt = created;
  }

  const qs = await db
    .select({
      id: questions.id,
      subject: questions.subject,
      text: questions.text,
      options: questions.options,
      marks: questions.marks,
      negativeMarks: questions.negativeMarks,
      orderIndex: questions.orderIndex,
    })
    .from(questions)
    .where(eq(questions.examId, exam.id))
    .orderBy(asc(questions.orderIndex), asc(questions.id));

  return NextResponse.json({
    attempt: {
      id: attempt.id,
      expiresAt: attempt.expiresAt,
      answers: attempt.answers,
    },
    exam: {
      id: exam.id,
      title: exam.title,
      durationMinutes: exam.durationMinutes,
      maxViolations: exam.maxViolations,
    },
    questions: qs,
  });
}

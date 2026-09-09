import { NextResponse } from "next/server";
import { db } from "@/db";
import { attempts, exams, questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { desc, eq, sql } from "drizzle-orm";

export async function GET() {
  const session = await requireRole("student");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await db
    .select({
      id: exams.id,
      title: exams.title,
      description: exams.description,
      durationMinutes: exams.durationMinutes,
      questionCount: sql<number>`(select count(*)::int from ${questions} where ${questions.examId} = ${exams.id})`,
    })
    .from(exams)
    .where(eq(exams.isActive, true))
    .orderBy(desc(exams.id));

  const myAttempts = await db
    .select({
      id: attempts.id,
      examId: attempts.examId,
      status: attempts.status,
      score: attempts.score,
      totalMarks: attempts.totalMarks,
    })
    .from(attempts)
    .where(eq(attempts.userId, session.userId))
    .orderBy(desc(attempts.id));

  return NextResponse.json({ exams: rows, attempts: myAttempts });
}

import { NextResponse } from "next/server";
import { db } from "@/db";
import { attempts, exams, users, violations } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { desc, eq, inArray } from "drizzle-orm";

export async function GET() {
  if (!(await requireRole("admin"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await db
    .select({
      id: attempts.id,
      status: attempts.status,
      score: attempts.score,
      totalMarks: attempts.totalMarks,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
      examTitle: exams.title,
      studentName: users.name,
      studentLoginId: users.loginId,
    })
    .from(attempts)
    .innerJoin(exams, eq(attempts.examId, exams.id))
    .innerJoin(users, eq(attempts.userId, users.id))
    .orderBy(desc(attempts.id))
    .limit(100);

  const attemptIds = rows.map((r) => r.id);
  const vios = attemptIds.length
    ? await db
        .select()
        .from(violations)
        .where(inArray(violations.attemptId, attemptIds))
        .orderBy(desc(violations.id))
    : [];

  return NextResponse.json({ attempts: rows, violations: vios });
}

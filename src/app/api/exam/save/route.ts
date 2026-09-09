import { NextResponse } from "next/server";
import { db } from "@/db";
import { attempts, type AnswerState } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { and, eq } from "drizzle-orm";

export async function POST(req: Request) {
  const session = await requireRole("student");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { attemptId, answers } = await req.json();
  const [attempt] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, Number(attemptId)), eq(attempts.userId, session.userId)))
    .limit(1);
  if (!attempt) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  if (attempt.status !== "in_progress") {
    return NextResponse.json({ error: "Attempt already finished" }, { status: 409 });
  }

  await db
    .update(attempts)
    .set({ answers: (answers ?? {}) as Record<string, AnswerState> })
    .where(eq(attempts.id, attempt.id));
  return NextResponse.json({ ok: true });
}

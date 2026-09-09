import { NextResponse } from "next/server";
import { db } from "@/db";
import { attempts, violations } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { and, eq, sql } from "drizzle-orm";

// Log a proctoring violation (with optional webcam evidence snapshot)
export async function POST(req: Request) {
  const session = await requireRole("student");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { attemptId, type, detail, snapshot } = await req.json();
  const [attempt] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, Number(attemptId)), eq(attempts.userId, session.userId)))
    .limit(1);
  if (!attempt) return NextResponse.json({ error: "Attempt not found" }, { status: 404 });

  const [v] = await db
    .insert(violations)
    .values({
      attemptId: attempt.id,
      type: String(type || "unknown").slice(0, 48),
      detail: String(detail || "").slice(0, 500),
      snapshot: typeof snapshot === "string" && snapshot.length < 400000 ? snapshot : null,
    })
    .returning({ id: violations.id });

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(violations)
    .where(eq(violations.attemptId, attempt.id));

  return NextResponse.json({ ok: true, violationId: v.id, totalViolations: count });
}

// Attach the candidate's explanation/reason to a violation
export async function PUT(req: Request) {
  const session = await requireRole("student");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { violationId, reason } = await req.json();
  await db
    .update(violations)
    .set({ reason: String(reason || "").slice(0, 500) })
    .where(eq(violations.id, Number(violationId)));
  return NextResponse.json({ ok: true });
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Exam = {
  id: number;
  title: string;
  description: string;
  durationMinutes: number;
  questionCount: number;
};
type Attempt = {
  id: number;
  examId: number;
  status: string;
  score: number | null;
  totalMarks: number | null;
};
type Me = { id: number; loginId: string; name: string; role: string };

export default function StudentDashboard() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [examList, setExamList] = useState<Exam[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [instructionsFor, setInstructionsFor] = useState<Exam | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const meRes = await fetch("/api/auth/me", { cache: "no-store" });
        const meData = await meRes.json();

        if (!meData?.user) return router.replace("/");
        if (meData.user.role !== "student") return router.replace("/admin");

        setMe(meData.user);
        const res = await fetch("/api/student/exams");
        if (res.ok) {
          const d = await res.json();
          setExamList(d.exams);
          setAttempts(d.attempts);
        }
      } catch {
        router.replace("/");
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
  };

  const attemptFor = (examId: number) =>
    attempts.find((a) => a.examId === examId && a.status !== "in_progress");
  const inProgressFor = (examId: number) =>
    attempts.find((a) => a.examId === examId && a.status === "in_progress");

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Loading your dashboard…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-[#0b3d6b] text-white shadow">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center font-bold">PX</div>
            <div>
              <h1 className="font-bold">Candidate Dashboard</h1>
              <p className="text-xs text-blue-200">
                {me?.name} · Roll No: <span className="font-mono">{me?.loginId}</span>
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="text-sm bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg transition-colors"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          ⚠️ <b>Important:</b> Once you enter an exam, your camera stays on, the browser locks to
          fullscreen and all activity is monitored. Ensure you are in a quiet, well-lit room and your
          face is clearly visible to the webcam.
        </div>

        <h2 className="text-lg font-bold text-slate-800">Available Examinations</h2>

        {examList.length === 0 && (
          <div className="bg-white rounded-xl p-10 text-center text-slate-500 border">
            No active examinations right now. Please check back later.
          </div>
        )}

        <div className="grid gap-4">
          {examList.map((exam) => {
            const done = attemptFor(exam.id);
            const inProg = inProgressFor(exam.id);
            return (
              <div key={exam.id} className="bg-white rounded-xl border shadow-sm p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1">
                  <h3 className="font-bold text-slate-800">{exam.title}</h3>
                  <p className="text-sm text-slate-500 mt-1 line-clamp-2">{exam.description}</p>
                  <div className="flex flex-wrap gap-3 mt-3 text-xs">
                    <span className="bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full">⏱ {exam.durationMinutes} min</span>
                    <span className="bg-purple-50 text-purple-700 px-2.5 py-1 rounded-full">📝 {exam.questionCount} questions</span>
                    <span className="bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full">📷 AI Proctored</span>
                  </div>
                </div>
                <div className="shrink-0">
                  {done ? (
                    <button
                      onClick={() => router.push(`/result/${done.id}`)}
                      className="bg-slate-700 hover:bg-slate-800 text-white text-sm font-semibold px-5 py-2.5 rounded-lg"
                    >
                      View Result ({done.score}/{done.totalMarks})
                    </button>
                  ) : (
                    <button
                      onClick={() => { setInstructionsFor(exam); setAgreed(false); }}
                      className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-6 py-2.5 rounded-lg"
                    >
                      {inProg ? "Resume Exam →" : "Start Exam →"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Instructions modal (NTA style) */}
      {instructionsFor && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="bg-[#0b3d6b] text-white px-6 py-4 rounded-t-xl sticky top-0">
              <h3 className="font-bold">General Instructions — {instructionsFor.title}</h3>
            </div>
            <div className="p-6 text-sm text-slate-700 space-y-3">
              <ol className="list-decimal ml-5 space-y-2">
                <li>The clock is server-set. The countdown timer at the top right will display the remaining time. When the timer reaches zero, the exam is auto-submitted.</li>
                <li>Each correct answer awards the marks shown on the question; each wrong answer applies negative marking. Unanswered questions get zero.</li>
                <li><b>Camera monitoring is mandatory.</b> If your face is not visible, the exam pauses and you must provide a valid reason to continue. All incidents are recorded with webcam snapshots.</li>
                <li>The exam runs in <b>mandatory fullscreen</b>. Exiting fullscreen, switching tabs/windows, copying, pasting or right-clicking is logged as a violation.</li>
                <li>Exceeding the permitted violation limit will <b>terminate</b> your exam automatically and it will be flagged for review.</li>
                <li>Question palette colours: <span className="inline-block w-3 h-3 bg-green-500 rounded-sm" /> Answered, <span className="inline-block w-3 h-3 bg-red-500 rounded-sm" /> Not Answered, <span className="inline-block w-3 h-3 bg-purple-500 rounded-full" /> Marked for Review, <span className="inline-block w-3 h-3 bg-slate-300 rounded-sm" /> Not Visited.</li>
                <li>Use <b>Save &amp; Next</b> to record an answer. <b>Mark for Review &amp; Next</b> flags the question for revisiting.</li>
              </ol>
              <label className="flex items-start gap-2 mt-4 p-3 bg-slate-50 rounded-lg border cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I have read and understood the instructions. I agree to webcam monitoring and evidence
                  capture during this examination, and I declare I will not use unfair means.
                </span>
              </label>
            </div>
            <div className="px-6 py-4 border-t flex justify-end gap-3 sticky bottom-0 bg-white rounded-b-xl">
              <button
                onClick={() => setInstructionsFor(null)}
                className="px-5 py-2.5 text-sm rounded-lg border border-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                disabled={!agreed}
                onClick={() => router.push(`/exam/${instructionsFor.id}`)}
                className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white"
              >
                Proceed to Exam →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

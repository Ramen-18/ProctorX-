"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Result = {
  id: number;
  status: string;
  score: number | null;
  totalMarks: number | null;
  correctCount: number | null;
  wrongCount: number | null;
  startedAt: string;
  submittedAt: string | null;
  examTitle: string;
};
type Vio = { id: number; type: string; detail: string; reason: string | null; createdAt: string };

const TYPE_LABELS: Record<string, string> = {
  face_lost: "😶 Face not visible",
  fullscreen_exit: "🖥️ Exited fullscreen",
  tab_switch: "🔄 Tab / window switch",
  copy_paste: "📋 Copy / paste / right-click",
  devtools: "🔧 Blocked key combination",
  multi_face: "👥 Multiple faces detected",
};

export default function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [result, setResult] = useState<Result | null>(null);
  const [vios, setVios] = useState<Vio[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/exam/result/${id}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error || "Failed");
        return r.json();
      })
      .then((d) => {
        setResult(d.attempt);
        setVios(d.violations);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        {error} — <button className="underline ml-1" onClick={() => router.push("/")}>go home</button>
      </div>
    );
  }
  if (!result) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading result…</div>;
  }

  const pct =
    result.totalMarks && result.totalMarks > 0
      ? Math.max(0, Math.round(((result.score ?? 0) / result.totalMarks) * 100))
      : 0;
  const terminated = result.status === "terminated";

  return (
    <div className="min-h-screen bg-slate-100 py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className={`rounded-2xl p-8 text-center text-white shadow-lg ${terminated ? "bg-gradient-to-br from-red-600 to-red-800" : "bg-gradient-to-br from-[#0b3d6b] to-blue-600"}`}>
          <div className="text-5xl mb-3">{terminated ? "🚫" : "🎉"}</div>
          <h1 className="text-xl font-bold">{terminated ? "Exam Terminated" : "Exam Submitted Successfully"}</h1>
          <p className="text-sm opacity-80 mt-1">{result.examTitle}</p>
          {terminated && (
            <p className="text-xs bg-white/15 rounded-lg px-4 py-2 mt-4 inline-block">
              The exam was terminated because the proctoring violation limit was exceeded. This attempt is flagged for administrator review.
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl shadow p-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div>
              <p className="text-3xl font-extrabold text-[#0b3d6b]">{result.score ?? 0}</p>
              <p className="text-xs text-slate-500 mt-1">Score / {result.totalMarks ?? 0}</p>
            </div>
            <div>
              <p className="text-3xl font-extrabold text-emerald-600">{result.correctCount ?? 0}</p>
              <p className="text-xs text-slate-500 mt-1">Correct</p>
            </div>
            <div>
              <p className="text-3xl font-extrabold text-red-500">{result.wrongCount ?? 0}</p>
              <p className="text-xs text-slate-500 mt-1">Incorrect</p>
            </div>
            <div>
              <p className="text-3xl font-extrabold text-slate-700">{pct}%</p>
              <p className="text-xs text-slate-500 mt-1">Percentage</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow p-6">
          <h2 className="font-bold text-slate-800 mb-4">🛡️ Proctoring Incident Report ({vios.length})</h2>
          {vios.length === 0 ? (
            <p className="text-sm text-emerald-600">✅ Clean attempt — no violations were recorded. Well done!</p>
          ) : (
            <div className="space-y-3">
              {vios.map((v) => (
                <div key={v.id} className="border rounded-xl p-4 text-sm">
                  <div className="flex justify-between flex-wrap gap-2">
                    <span className="font-semibold">{TYPE_LABELS[v.type] ?? v.type}</span>
                    <span className="text-xs text-slate-400">{new Date(v.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-slate-500 text-xs mt-1">{v.detail}</p>
                  {v.reason && (
                    <p className="text-xs mt-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      <b>Candidate&apos;s reason:</b> {v.reason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="text-center">
          <button
            onClick={() => router.push("/student")}
            className="bg-[#0b3d6b] hover:bg-blue-900 text-white font-semibold px-8 py-3 rounded-xl"
          >
            ← Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

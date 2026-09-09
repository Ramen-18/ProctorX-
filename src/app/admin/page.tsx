"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Exam = {
  id: number;
  title: string;
  description: string;
  durationMinutes: number;
  isActive: boolean;
  maxViolations: number;
  questionCount: number;
};
type Question = {
  id: number;
  subject: string;
  text: string;
  options: string[];
  correctIndex: number;
  marks: number;
  negativeMarks: number;
  orderIndex: number;
};
type Student = { id: number; loginId: string; name: string; createdAt: string };
type AttemptRow = {
  id: number;
  status: string;
  score: number | null;
  totalMarks: number | null;
  startedAt: string;
  submittedAt: string | null;
  examTitle: string;
  studentName: string;
  studentLoginId: string;
};
type Vio = {
  id: number;
  attemptId: number;
  type: string;
  detail: string;
  reason: string | null;
  snapshot: string | null;
  createdAt: string;
};

const VIO_LABELS: Record<string, string> = {
  face_lost: "Face not visible",
  fullscreen_exit: "Fullscreen exit",
  tab_switch: "Tab switch",
  copy_paste: "Copy/paste/right-click",
  devtools: "Blocked keys",
  multi_face: "Multiple faces",
};

const emptyQ = {
  subject: "Physics",
  text: "",
  options: ["", "", "", ""],
  correctIndex: 0,
  marks: 4,
  negativeMarks: 1,
};

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"exams" | "students" | "monitor">("exams");
  const [me, setMe] = useState<{ name: string } | null>(null);

  // exams
  const [examsList, setExamsList] = useState<Exam[]>([]);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [showExamForm, setShowExamForm] = useState(false);
  const [examForm, setExamForm] = useState({ title: "", description: "", durationMinutes: 60, maxViolations: 6 });
  const [qForm, setQForm] = useState<typeof emptyQ & { id?: number }>({ ...emptyQ });
  const [showQForm, setShowQForm] = useState(false);

  // students
  const [students, setStudents] = useState<Student[]>([]);
  const [newStudentName, setNewStudentName] = useState("");
  const [newCreds, setNewCreds] = useState<{ loginId: string; password: string; name: string } | null>(null);

  // monitoring
  const [attemptRows, setAttemptRows] = useState<AttemptRow[]>([]);
  const [vios, setVios] = useState<Vio[]>([]);
  const [openAttempt, setOpenAttempt] = useState<number | null>(null);

  const loadExams = useCallback(async () => {
    const r = await fetch("/api/admin/exams");
    if (r.ok) setExamsList((await r.json()).exams);
  }, []);
  const loadStudents = useCallback(async () => {
    const r = await fetch("/api/admin/students");
    if (r.ok) setStudents((await r.json()).students);
  }, []);
  const loadMonitor = useCallback(async () => {
    const r = await fetch("/api/admin/attempts");
    if (r.ok) {
      const d = await r.json();
      setAttemptRows(d.attempts);
      setVios(d.violations);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/auth/me", { cache: "no-store" });
        const d = await r.json();

        if (!d?.user) return router.replace("/");
        if (d.user.role !== "admin") return router.replace("/student");

        setMe(d.user);
        loadExams();
        loadStudents();
        loadMonitor();
      } catch {
        router.replace("/");
      }
    })();
  }, [router, loadExams, loadStudents, loadMonitor]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
  };

  // ---------- exam actions ----------
  const createExam = async () => {
    if (!examForm.title.trim()) return;
    await fetch("/api/admin/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(examForm),
    });
    setShowExamForm(false);
    setExamForm({ title: "", description: "", durationMinutes: 60, maxViolations: 6 });
    loadExams();
  };
  const toggleActive = async (exam: Exam) => {
    await fetch(`/api/admin/exams/${exam.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !exam.isActive }),
    });
    loadExams();
  };
  const deleteExam = async (exam: Exam) => {
    if (!confirm(`Delete "${exam.title}" and all its questions/attempts?`)) return;
    await fetch(`/api/admin/exams/${exam.id}`, { method: "DELETE" });
    if (editingExam?.id === exam.id) setEditingExam(null);
    loadExams();
  };
  const openQuestions = async (exam: Exam) => {
    setEditingExam(exam);
    const r = await fetch(`/api/admin/exams/${exam.id}`);
    if (r.ok) setExamQuestions((await r.json()).questions);
  };
  const saveQuestion = async () => {
    if (!editingExam || !qForm.text.trim() || qForm.options.some((o) => !o.trim())) return;
    if (qForm.id) {
      await fetch(`/api/admin/questions/${qForm.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(qForm),
      });
    } else {
      await fetch(`/api/admin/exams/${editingExam.id}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...qForm, orderIndex: examQuestions.length }),
      });
    }
    setShowQForm(false);
    setQForm({ ...emptyQ });
    openQuestions(editingExam);
    loadExams();
  };
  const deleteQuestion = async (qid: number) => {
    if (!editingExam || !confirm("Delete this question?")) return;
    await fetch(`/api/admin/questions/${qid}`, { method: "DELETE" });
    openQuestions(editingExam);
    loadExams();
  };

  // ---------- student actions ----------
  const createStudent = async () => {
    if (!newStudentName.trim()) return;
    const r = await fetch("/api/admin/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newStudentName.trim() }),
    });
    if (r.ok) {
      const d = await r.json();
      setNewCreds({ loginId: d.student.loginId, password: d.password, name: d.student.name });
      setNewStudentName("");
      loadStudents();
    }
  };

  const viosFor = (attemptId: number) => vios.filter((v) => v.attemptId === attemptId);

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-[#0b3d6b] text-white shadow">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center font-bold">PX</div>
            <div>
              <h1 className="font-bold">Examination Control Centre</h1>
              <p className="text-xs text-blue-200">Administrator · {me?.name}</p>
            </div>
          </div>
          <button onClick={logout} className="text-sm bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg">
            Sign Out
          </button>
        </div>
        <div className="max-w-6xl mx-auto px-4 flex gap-1">
          {(
            [
              ["exams", "📝 Exams & Questions"],
              ["students", "🎓 Candidates"],
              ["monitor", "🛡️ Proctoring Monitor"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => {
                setTab(key);
                if (key === "monitor") loadMonitor();
              }}
              className={`px-4 py-2.5 text-sm font-semibold rounded-t-lg ${
                tab === key ? "bg-slate-100 text-[#0b3d6b]" : "text-blue-200 hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* ================= EXAMS TAB ================= */}
        {tab === "exams" && !editingExam && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-slate-800">All Examinations</h2>
              <button
                onClick={() => setShowExamForm(true)}
                className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-lg"
              >
                + Create Exam
              </button>
            </div>

            {showExamForm && (
              <div className="bg-white rounded-xl border p-5 space-y-3">
                <input
                  value={examForm.title}
                  onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                  placeholder="Exam title, e.g. JEE Main Mock Test 2"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
                <textarea
                  value={examForm.description}
                  onChange={(e) => setExamForm({ ...examForm, description: e.target.value })}
                  placeholder="Description / instructions summary"
                  rows={2}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
                <div className="flex gap-3 flex-wrap">
                  <label className="text-sm flex items-center gap-2">
                    Duration (min):
                    <input
                      type="number"
                      value={examForm.durationMinutes}
                      onChange={(e) => setExamForm({ ...examForm, durationMinutes: Number(e.target.value) })}
                      className="border rounded-lg px-2 py-1.5 w-20 text-sm"
                    />
                  </label>
                  <label className="text-sm flex items-center gap-2">
                    Max violations before termination:
                    <input
                      type="number"
                      value={examForm.maxViolations}
                      onChange={(e) => setExamForm({ ...examForm, maxViolations: Number(e.target.value) })}
                      className="border rounded-lg px-2 py-1.5 w-16 text-sm"
                    />
                  </label>
                </div>
                <div className="flex gap-2">
                  <button onClick={createExam} className="bg-[#0b3d6b] text-white text-sm px-4 py-2 rounded-lg font-semibold">Save Exam</button>
                  <button onClick={() => setShowExamForm(false)} className="border text-sm px-4 py-2 rounded-lg">Cancel</button>
                </div>
              </div>
            )}

            {examsList.map((exam) => (
              <div key={exam.id} className="bg-white rounded-xl border p-5 flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-52">
                  <h3 className="font-bold text-slate-800">{exam.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    ⏱ {exam.durationMinutes} min · 📝 {exam.questionCount} questions · ⚠ limit {exam.maxViolations}
                  </p>
                </div>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${exam.isActive ? "bg-green-100 text-green-700" : "bg-slate-200 text-slate-500"}`}>
                  {exam.isActive ? "LIVE" : "DRAFT"}
                </span>
                <div className="flex gap-2">
                  <button onClick={() => openQuestions(exam)} className="text-sm border px-3 py-1.5 rounded-lg hover:bg-slate-50 font-semibold">
                    Edit Questions
                  </button>
                  <button onClick={() => toggleActive(exam)} className="text-sm border px-3 py-1.5 rounded-lg hover:bg-slate-50">
                    {exam.isActive ? "Unpublish" : "Publish"}
                  </button>
                  <button onClick={() => deleteExam(exam)} className="text-sm border border-red-200 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ============ QUESTION EDITOR ============ */}
        {tab === "exams" && editingExam && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <button onClick={() => setEditingExam(null)} className="text-sm text-blue-700 hover:underline">← Back to exams</button>
                <h2 className="font-bold text-slate-800">{editingExam.title} — Question Paper</h2>
              </div>
              <button
                onClick={() => { setQForm({ ...emptyQ }); setShowQForm(true); }}
                className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-lg"
              >
                + Add Question
              </button>
            </div>

            {showQForm && (
              <div className="bg-white rounded-xl border-2 border-blue-200 p-5 space-y-3">
                <div className="flex gap-3 flex-wrap">
                  <input
                    value={qForm.subject}
                    onChange={(e) => setQForm({ ...qForm, subject: e.target.value })}
                    placeholder="Subject (e.g. Physics)"
                    className="border rounded-lg px-3 py-2 text-sm w-44"
                  />
                  <label className="text-sm flex items-center gap-1.5">
                    +Marks
                    <input type="number" value={qForm.marks} onChange={(e) => setQForm({ ...qForm, marks: Number(e.target.value) })} className="border rounded-lg px-2 py-1.5 w-16 text-sm" />
                  </label>
                  <label className="text-sm flex items-center gap-1.5">
                    −Marks
                    <input type="number" value={qForm.negativeMarks} onChange={(e) => setQForm({ ...qForm, negativeMarks: Number(e.target.value) })} className="border rounded-lg px-2 py-1.5 w-16 text-sm" />
                  </label>
                </div>
                <textarea
                  value={qForm.text}
                  onChange={(e) => setQForm({ ...qForm, text: e.target.value })}
                  placeholder="Question text…"
                  rows={3}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
                {qForm.options.map((opt, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correct"
                      checked={qForm.correctIndex === i}
                      onChange={() => setQForm({ ...qForm, correctIndex: i })}
                      title="Mark as correct answer"
                    />
                    <span className="text-xs font-bold text-slate-400 w-6">({String.fromCharCode(65 + i)})</span>
                    <input
                      value={opt}
                      onChange={(e) => {
                        const options = [...qForm.options];
                        options[i] = e.target.value;
                        setQForm({ ...qForm, options });
                      }}
                      placeholder={`Option ${String.fromCharCode(65 + i)}`}
                      className="flex-1 border rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                ))}
                <p className="text-xs text-slate-400">Select the radio button next to the correct option.</p>
                <div className="flex gap-2">
                  <button onClick={saveQuestion} className="bg-[#0b3d6b] text-white text-sm px-5 py-2 rounded-lg font-semibold">
                    {qForm.id ? "Update Question" : "Add Question"}
                  </button>
                  <button onClick={() => { setShowQForm(false); setQForm({ ...emptyQ }); }} className="border text-sm px-4 py-2 rounded-lg">Cancel</button>
                </div>
              </div>
            )}

            {examQuestions.map((qq, idx) => (
              <div key={qq.id} className="bg-white rounded-xl border p-5">
                <div className="flex justify-between gap-3 flex-wrap">
                  <div className="flex-1 min-w-60">
                    <p className="text-xs font-bold text-blue-600 mb-1">Q{idx + 1} · {qq.subject} · +{qq.marks}/−{qq.negativeMarks}</p>
                    <p className="text-sm text-slate-800">{qq.text}</p>
                    <div className="grid sm:grid-cols-2 gap-1.5 mt-2">
                      {qq.options.map((o, i) => (
                        <p key={i} className={`text-xs px-2.5 py-1.5 rounded-lg ${i === qq.correctIndex ? "bg-green-50 text-green-700 font-semibold border border-green-200" : "bg-slate-50 text-slate-600"}`}>
                          ({String.fromCharCode(65 + i)}) {o} {i === qq.correctIndex && "✓"}
                        </p>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2 items-start">
                    <button
                      onClick={() => {
                        setQForm({
                          id: qq.id,
                          subject: qq.subject,
                          text: qq.text,
                          options: [...qq.options],
                          correctIndex: qq.correctIndex,
                          marks: qq.marks,
                          negativeMarks: qq.negativeMarks,
                        });
                        setShowQForm(true);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-xs border px-3 py-1.5 rounded-lg hover:bg-slate-50 font-semibold"
                    >
                      Edit
                    </button>
                    <button onClick={() => deleteQuestion(qq.id)} className="text-xs border border-red-200 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50">
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {examQuestions.length === 0 && !showQForm && (
              <div className="bg-white border rounded-xl p-10 text-center text-slate-400 text-sm">No questions yet — add the first one.</div>
            )}
          </div>
        )}

        {/* ================= STUDENTS TAB ================= */}
        {tab === "students" && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border p-5">
              <h2 className="font-bold text-slate-800 mb-3">Register New Candidate</h2>
              <div className="flex gap-2 flex-wrap">
                <input
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  placeholder="Candidate full name"
                  className="flex-1 min-w-52 border rounded-lg px-3 py-2 text-sm"
                />
                <button onClick={createStudent} className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-5 py-2 rounded-lg">
                  Generate ID & Password
                </button>
              </div>
              {newCreds && (
                <div className="mt-4 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm">
                  <p className="font-bold text-emerald-800 mb-2">✅ Credentials generated for {newCreds.name} — share these securely (password is shown only once):</p>
                  <p>Application ID: <b className="font-mono text-base">{newCreds.loginId}</b></p>
                  <p>Password: <b className="font-mono text-base">{newCreds.password}</b></p>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3">Application ID</th>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id} className="border-t">
                      <td className="px-5 py-3 font-mono font-semibold">{s.loginId}</td>
                      <td className="px-5 py-3">{s.name}</td>
                      <td className="px-5 py-3 text-slate-500">{new Date(s.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= MONITOR TAB ================= */}
        {tab === "monitor" && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-slate-800">Attempts & Proctoring Incidents</h2>
              <button onClick={loadMonitor} className="text-sm border px-4 py-2 rounded-lg bg-white hover:bg-slate-50">↻ Refresh</button>
            </div>
            {attemptRows.length === 0 && (
              <div className="bg-white border rounded-xl p-10 text-center text-slate-400 text-sm">No exam attempts yet.</div>
            )}
            {attemptRows.map((a) => {
              const list = viosFor(a.id);
              return (
                <div key={a.id} className="bg-white rounded-xl border overflow-hidden">
                  <button
                    onClick={() => setOpenAttempt(openAttempt === a.id ? null : a.id)}
                    className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-slate-50"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-slate-800 truncate">
                        {a.studentName} <span className="font-mono text-xs text-slate-400">({a.studentLoginId})</span>
                      </p>
                      <p className="text-xs text-slate-500 truncate">{a.examTitle} · started {new Date(a.startedAt).toLocaleString()}</p>
                    </div>
                    <span className={`text-xs font-bold px-3 py-1 rounded-full shrink-0 ${
                      a.status === "terminated" ? "bg-red-100 text-red-700" : a.status === "submitted" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                    }`}>
                      {a.status.toUpperCase()}
                    </span>
                    <span className="text-sm font-bold text-slate-700 shrink-0">{a.score ?? "—"}{a.totalMarks ? `/${a.totalMarks}` : ""}</span>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${list.length ? "bg-red-500 text-white" : "bg-emerald-100 text-emerald-700"}`}>
                      ⚠ {list.length}
                    </span>
                  </button>
                  {openAttempt === a.id && (
                    <div className="border-t bg-slate-50 p-5 space-y-3">
                      {list.length === 0 && <p className="text-sm text-emerald-600">✅ Clean attempt — no violations recorded.</p>}
                      {list.map((v) => (
                        <div key={v.id} className="bg-white border rounded-xl p-4 flex gap-4 flex-wrap">
                          {v.snapshot ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={v.snapshot} alt="Evidence snapshot" className="w-40 h-30 object-cover rounded-lg border shrink-0" />
                          ) : (
                            <div className="w-40 h-28 bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-400 shrink-0">No snapshot</div>
                          )}
                          <div className="flex-1 min-w-52 text-sm">
                            <p className="font-bold text-slate-800">{VIO_LABELS[v.type] ?? v.type}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{v.detail} · {new Date(v.createdAt).toLocaleString()}</p>
                            {v.reason ? (
                              <p className="text-xs mt-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                <b>Candidate&apos;s explanation:</b> {v.reason}
                              </p>
                            ) : (
                              <p className="text-xs mt-2 text-slate-400 italic">No explanation provided.</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

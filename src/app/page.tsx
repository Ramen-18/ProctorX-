"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getRoleRedirectPath } from "@/lib/role";

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState<"student" | "admin">("student");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let ignore = false;

    const checkSession = async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = await res.json();

        if (!ignore && data?.user) {
          router.replace(getRoleRedirectPath(data.user.role));
        }
      } catch {
        // ignore and stay on login page
      }
    };

    void checkSession();
    return () => {
      ignore = true;
    };
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId, password, role }),
      });
      const data = await res.json().catch(() => ({} as { error?: string }));
      if (!res.ok) {
        setError(
          res.status >= 500
            ? "The exam service is not configured. Start PostgreSQL and set DATABASE_URL, then retry."
            : data.error || "Login failed"
        );
      } else {
        router.replace(getRoleRedirectPath(data.role));
      }
    } catch {
      setError("Network error. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top government-style strip */}
      <div className="bg-[#0b3d6b] text-white text-xs py-1.5 px-4 flex justify-between">
        <span>National Online Examination Portal</span>
        <span>Helpline: 1800-XXX-EXAM (Toll Free)</span>
      </div>

      {/* Header */}
      <header className="bg-white border-b-4 border-orange-500 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#0b3d6b] to-blue-500 flex items-center justify-center text-white text-2xl font-bold shrink-0">
            PX
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0b3d6b]">ProctorX Examination Authority</h1>
            <p className="text-sm text-slate-600">
              Secure AI-Proctored Computer Based Test (CBT) Platform
            </p>
          </div>
        </div>
      </header>

      {/* Marquee-style notice */}
      <div className="bg-orange-50 border-b border-orange-200 text-orange-800 text-sm py-2 px-4 overflow-hidden whitespace-nowrap">
        📢 Notice: Candidates must allow camera access before starting the exam. Face must remain visible at all times. Leaving fullscreen or switching tabs is recorded as a violation.
      </div>

      <main className="flex-1 flex items-center justify-center p-4 bg-gradient-to-b from-slate-100 to-slate-200">
        <div className="grid md:grid-cols-2 gap-6 max-w-4xl w-full">
          {/* Info panel */}
          <div className="bg-[#0b3d6b] text-white rounded-xl p-8 hidden md:flex flex-col justify-center">
            <h2 className="text-2xl font-bold mb-4">Examination Security</h2>
            <ul className="space-y-3 text-sm text-blue-100">
              <li className="flex gap-2"><span>📷</span> Live face monitoring throughout the exam</li>
              <li className="flex gap-2"><span>🖥️</span> Mandatory fullscreen lock — exits are flagged</li>
              <li className="flex gap-2"><span>🚫</span> Tab switching, copy/paste &amp; right-click blocked</li>
              <li className="flex gap-2"><span>📸</span> Evidence snapshots captured on every violation</li>
              <li className="flex gap-2"><span>⏸️</span> Exam pauses if face is not visible — a valid reason must be given to continue</li>
              <li className="flex gap-2"><span>⚠️</span> Repeated violations auto-terminate the exam</li>
            </ul>
            <div className="mt-6 text-xs text-blue-200 border-t border-blue-800 pt-4">
              Demo credentials — Student: <b>STU240001 / student@123</b> · Admin: <b>ADMIN001 / admin@123</b>
            </div>
          </div>

          {/* Login card */}
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            <div className="flex">
              <button
                onClick={() => { setRole("student"); setError(""); }}
                className={`flex-1 py-3 text-sm font-semibold transition-colors ${
                  role === "student"
                    ? "bg-[#0b3d6b] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                🎓 Candidate Login
              </button>
              <button
                onClick={() => { setRole("admin"); setError(""); }}
                className={`flex-1 py-3 text-sm font-semibold transition-colors ${
                  role === "admin"
                    ? "bg-[#0b3d6b] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                🛡️ Administrator Login
              </button>
            </div>

            <form onSubmit={submit} className="p-8 space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {role === "student" ? "Application / Roll Number" : "Admin ID"}
                </label>
                <input
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value.toUpperCase())}
                  placeholder={role === "student" ? "e.g. STU240001" : "e.g. ADMIN001"}
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-2.5">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-semibold py-3 rounded-lg transition-colors"
              >
                {loading ? "Verifying…" : "Sign In Securely"}
              </button>

              <p className="text-xs text-slate-500 text-center">
                By signing in you agree to be monitored via webcam during the examination as per proctoring policy.
              </p>
            </form>
          </div>
        </div>
      </main>

      <footer className="bg-[#0b3d6b] text-blue-200 text-xs text-center py-3">
        © {new Date().getFullYear()} ProctorX Examination Authority · Secure CBT Platform (inspired by NTA JEE portal)
      </footer>
    </div>
  );
}

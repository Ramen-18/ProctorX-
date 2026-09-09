"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Question = {
  id: number;
  subject: string;
  text: string;
  options: string[];
  marks: number;
  negativeMarks: number;
};
type Ans = { selected: number | null; marked: boolean; visited: boolean };
type PauseInfo = {
  type: string;
  title: string;
  message: string;
  violationId: number | null;
  needsFullscreen: boolean;
  requiresFace: boolean;
};

const MEDIAPIPE_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm";
const FACE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

export default function ExamRoom({ examId }: { examId: number }) {
  const router = useRouter();

  // ---------- phase & exam state ----------
  const [phase, setPhase] = useState<"check" | "live">("check");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const [examMeta, setExamMeta] = useState<{
    id: number;
    title: string;
    durationMinutes: number;
    maxViolations: number;
  } | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const attemptIdRef = useRef<number | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, Ans>>({});
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const [current, setCurrent] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);

  // ---------- proctoring state ----------
  const [cameraOk, setCameraOk] = useState(false);
  const [detectorMode, setDetectorMode] = useState<"loading" | "mediapipe" | "native" | "basic">("loading");
  const [faceVisible, setFaceVisible] = useState(true);
  const faceVisibleRef = useRef(true);
  const [violationCount, setViolationCount] = useState(0);
  const [pause, setPause] = useState<PauseInfo | null>(null);
  const pauseRef = useRef<PauseInfo | null>(null);
  pauseRef.current = pause;
  const [reasonText, setReasonText] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<{ mode: string; detect: (v: HTMLVideoElement) => Promise<number> } | null>(null);
  const faceMissRef = useRef(0);
  const cooldownRef = useRef<Record<string, number>>({});
  const submittingRef = useRef(false);
  const maxViolationsRef = useRef(6);

  // Attach the shared camera stream to whichever <video> is mounted
  const attachVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play().catch(() => {});
    }
  }, []);

  // ---------- camera + face detector setup ----------
  const enableCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setCameraOk(true);
      loadDetector();
    } catch {
      setFatal(
        "Camera access was denied. The examination cannot proceed without webcam monitoring. Allow camera access in your browser settings and reload this page."
      );
    }
  };

  const loadDetector = async () => {
    // 1) Try MediaPipe BlazeFace
    try {
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
      const fd = await vision.FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: FACE_MODEL },
        runningMode: "VIDEO",
      });
      detectorRef.current = {
        mode: "mediapipe",
        detect: async (v) => fd.detectForVideo(v, performance.now()).detections.length,
      };
      setDetectorMode("mediapipe");
      return;
    } catch {
      /* fall through */
    }
    // 2) Try native FaceDetector API
    try {
      const NativeFD = (window as unknown as { FaceDetector?: new (o?: object) => { detect: (v: HTMLVideoElement) => Promise<unknown[]> } }).FaceDetector;
      if (NativeFD) {
        const fd = new NativeFD({ fastMode: true, maxDetectedFaces: 3 });
        // probe once
        detectorRef.current = { mode: "native", detect: async (v) => (await fd.detect(v)).length };
        setDetectorMode("native");
        return;
      }
    } catch {
      /* fall through */
    }
    // 3) Basic mode: camera presence only
    detectorRef.current = { mode: "basic", detect: async () => 1 };
    setDetectorMode("basic");
  };

  const captureSnapshot = (): string | null => {
    try {
      const v = videoRef.current;
      if (!v || v.videoWidth === 0) return null;
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 240;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(v, 0, 0, 320, 240);
      return c.toDataURL("image/jpeg", 0.55);
    } catch {
      return null;
    }
  };

  // ---------- violation engine ----------
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const logViolation = useCallback(
    async (
      type: string,
      detail: string,
      opts: { pause?: boolean; needsFullscreen?: boolean; requiresFace?: boolean; title?: string; message?: string; cooldownMs?: number } = {}
    ) => {
      const id = attemptIdRef.current;
      if (!id || submittingRef.current) return;
      const now = Date.now();
      const cd = opts.cooldownMs ?? 0;
      if (cd > 0 && now - (cooldownRef.current[type] ?? 0) < cd) return;
      cooldownRef.current[type] = now;

      const snapshot = captureSnapshot();
      let violationId: number | null = null;
      let total = violationCount + 1;
      try {
        const res = await fetch("/api/exam/violation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ attemptId: id, type, detail, snapshot }),
        });
        if (res.ok) {
          const d = await res.json();
          violationId = d.violationId;
          total = d.totalViolations;
        }
      } catch {
        /* offline — still enforce locally */
      }
      setViolationCount(total);

      if (total >= maxViolationsRef.current) {
        showToast("Violation limit exceeded — exam is being terminated.");
        await doSubmit(true);
        return;
      }

      if (opts.pause && !pauseRef.current) {
        setReasonText("");
        setPause({
          type,
          title: opts.title ?? "Proctoring Alert",
          message: opts.message ?? "A violation was detected.",
          violationId,
          needsFullscreen: opts.needsFullscreen ?? false,
          requiresFace: opts.requiresFace ?? false,
        });
      } else if (!opts.pause) {
        showToast(`⚠️ Violation recorded: ${detail}`);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [violationCount]
  );

  // ---------- start exam ----------
  const beginExam = async () => {
    if (!cameraOk || starting) return;
    setStarting(true);
    try {
      await document.documentElement.requestFullscreen().catch(() => {});
      const res = await fetch("/api/exam/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.attemptId) {
          router.replace(`/result/${data.attemptId}`);
          return;
        }
        setFatal(data.error || "Could not start the exam.");
        return;
      }
      setExamMeta(data.exam);
      maxViolationsRef.current = data.exam.maxViolations || 6;
      setQuestions(data.questions);
      setAttemptId(data.attempt.id);
      attemptIdRef.current = data.attempt.id;
      setExpiresAt(new Date(data.attempt.expiresAt).getTime());
      const saved: Record<string, Ans> = data.attempt.answers || {};
      const init: Record<string, Ans> = {};
      for (const q of data.questions as Question[]) {
        init[String(q.id)] = saved[String(q.id)] ?? { selected: null, marked: false, visited: false };
      }
      if (data.questions.length > 0) init[String(data.questions[0].id)].visited = true;
      setAnswers(init);
      setPhase("live");
    } finally {
      setStarting(false);
    }
  };

  // ---------- submit ----------
  const doSubmit = useCallback(async (terminated: boolean) => {
    if (submittingRef.current || !attemptIdRef.current) return;
    submittingRef.current = true;
    try {
      const res = await fetch("/api/exam/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: attemptIdRef.current, answers: answersRef.current, terminated }),
      });
      const d = await res.json();
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      streamRef.current?.getTracks().forEach((t) => t.stop());
      router.replace(`/result/${d.attemptId ?? attemptIdRef.current}`);
    } catch {
      submittingRef.current = false;
      showToast("Submission failed — check connection and retry.");
    }
  }, [router]);

  // ---------- timer ----------
  useEffect(() => {
    if (phase !== "live" || !expiresAt) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setTimeLeft(left);
      if (left <= 0) {
        clearInterval(t);
        doSubmit(false);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [phase, expiresAt, doSubmit]);

  // ---------- autosave ----------
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => {
      if (!attemptIdRef.current) return;
      fetch("/api/exam/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: attemptIdRef.current, answers: answersRef.current }),
      }).catch(() => {});
    }, 10000);
    return () => clearInterval(t);
  }, [phase]);

  // ---------- face monitoring loop ----------
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(async () => {
      const v = videoRef.current;
      const det = detectorRef.current;
      if (!v || !det || submittingRef.current) return;

      // camera stream killed?
      const track = streamRef.current?.getVideoTracks()[0];
      if (!track || track.readyState === "ended") {
        setFaceVisible(false);
        faceVisibleRef.current = false;
        logViolation("face_lost", "Camera feed was disabled or disconnected", {
          pause: true,
          requiresFace: false,
          title: "Camera Disconnected",
          message:
            "Your camera feed stopped. The exam has been paused. Explain what happened; reconnect your camera to continue.",
          cooldownMs: 15000,
        });
        return;
      }
      if (v.videoWidth === 0) return;

      let count = 1;
      try {
        count = await det.detect(v);
      } catch {
        return;
      }

      if (count >= 1) {
        faceMissRef.current = 0;
        setFaceVisible(true);
        faceVisibleRef.current = true;
        if (count > 1) {
          logViolation("multi_face", `${count} faces detected in camera frame`, { cooldownMs: 30000 });
        }
      } else {
        faceMissRef.current += 1;
        setFaceVisible(false);
        faceVisibleRef.current = false;
        if (faceMissRef.current >= 3 && !pauseRef.current) {
          logViolation("face_lost", "Candidate face not visible in camera", {
            pause: true,
            requiresFace: det.mode !== "basic",
            title: "Face Not Detected — Exam Paused",
            message:
              "Your face is no longer visible to the webcam. The exam has been paused and this incident has been recorded with a snapshot. Provide a valid reason and position your face in front of the camera to continue.",
            cooldownMs: 8000,
          });
        }
      }
    }, 1200);
    return () => clearInterval(t);
  }, [phase, logViolation]);

  // ---------- anti-cheat listeners ----------
  useEffect(() => {
    if (phase !== "live") return;

    const onFsChange = () => {
      if (!document.fullscreenElement && !submittingRef.current) {
        logViolation("fullscreen_exit", "Candidate exited fullscreen mode", {
          pause: true,
          needsFullscreen: true,
          title: "Fullscreen Exited — Exam Paused",
          message:
            "You left the mandatory fullscreen mode. This incident has been recorded with a webcam snapshot. Provide a reason to re-enter the exam.",
          cooldownMs: 3000,
        });
      }
    };
    const onVisibility = () => {
      if (document.hidden && !submittingRef.current) {
        logViolation("tab_switch", "Candidate switched tab / minimised window", {
          pause: true,
          needsFullscreen: !document.fullscreenElement,
          title: "Tab Switch Detected — Exam Paused",
          message:
            "You switched to another tab or window. This is strictly prohibited and has been recorded. Provide a reason to continue.",
          cooldownMs: 3000,
        });
      }
    };
    const block = (e: Event) => {
      e.preventDefault();
      logViolation("copy_paste", `Attempted ${e.type} operation`, { cooldownMs: 10000 });
    };
    const onCtx = (e: MouseEvent) => {
      e.preventDefault();
      logViolation("copy_paste", "Right-click attempted", { cooldownMs: 15000 });
    };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        (e.ctrlKey && e.shiftKey && ["i", "j", "c"].includes(k)) ||
        (e.ctrlKey && ["u", "s", "p"].includes(k)) ||
        (e.metaKey && ["u", "s", "p"].includes(k))
      ) {
        e.preventDefault();
        logViolation("devtools", `Blocked key combination (${e.key})`, { cooldownMs: 10000 });
      }
      if ((e.ctrlKey || e.metaKey) && ["c", "v", "x", "a"].includes(k)) {
        e.preventDefault();
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!submittingRef.current) e.preventDefault();
    };

    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("copy", block);
    document.addEventListener("paste", block);
    document.addEventListener("cut", block);
    document.addEventListener("contextmenu", onCtx);
    document.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("copy", block);
      document.removeEventListener("paste", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("contextmenu", onCtx);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [phase, logViolation]);

  // cleanup camera on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // ---------- resume from pause ----------
  const resumeExam = async () => {
    if (!pause) return;
    if (reasonText.trim().length < 10) return;
    if (pause.requiresFace && !faceVisibleRef.current) return;
    if (pause.violationId) {
      fetch("/api/exam/violation", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ violationId: pause.violationId, reason: reasonText.trim() }),
      }).catch(() => {});
    }
    if (pause.needsFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    faceMissRef.current = 0;
    setPause(null);
    setReasonText("");
  };

  // ---------- answer helpers ----------
  const q = questions[current];
  const setAns = (qid: number, patch: Partial<Ans>) => {
    setAnswers((prev) => ({ ...prev, [String(qid)]: { ...prev[String(qid)], ...patch } }));
  };
  const goTo = (idx: number) => {
    if (idx < 0 || idx >= questions.length) return;
    setCurrent(idx);
    const qid = questions[idx].id;
    setAnswers((prev) => ({
      ...prev,
      [String(qid)]: { ...(prev[String(qid)] ?? { selected: null, marked: false }), visited: true },
    }));
  };
  const persist = () => {
    if (!attemptIdRef.current) return;
    fetch("/api/exam/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId: attemptIdRef.current, answers: answersRef.current }),
    }).catch(() => {});
  };
  const saveNext = () => {
    persist();
    goTo(Math.min(current + 1, questions.length - 1));
  };
  const markNext = () => {
    if (q) setAns(q.id, { marked: true });
    setTimeout(persist, 50);
    goTo(Math.min(current + 1, questions.length - 1));
  };
  const clearResp = () => {
    if (q) setAns(q.id, { selected: null });
  };

  const paletteClass = (qq: Question, idx: number) => {
    const a = answers[String(qq.id)];
    const base =
      "w-9 h-9 text-xs font-bold flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ";
    const ring = idx === current ? " ring-2 ring-blue-600 ring-offset-1" : "";
    if (!a || !a.visited) return base + "bg-slate-200 text-slate-600 rounded" + ring;
    if (a.marked && a.selected !== null) return base + "bg-purple-600 text-white rounded-full border-2 border-green-400" + ring;
    if (a.marked) return base + "bg-purple-600 text-white rounded-full" + ring;
    if (a.selected !== null) return base + "bg-green-600 text-white rounded" + ring;
    return base + "bg-red-500 text-white rounded" + ring;
  };

  const fmt = (s: number) =>
    `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const counts = questions.reduce(
    (acc, qq) => {
      const a = answers[String(qq.id)];
      if (!a || !a.visited) acc.notVisited++;
      else if (a.marked) acc.marked++;
      else if (a.selected !== null) acc.answered++;
      else acc.notAnswered++;
      return acc;
    },
    { answered: 0, notAnswered: 0, marked: 0, notVisited: 0 }
  );

  // ================= RENDER =================
  if (fatal) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
        <div className="bg-white rounded-xl p-8 max-w-md text-center">
          <div className="text-5xl mb-4">🚫</div>
          <h2 className="font-bold text-lg mb-2">Cannot Proceed</h2>
          <p className="text-sm text-slate-600 mb-6">{fatal}</p>
          <button
            onClick={() => router.replace("/student")}
            className="bg-slate-800 text-white px-6 py-2.5 rounded-lg text-sm font-semibold"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // ---------- SYSTEM CHECK ----------
  if (phase === "check") {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-lg w-full p-8">
          <h1 className="text-xl font-bold text-slate-800 mb-1">Pre-Exam System Check</h1>
          <p className="text-sm text-slate-500 mb-6">
            Complete the checks below. Your exam clock starts only after you click Begin.
          </p>

          <div className="space-y-4">
            <div className="border rounded-xl p-4 flex items-center gap-4">
              <div className="w-32 h-24 bg-slate-900 rounded-lg overflow-hidden shrink-0">
                <video ref={attachVideo} muted playsInline className="w-full h-full object-cover -scale-x-100" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm">1. Webcam Access</p>
                {cameraOk ? (
                  <p className="text-xs text-green-600 mt-1">✅ Camera connected — keep your face centred</p>
                ) : (
                  <button
                    onClick={enableCamera}
                    className="mt-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-lg"
                  >
                    Enable Camera
                  </button>
                )}
              </div>
            </div>

            <div className="border rounded-xl p-4">
              <p className="font-semibold text-sm">2. Face Monitoring Engine</p>
              <p className="text-xs mt-1 text-slate-500">
                {!cameraOk && "Waiting for camera…"}
                {cameraOk && detectorMode === "loading" && "⏳ Loading AI face detector…"}
                {cameraOk && detectorMode === "mediapipe" && (
                  <span className="text-green-600">✅ AI face detection active (MediaPipe BlazeFace)</span>
                )}
                {cameraOk && detectorMode === "native" && (
                  <span className="text-green-600">✅ Browser face detection active</span>
                )}
                {cameraOk && detectorMode === "basic" && (
                  <span className="text-amber-600">
                    ⚠️ AI model unavailable — falling back to camera-presence monitoring
                  </span>
                )}
              </p>
            </div>

            <div className="border rounded-xl p-4">
              <p className="font-semibold text-sm">3. Secure Exam Environment</p>
              <p className="text-xs text-slate-500 mt-1">
                Clicking Begin locks the browser into fullscreen. Exiting fullscreen, switching tabs,
                copying or right-clicking will be recorded as violations with webcam evidence.
              </p>
            </div>
          </div>

          <button
            disabled={!cameraOk || detectorMode === "loading" || starting}
            onClick={beginExam}
            className="mt-6 w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white font-bold py-3.5 rounded-xl"
          >
            {starting ? "Entering Secure Mode…" : "🔒 Begin Exam in Secure Fullscreen"}
          </button>
          <button
            onClick={() => router.replace("/student")}
            className="mt-3 w-full text-sm text-slate-500 hover:text-slate-700"
          >
            Cancel and return to dashboard
          </button>
        </div>
      </div>
    );
  }

  // ---------- LIVE EXAM ----------
  return (
    <div className="min-h-screen bg-slate-200 exam-lock flex flex-col">
      {/* Header */}
      <header className="bg-[#0b3d6b] text-white px-4 py-2.5 flex items-center justify-between gap-4 shadow">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold shrink-0">PX</div>
          <h1 className="font-semibold text-sm truncate">{examMeta?.title}</h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:flex items-center gap-1.5 text-xs bg-red-600/90 px-2.5 py-1 rounded-full">
            <span className="w-2 h-2 bg-white rounded-full rec-dot" /> MONITORING
          </span>
          <span className={`text-xs px-2.5 py-1 rounded-full ${violationCount > 0 ? "bg-amber-500 text-black font-bold" : "bg-white/10"}`}>
            ⚠ {violationCount}/{examMeta?.maxViolations ?? 6}
          </span>
          <span className={`font-mono font-bold text-sm px-3 py-1.5 rounded-lg ${timeLeft < 300 ? "bg-red-600" : "bg-black/30"}`}>
            ⏱ {fmt(timeLeft)}
          </span>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row gap-3 p-3 max-w-[1400px] w-full mx-auto">
        {/* Question area */}
        <div className="flex-1 bg-white rounded-xl shadow-sm flex flex-col min-h-[60vh]">
          {q ? (
            <>
              <div className="px-6 py-3 border-b flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold bg-blue-100 text-blue-700 px-2.5 py-1 rounded">{q.subject}</span>
                  <span className="font-bold text-slate-700">Question {current + 1} of {questions.length}</span>
                </div>
                <span className="text-xs text-slate-500">
                  Marks: <b className="text-green-600">+{q.marks}</b> / <b className="text-red-500">−{q.negativeMarks}</b>
                </span>
              </div>
              <div className="p-6 flex-1 overflow-y-auto">
                <p className="text-slate-800 leading-relaxed mb-6 whitespace-pre-wrap">{q.text}</p>
                <div className="space-y-3">
                  {q.options.map((opt, i) => {
                    const selected = answers[String(q.id)]?.selected === i;
                    return (
                      <label
                        key={i}
                        className={`flex items-center gap-3 border-2 rounded-xl px-4 py-3 cursor-pointer transition-colors ${
                          selected ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={selected}
                          onChange={() => setAns(q.id, { selected: i })}
                        />
                        <span className="font-semibold text-slate-500 text-sm">({String.fromCharCode(65 + i)})</span>
                        <span className="text-slate-800 text-sm">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="px-6 py-4 border-t flex flex-wrap gap-2 justify-between">
                <div className="flex gap-2 flex-wrap">
                  <button onClick={markNext} className="text-xs font-semibold px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white">
                    Mark for Review &amp; Next
                  </button>
                  <button onClick={clearResp} className="text-xs font-semibold px-4 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50">
                    Clear Response
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => goTo(current - 1)}
                    disabled={current === 0}
                    className="text-xs font-semibold px-4 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-40"
                  >
                    ← Previous
                  </button>
                  <button onClick={saveNext} className="text-xs font-bold px-6 py-2.5 rounded-lg bg-green-600 hover:bg-green-700 text-white">
                    Save &amp; Next →
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400">No questions in this exam.</div>
          )}
        </div>

        {/* Sidebar */}
        <div className="w-full lg:w-80 shrink-0 space-y-3">
          {/* webcam */}
          <div className="bg-white rounded-xl shadow-sm p-3">
            <div className="relative rounded-lg overflow-hidden bg-slate-900 aspect-[4/3]">
              <video ref={attachVideo} muted playsInline className="w-full h-full object-cover -scale-x-100" />
              <div className={`absolute bottom-2 left-2 text-[10px] font-bold px-2 py-1 rounded-full ${faceVisible ? "bg-green-500/90 text-white" : "bg-red-600 text-white"}`}>
                {faceVisible ? "● FACE VISIBLE" : "● FACE NOT DETECTED"}
              </div>
              <div className="absolute top-2 right-2 w-2.5 h-2.5 bg-red-500 rounded-full rec-dot" />
            </div>
            <p className="text-[10px] text-slate-400 mt-2 text-center">
              Live proctoring feed — snapshots are captured on violations
            </p>
          </div>

          {/* legend + palette */}
          <div className="bg-white rounded-xl shadow-sm p-4">
            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 mb-3">
              <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-green-600 rounded" /> Answered ({counts.answered})</span>
              <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-red-500 rounded" /> Not Answered ({counts.notAnswered})</span>
              <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-purple-600 rounded-full" /> Marked ({counts.marked})</span>
              <span className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 bg-slate-200 rounded" /> Not Visited ({counts.notVisited})</span>
            </div>
            <div className="max-h-56 overflow-y-auto pr-1">
              {Array.from(new Set(questions.map((qq) => qq.subject))).map((sub) => (
                <div key={sub} className="mb-2">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1.5">{sub}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {questions.map((qq, idx) =>
                      qq.subject === sub ? (
                        <button key={qq.id} onClick={() => goTo(idx)} className={paletteClass(qq, idx)}>
                          {idx + 1}
                        </button>
                      ) : null
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => setConfirmSubmit(true)}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-xl shadow"
          >
            SUBMIT EXAM
          </button>
        </div>
      </div>

      {/* toast */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-sm px-5 py-3 rounded-xl shadow-2xl z-40 max-w-md text-center">
          {toast}
        </div>
      )}

      {/* PAUSE / VIOLATION MODAL */}
      {pause && (
        <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-full bg-red-100 flex items-center justify-center text-xl shrink-0">🚨</div>
              <h2 className="font-bold text-slate-800">{pause.title}</h2>
            </div>
            <p className="text-sm text-slate-600 mb-4">{pause.message}</p>

            {pause.requiresFace && (
              <div className={`mb-4 text-xs font-bold px-3 py-2 rounded-lg ${faceVisible ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                {faceVisible ? "✅ Face detected — you may resume after entering a reason" : "❌ Face still not visible — sit facing the camera"}
              </div>
            )}

            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Explain the reason for this incident (minimum 10 characters) *
            </label>
            <textarea
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              rows={3}
              placeholder="e.g. I dropped my pen and bent down to pick it up…"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Your reason and a webcam snapshot have been sent to the exam administrator for review.
            </p>
            <button
              onClick={resumeExam}
              disabled={reasonText.trim().length < 10 || (pause.requiresFace && !faceVisible)}
              className="mt-4 w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold py-3 rounded-xl"
            >
              {pause.needsFullscreen ? "Submit Reason & Return to Fullscreen" : "Submit Reason & Resume Exam"}
            </button>
            <p className="text-center text-[11px] text-red-500 font-semibold mt-3">
              Warning: {examMeta ? examMeta.maxViolations - violationCount : "…"} violation(s) remaining before auto-termination
            </p>
          </div>
        </div>
      )}

      {/* SUBMIT CONFIRM */}
      {confirmSubmit && !pause && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 text-center">
            <div className="text-4xl mb-3">📋</div>
            <h2 className="font-bold text-slate-800 mb-2">Submit Examination?</h2>
            <p className="text-sm text-slate-500 mb-4">
              Answered: <b className="text-green-600">{counts.answered}</b> · Not answered:{" "}
              <b className="text-red-500">{counts.notAnswered + counts.notVisited}</b> · Marked:{" "}
              <b className="text-purple-600">{counts.marked}</b>
            </p>
            <p className="text-xs text-slate-400 mb-5">You cannot change answers after submission.</p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmSubmit(false)}
                className="flex-1 border border-slate-300 rounded-xl py-2.5 text-sm font-semibold hover:bg-slate-50"
              >
                Continue Exam
              </button>
              <button
                onClick={() => doSubmit(false)}
                className="flex-1 bg-orange-500 hover:bg-orange-600 text-white rounded-xl py-2.5 text-sm font-bold"
              >
                Final Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

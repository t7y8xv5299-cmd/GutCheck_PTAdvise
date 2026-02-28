import { useState, useRef, useEffect, useCallback } from "react";

// ── Camera permission error card ────────────────────────────────────
function CameraPermissionHelp({ onRetry }) {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isAndroid = /Android/.test(navigator.userAgent);

  const steps = isIOS ? [
    { icon: "⚙️", text: 'Open the iPhone Settings app' },
    { icon: "📜", text: 'Scroll down and tap Safari (or your browser)' },
    { icon: "📷", text: 'Tap Camera → Allow' },
    { icon: "🔄", text: 'Return here and tap Try Again' },
  ] : isAndroid ? [
    { icon: "🔒", text: 'Tap the lock icon in your browser address bar' },
    { icon: "📷", text: 'Tap Camera → Allow' },
    { icon: "🔄", text: 'Refresh the page and tap Open Camera again' },
  ] : [
    { icon: "🔒", text: 'Click the camera/lock icon in your browser address bar' },
    { icon: "📷", text: 'Set Camera to Allow' },
    { icon: "🔄", text: 'Refresh and tap Open Camera again' },
  ];

  return (
    <div style={{ padding: "28px 24px", textAlign: "center" }}>
      <div style={{ fontSize: 48, marginBottom: 12 }}>📷🚫</div>
      <div style={{ fontSize: 17, fontWeight: 800, color: "#0a3d52", marginBottom: 6 }}>
        Camera Permission Required
      </div>
      <div style={{ fontSize: 13, color: "#5a8fa5", marginBottom: 24, lineHeight: 1.6 }}>
        Your browser needs permission to use the camera. Follow these steps:
      </div>

      <div style={{ textAlign: "left", marginBottom: 24 }}>
        {steps.map((s, i) => (
          <div key={i} style={{
            display: "flex", alignItems: "flex-start", gap: 12,
            padding: "10px 14px", marginBottom: 8,
            background: "#f0f9fc", borderRadius: 10,
            border: "1px solid #c5e8f0"
          }}>
            <div style={{ fontSize: 20, flexShrink: 0 }}>{s.icon}</div>
            <div style={{ fontSize: 13, color: "#1a3a47", lineHeight: 1.5, paddingTop: 2 }}>
              <strong style={{ color: "#0a3d52" }}>Step {i + 1}:</strong> {s.text}
            </div>
          </div>
        ))}
      </div>

      {/* iOS deep-link shortcut */}
      {isIOS && (
        <a href="app-settings:" style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          background: "#f0f9fc", border: "1px solid #c5e8f0",
          borderRadius: 20, padding: "8px 18px",
          fontSize: 13, color: "#0d7fa5", fontWeight: 600,
          textDecoration: "none", marginBottom: 16
        }}>
          ⚙️ Open iPhone Settings
        </a>
      )}

      <div style={{ marginTop: isIOS ? 0 : 0 }}>
        <button onClick={onRetry} style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          background: "linear-gradient(135deg, #0d7fa5, #0a5f7d)",
          color: "white", border: "none",
          padding: "12px 28px", borderRadius: 50, fontSize: 14, fontWeight: 700,
          cursor: "pointer", boxShadow: "0 4px 14px rgba(13,127,165,0.4)"
        }}>
          🔄 Try Again
        </button>
      </div>
    </div>
  );
}

// ── Main app ────────────────────────────────────────────────────────
export default function PTPainMapper() {
  const [step, setStep] = useState("upload");
  const [image, setImage] = useState(null);
  const [imageSize, setImageSize] = useState({ w: 0, h: 0 });
  const [markers, setMarkers] = useState([]);

  // Camera
  const [cameraActive, setCameraActive] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [cameraError, setCameraError] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const countdownRef = useRef(null);

  // Intake
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeComplete, setIntakeComplete] = useState(false);
  const [intakeSummary, setIntakeSummary] = useState("");

  // Voice
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const recognitionRef = useRef(null);

  // Result
  const [result, setResult] = useState(null);
  const [resultLoading, setResultLoading] = useState(false);
  const [error, setError] = useState(null);

  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const chatEndRef = useRef(null);
  const captureCanvasRef = useRef(document.createElement("canvas"));

  // ── Voice ──────────────────────────────────────────────────────────
  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    setVoiceSupported(true);
    const r = new SR();
    r.continuous = true; r.interimResults = true; r.lang = "en-US";
    r.onresult = (e) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t; else interim += t;
      }
      setLiveTranscript(interim);
      if (final) setInputText(prev => (prev + " " + final).trim());
    };
    r.onend = () => { setIsListening(false); setLiveTranscript(""); };
    r.onerror = (e) => { if (e.error !== "no-speech") setError("Mic error: " + e.error); setIsListening(false); };
    recognitionRef.current = r;
    return () => r.abort();
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) return;
    if (isListening) { recognitionRef.current.stop(); setIsListening(false); }
    else { setLiveTranscript(""); recognitionRef.current.start(); setIsListening(true); }
  };

  // ── Camera ─────────────────────────────────────────────────────────
  const startCamera = async () => {
    setCameraError(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play(); }
      setCameraActive(true);
    } catch {
      setCameraError(true);
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setCameraActive(false);
    clearInterval(countdownRef.current);
    setCountdown(null);
  };

  const startCountdown = () => {
    setCountdown(5);
    let count = 5;
    countdownRef.current = setInterval(() => {
      count--;
      if (count > 0) { setCountdown(count); }
      else { clearInterval(countdownRef.current); setCountdown("📸"); setTimeout(capturePhoto, 300); }
    }, 1000);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = captureCanvasRef.current;
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.save(); ctx.scale(-1, 1);
    ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
    ctx.restore();
    const src = canvas.toDataURL("image/jpeg", 0.92);
    stopCamera(); setCountdown(null);
    const maxW = Math.min(canvas.width, 560);
    setImageSize({ w: maxW, h: canvas.height * (maxW / canvas.width) });
    setImage(src); setStep("mark");
  };

  useEffect(() => () => { stopCamera(); clearInterval(countdownRef.current); }, []);

  // ── Markers ────────────────────────────────────────────────────────
  const drawMarkers = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    markers.forEach((m, i) => {
      ctx.beginPath(); ctx.arc(m.x, m.y, 22, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(239,68,68,0.3)"; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(m.x, m.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(239,68,68,0.9)"; ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(i + 1, m.x, m.y);
    });
  }, [markers]);

  useEffect(() => { drawMarkers(); }, [drawMarkers]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, intakeLoading]);

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    setMarkers(prev => [...prev, {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height)
    }]);
  };

  const locationContext = () =>
    markers.map((m, i) =>
      `Pain point ${i+1}: ~${Math.round((m.x / imageSize.w) * 100)}% from left, ~${Math.round((m.y / imageSize.h) * 100)}% from top`
    ).join("\n");

  // ── Intake / AI ────────────────────────────────────────────────────
  const startIntake = async () => {
    setStep("intake"); setIntakeLoading(true); setMessages([]);
    const sys = `You are a skilled PT conducting a brief intake. Patient marked ${markers.length} pain location(s).
Locations: ${locationContext()}
1. Start with one open-ended question. 2. Follow up with 2-3 targeted clinical questions. 3. When done, write INTAKE_COMPLETE on its own line then a clinical summary. Be warm and brief.`;
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 400, system: sys, messages: [{ role: "user", content: "Begin intake." }] })
      });
      const data = await res.json();
      setMessages([{ role: "ai", text: data.content?.map(b => b.text || "").join("") || "" }]);
    } catch { setError("Could not connect."); } finally { setIntakeLoading(false); }
  };

  const sendReply = async () => {
    const msg = inputText.trim();
    if (!msg || intakeLoading) return;
    if (isListening) { recognitionRef.current?.stop(); setIsListening(false); }
    setInputText(""); setLiveTranscript("");
    const newMessages = [...messages, { role: "user", text: msg }];
    setMessages(newMessages); setIntakeLoading(true);
    const sys = `You are a skilled PT. Continue intake for patient with ${markers.length} pain point(s). Locations: ${locationContext()}. Ask 1-2 follow-ups or write INTAKE_COMPLETE followed by clinical summary.`;
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 500, system: sys, messages: newMessages.map(m => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text })) })
      });
      const data = await res.json();
      const text = data.content?.map(b => b.text || "").join("") || "";
      if (text.includes("INTAKE_COMPLETE")) {
        const summary = text.split("INTAKE_COMPLETE").pop().trim();
        setIntakeSummary(summary);
        setMessages(prev => [...prev, { role: "ai", text: "✅ Thank you — generating your PT recommendations now...", isComplete: true }]);
        setIntakeComplete(true);
        generateRecs(summary, newMessages);
      } else { setMessages(prev => [...prev, { role: "ai", text }]); }
    } catch { setError("Something went wrong."); } finally { setIntakeLoading(false); }
  };

  const generateRecs = async (summary, convo) => {
    setResultLoading(true);
    const tx = convo.map(m => `${m.role === "ai" ? "PT" : "Patient"}: ${m.text}`).join("\n");
    const prompt = `Expert PT. Give specific recommendations. Remind patient to consult a licensed PT first.
Locations: ${locationContext()}
Summary: ${summary}
Transcript: ${tx}

## Likely Area Affected
## Recommended Exercises & Stretches
3-5 with step-by-step instructions.
## What to Avoid
## When to See a Professional Immediately`;
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 1400, messages: [{ role: "user", content: prompt }] })
      });
      const data = await res.json();
      setResult(data.content?.map(b => b.text || "").join("") || "");
      setStep("results");
    } catch { setError("Could not generate recommendations."); } finally { setResultLoading(false); }
  };

  const reset = () => {
    stopCamera();
    if (isListening) recognitionRef.current?.stop();
    setStep("upload"); setImage(null); setMarkers([]); setMessages([]);
    setInputText(""); setLiveTranscript(""); setIntakeLoading(false);
    setIntakeComplete(false); setIntakeSummary(""); setResult(null);
    setResultLoading(false); setError(null); setIsListening(false); setCameraError(false);
  };

  const formatResult = (text) =>
    text.split("\n").map((line, i) => {
      if (!line.trim()) return <div key={i} style={{ height: 6 }} />;
      if (line.startsWith("## ")) return <div key={i} style={{ fontWeight: 700, color: "#0a3d52", fontSize: 15, marginTop: 18, marginBottom: 6, paddingBottom: 4, borderBottom: "2px solid #e0f0f7" }}>{line.replace("## ", "")}</div>;
      if (line.match(/^\d+\.\s/)) return <p key={i} style={{ color: "#1a3a47", fontSize: 14, lineHeight: 1.7, marginLeft: 8, fontWeight: 600 }}>{line.replace(/\*\*(.*?)\*\*/g, "$1")}</p>;
      if (line.startsWith("- ")) return <p key={i} style={{ color: "#2d4a54", fontSize: 14, lineHeight: 1.7, paddingLeft: 16, position: "relative" }}><span style={{ position: "absolute", left: 0, color: "#0d7fa5", fontWeight: 700 }}>•</span>{line.slice(2).replace(/\*\*(.*?)\*\*/g, "$1")}</p>;
      return <p key={i} style={{ color: "#2d4a54", fontSize: 14, lineHeight: 1.7 }}>{line.replace(/\*\*(.*?)\*\*/g, "$1").replace(/\*(.*?)\*/g, "$1")}</p>;
    });

  const card = { background: "white", borderRadius: 20, boxShadow: "0 8px 32px rgba(13,63,80,0.12)" };
  const stepNames = ["Photo", "Mark Pain", "Intake", "Results"];
  const stepKeys = ["upload", "mark", "intake", "results"];

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #e8f4f8 0%, #d1edf5 50%, #c5e8f0 100%)", fontFamily: "'DM Sans','Segoe UI',sans-serif", padding: "20px 16px" }}>
      <style>{`
        @keyframes pulse-dot{0%,60%,100%{opacity:.3;transform:scale(.9)}30%{opacity:1;transform:scale(1.15)}}
        @keyframes mic-ring{0%{transform:scale(1);opacity:.8}100%{transform:scale(2.2);opacity:0}}
        @keyframes wave{0%,100%{height:6px}50%{height:22px}}
        @keyframes countdown-pop{0%{transform:scale(1.6);opacity:0}100%{transform:scale(1);opacity:1}}
        @keyframes flash{0%{opacity:0}20%{opacity:1}100%{opacity:0}}
      `}</style>

      {/* Header */}
      <div style={{ maxWidth: 600, margin: "0 auto 20px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg, #0d7fa5, #0a5f7d)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 12px rgba(13,127,165,0.35)", fontSize: 22 }}>🩺</div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "#0a3d52", letterSpacing: "-0.5px" }}>PainPoint PT</div>
            <div style={{ fontSize: 12, color: "#4a8fa8", fontWeight: 500 }}>AI-Guided Physical Therapy</div>
          </div>
        </div>
        <div style={{ background: "rgba(255,193,7,0.15)", border: "1px solid rgba(255,193,7,0.4)", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#7a5c00" }}>
          ⚠️ Wellness guidance only — not a medical diagnosis. Consult a licensed PT or physician.
        </div>
      </div>

      <div style={{ maxWidth: 600, margin: "0 auto" }}>

        {/* Progress */}
        <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
          {stepNames.map((s, i) => {
            const idx = stepKeys.indexOf(step);
            return (
              <div key={s} style={{ flex: 1, textAlign: "center" }}>
                <div style={{ height: 4, borderRadius: 2, marginBottom: 4, background: i <= idx ? "#0d7fa5" : "rgba(13,127,165,0.2)", transition: "background 0.3s" }} />
                <div style={{ fontSize: 10, color: i === idx ? "#0d7fa5" : "#7ab0c0", fontWeight: i === idx ? 700 : 400 }}>{s}</div>
              </div>
            );
          })}
        </div>

        {/* ── PHOTO STEP ── */}
        {step === "upload" && (
          <div style={{ ...card, overflow: "hidden" }}>
            {cameraError ? (
              <CameraPermissionHelp onRetry={startCamera} />
            ) : cameraActive ? (
              <div style={{ position: "relative", background: "#000", lineHeight: 0 }}>
                <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", display: "block", transform: "scaleX(-1)" }} />
                {/* Guide oval */}
                <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
                  <div style={{ width: "55%", paddingBottom: "72%", border: "3px solid rgba(255,255,255,0.6)", borderRadius: "50%", boxShadow: "0 0 0 9999px rgba(0,0,0,0.35)" }} />
                </div>
                {/* Countdown */}
                {countdown !== null && (
                  <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
                    <div style={{ fontSize: countdown === "📸" ? 70 : 100, fontWeight: 900, color: countdown === "📸" ? "white" : (parseInt(countdown) <= 2 ? "#ff6b6b" : "white"), textShadow: "0 4px 20px rgba(0,0,0,0.6)", animation: "countdown-pop 0.4s ease-out", lineHeight: 1 }}>
                      {countdown}
                    </div>
                  </div>
                )}
                {countdown === "📸" && <div style={{ position: "absolute", inset: 0, background: "white", animation: "flash 0.4s ease-out forwards" }} />}
                {/* Controls */}
                <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: "16px 20px", background: "linear-gradient(to top, rgba(0,0,0,0.7), transparent)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <button onClick={stopCamera} style={{ background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.4)", color: "white", padding: "8px 16px", borderRadius: 20, fontSize: 13, cursor: "pointer" }}>Cancel</button>
                  {countdown === null ? (
                    <button onClick={startCountdown} style={{ width: 66, height: 66, borderRadius: "50%", background: "white", border: "4px solid rgba(255,255,255,0.5)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 20px rgba(0,0,0,0.4)" }}>
                      <div style={{ width: 50, height: 50, borderRadius: "50%", background: "white", border: "3px solid #ccc" }} />
                    </button>
                  ) : (
                    <div style={{ width: 66, height: 66, borderRadius: "50%", background: "rgba(255,255,255,0.2)", border: "4px solid rgba(255,255,255,0.5)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: 800, fontSize: 22 }}>
                      {typeof countdown === "number" ? countdown : "📸"}
                    </div>
                  )}
                  <div style={{ width: 60 }} />
                </div>
              </div>
            ) : (
              <div style={{ padding: 40, textAlign: "center" }}>
                <div style={{ fontSize: 64, marginBottom: 16 }}>🤳</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#0a3d52", marginBottom: 8 }}>Take a Photo</div>
                <div style={{ fontSize: 14, color: "#5a8fa5", marginBottom: 8, lineHeight: 1.6 }}>
                  Point your camera at the body area where you're experiencing pain.
                </div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#f0f9fc", border: "1px solid #c5e8f0", borderRadius: 20, padding: "6px 14px", fontSize: 12, color: "#4a8fa8", marginBottom: 28 }}>
                  ⏱ 5-second timer so you can get in position
                </div>
                <div>
                  <button onClick={startCamera} style={{ display: "inline-flex", alignItems: "center", gap: 10, background: "linear-gradient(135deg, #0d7fa5, #0a5f7d)", color: "white", padding: "14px 32px", borderRadius: 50, fontSize: 15, fontWeight: 700, border: "none", cursor: "pointer", boxShadow: "0 6px 20px rgba(13,127,165,0.45)" }}>
                    <span style={{ fontSize: 20 }}>📷</span> Open Camera
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── MARK STEP ── */}
        {step === "mark" && (
          <div style={{ ...card, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #e8f4f8" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#0a3d52" }}>Tap to Mark Pain Spots</div>
              <div style={{ fontSize: 13, color: "#5a8fa5", marginTop: 2 }}>Tap directly where you feel pain.</div>
            </div>
            <div style={{ position: "relative", cursor: "crosshair" }}>
              <img ref={imgRef} src={image} alt="body" style={{ width: "100%", display: "block" }} />
              <canvas ref={canvasRef} width={imageSize.w} height={imageSize.h} onClick={handleCanvasClick} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }} />
            </div>
            <div style={{ padding: 16, display: "flex", gap: 10, alignItems: "center" }}>
              <button onClick={() => { setStep("upload"); setImage(null); setMarkers([]); }} style={{ background: "white", border: "2px solid #e0f0f7", color: "#5a8fa5", padding: "8px 14px", borderRadius: 8, fontSize: 13, cursor: "pointer" }}>📷 Retake</button>
              <div style={{ fontSize: 13, color: "#4a8fa8", flex: 1, textAlign: "center" }}>
                {markers.length === 0 ? "No points marked" : `${markers.length} point${markers.length > 1 ? "s" : ""} marked`}
              </div>
              {markers.length > 0 && <button onClick={() => setMarkers(p => p.slice(0, -1))} style={{ background: "#fff3f3", border: "1px solid #fca5a5", color: "#dc2626", padding: "6px 14px", borderRadius: 8, fontSize: 13, cursor: "pointer" }}>Remove Last</button>}
              <button onClick={() => markers.length > 0 && startIntake()} disabled={markers.length === 0} style={{ background: markers.length > 0 ? "#0d7fa5" : "#cce7f0", color: "white", border: "none", padding: "10px 20px", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: markers.length > 0 ? "pointer" : "not-allowed" }}>Start Intake →</button>
            </div>
          </div>
        )}

        {/* ── INTAKE STEP ── */}
        {step === "intake" && (
          <div style={{ ...card, overflow: "hidden" }}>
            <div style={{ background: "linear-gradient(135deg, #0d7fa5, #0a5f7d)", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 38, height: 38, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>👩‍⚕️</div>
              <div>
                <div style={{ color: "white", fontWeight: 700, fontSize: 15 }}>PT Intake Assistant</div>
                <div style={{ color: "rgba(255,255,255,0.7)", fontSize: 11 }}>{intakeComplete ? "Intake complete" : voiceSupported ? "Speak or type your answers" : "Type your answers"}</div>
              </div>
              {isListening && (
                <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5 }}>
                  {[0,1,2,3,4].map(n => <div key={n} style={{ width: 3, background: "white", borderRadius: 3, animation: `wave 0.8s ease-in-out infinite`, animationDelay: `${n*0.1}s` }} />)}
                  <span style={{ color: "rgba(255,255,255,0.9)", fontSize: 11, marginLeft: 4 }}>Listening...</span>
                </div>
              )}
            </div>

            <div style={{ height: 320, overflowY: "auto", padding: "16px 16px 8px", display: "flex", flexDirection: "column", gap: 10, background: "#f8fbfc" }}>
              {messages.map((msg, i) => (
                <div key={i} style={{ display: "flex", justifyContent: msg.role === "ai" ? "flex-start" : "flex-end" }}>
                  {msg.role === "ai" && <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#0d7fa5", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, marginRight: 8, marginTop: 2 }}>👩‍⚕️</div>}
                  <div style={{ maxWidth: "78%", background: msg.role === "ai" ? (msg.isComplete ? "linear-gradient(135deg, #0d7fa5, #0a5f7d)" : "white") : "#0d7fa5", color: msg.role === "ai" ? (msg.isComplete ? "white" : "#1a3a47") : "white", borderRadius: msg.role === "ai" ? "4px 16px 16px 16px" : "16px 4px 16px 16px", padding: "10px 14px", fontSize: 13, lineHeight: 1.65, boxShadow: "0 2px 8px rgba(0,0,0,0.08)", whiteSpace: "pre-wrap" }}>
                    {msg.text}
                  </div>
                </div>
              ))}
              {intakeLoading && !resultLoading && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#0d7fa5", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>👩‍⚕️</div>
                  <div style={{ background: "white", borderRadius: "4px 16px 16px 16px", padding: "10px 16px", boxShadow: "0 2px 8px rgba(0,0,0,0.08)", display: "flex", gap: 5 }}>
                    {[0,1,2].map(n => <div key={n} style={{ width: 7, height: 7, borderRadius: "50%", background: "#0d7fa5", animation: "pulse-dot 1.2s ease-in-out infinite", animationDelay: `${n*0.2}s` }} />)}
                  </div>
                </div>
              )}
              {resultLoading && <div style={{ textAlign: "center", padding: "20px 0", color: "#4a8fa8", fontSize: 13 }}><div style={{ fontSize: 30, marginBottom: 8 }}>⚙️</div>Generating your PT recommendations...</div>}
              <div ref={chatEndRef} />
            </div>

            {!intakeComplete && (
              <div style={{ background: "white", borderTop: "1px solid #e0f0f7" }}>
                {liveTranscript && <div style={{ padding: "8px 16px 0", fontSize: 12, color: "#7ab0c0", fontStyle: "italic" }}>"{liveTranscript}"</div>}
                <div style={{ padding: "12px 16px", display: "flex", gap: 8, alignItems: "flex-end" }}>
                  <textarea value={inputText} onChange={e => setInputText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendReply(); } }}
                    placeholder={isListening ? "Listening — speak now..." : voiceSupported ? "Tap 🎤 to speak, or type here..." : "Type your response..."}
                    rows={2} disabled={intakeLoading}
                    style={{ flex: 1, borderRadius: 12, padding: "10px 14px", fontSize: 13, color: "#1a3a47", outline: "none", resize: "none", fontFamily: "inherit", border: isListening ? "2px solid #ef4444" : "2px solid #e0f0f7", background: isListening ? "#fff8f8" : intakeLoading ? "#f5f5f5" : "white", transition: "border-color 0.2s" }} />
                  {voiceSupported && (
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      {isListening && <div style={{ position: "absolute", inset: -4, borderRadius: "50%", border: "2px solid rgba(239,68,68,0.5)", animation: "mic-ring 1s ease-out infinite" }} />}
                      <button onClick={toggleListening} disabled={intakeLoading} style={{ width: 46, height: 46, borderRadius: "50%", border: "none", background: isListening ? "linear-gradient(135deg,#ef4444,#dc2626)" : "linear-gradient(135deg,#0d7fa5,#0a5f7d)", color: "white", fontSize: 20, cursor: intakeLoading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: isListening ? "0 4px 14px rgba(239,68,68,0.5)" : "0 4px 14px rgba(13,127,165,0.4)", opacity: intakeLoading ? 0.5 : 1 }}>
                        {isListening ? "⏹" : "🎤"}
                      </button>
                    </div>
                  )}
                  <button onClick={sendReply} disabled={!inputText.trim() || intakeLoading} style={{ width: 46, height: 46, borderRadius: "50%", border: "none", background: inputText.trim() && !intakeLoading ? "#0d7fa5" : "#cce7f0", color: "white", fontSize: 18, cursor: inputText.trim() && !intakeLoading ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: inputText.trim() ? "0 4px 14px rgba(13,127,165,0.4)" : "none" }}>↑</button>
                </div>
                {isListening && <div style={{ paddingBottom: 10, textAlign: "center", fontSize: 11, color: "#ef4444", fontWeight: 600 }}>Recording • Tap ⏹ when done, then ↑ to send</div>}
                {voiceSupported && !isListening && !inputText && <div style={{ paddingBottom: 10, textAlign: "center", fontSize: 11, color: "#9bc8d8" }}>Tap 🎤 to answer by voice</div>}
              </div>
            )}
          </div>
        )}

        {/* ── RESULTS STEP ── */}
        {step === "results" && result && (
          <div style={{ ...card, overflow: "hidden" }}>
            <div style={{ background: "linear-gradient(135deg, #0d7fa5, #0a5f7d)", padding: "20px 24px", color: "white" }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>Your PT Recommendations</div>
              <div style={{ fontSize: 12, opacity: 0.8, marginTop: 4 }}>Based on {markers.length} pain point{markers.length > 1 ? "s" : ""} and your voice intake</div>
            </div>
            <div style={{ position: "relative", maxHeight: 140, overflow: "hidden" }}>
              <img src={image} alt="marked" style={{ width: "100%", opacity: 0.4, display: "block" }} />
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, transparent 20%, white)" }} />
              {markers.map((m, i) => (
                <div key={i} style={{ position: "absolute", left: `${(m.x / imageSize.w) * 100}%`, top: `${(m.y / imageSize.h) * 100}%`, transform: "translate(-50%,-50%)", width: 18, height: 18, borderRadius: "50%", background: "rgba(239,68,68,0.9)", border: "2px solid white", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "white", fontWeight: 700 }}>{i + 1}</div>
              ))}
            </div>
            {intakeSummary && (
              <div style={{ padding: "4px 20px 0" }}>
                <div style={{ background: "#f0f9fc", border: "1px solid #c5e8f0", borderRadius: 8, padding: "10px 14px", fontSize: 12, color: "#2d4a54", fontStyle: "italic", lineHeight: 1.6 }}>
                  <strong style={{ fontStyle: "normal", color: "#0d7fa5" }}>Clinical summary: </strong>
                  {intakeSummary.length > 200 ? intakeSummary.slice(0, 200) + "…" : intakeSummary}
                </div>
              </div>
            )}
            <div style={{ padding: "16px 20px 8px" }}>{formatResult(result)}</div>
            <div style={{ padding: "8px 20px 24px", display: "flex", gap: 10 }}>
              <button onClick={reset} style={{ flex: 1, padding: 12, borderRadius: 10, border: "2px solid #e0f0f7", background: "white", color: "#5a8fa5", fontSize: 14, cursor: "pointer", fontWeight: 600 }}>Start Over</button>
              <button onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([result], { type: "text/plain" })); a.download = "pt-recommendations.txt"; a.click(); }} style={{ flex: 1, padding: 12, borderRadius: 10, border: "none", background: "#f0f9fc", color: "#0d7fa5", fontSize: 14, cursor: "pointer", fontWeight: 600 }}>📄 Save Results</button>
            </div>
          </div>
        )}

        {error && <div style={{ marginTop: 12, background: "#fff3f3", border: "1px solid #fca5a5", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#dc2626", textAlign: "center" }}>{error}</div>}

      </div>
    </div>
  );
}

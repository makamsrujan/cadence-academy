"use client";

import { useEffect, useRef, useState } from "react";
import { DemoKeyboard } from "@/components/demo-keyboard";
import { getDemo } from "@/lib/demo/piano";

type Citation = { requirementId?: string; label: string };
type Message = { role: "user" | "tutor"; content: string; citations?: Citation[]; status?: string };

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

export function TutorPanel({
  lessonId,
  lessonTitle,
  demoIds,
  voiceAllowed,
}: {
  lessonId: string;
  lessonTitle: string;
  demoIds: string[];
  voiceAllowed: boolean;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [stage, setStage] = useState<"idle" | "listening" | "transcribing" | "thinking">("idle");
  const [error, setError] = useState<string | null>(null);
  const [voiceMode, setVoiceMode] = useState<"server" | "browser" | "unavailable">("browser");
  const [speaking, setSpeaking] = useState(false);
  const [demoId, setDemoId] = useState<string | null>(null);
  const sessionRef = useRef<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setVoiceMode(typeof MediaRecorder === "undefined" ? "unavailable" : "server");
    return () => {
      recognitionRef.current?.stop();
      recorderRef.current?.stop();
      audioRef.current?.pause();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  function stopSpeaking() {
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setSpeaking(false);
  }

  async function speak(text: string) {
    stopSpeaking();
    try {
      const response = await fetch("/api/tutor/speak", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (response.ok) {
        const blob = await response.blob();
        const audio = new Audio(URL.createObjectURL(blob));
        audioRef.current = audio;
        audio.onended = () => setSpeaking(false);
        setSpeaking(true);
        await audio.play();
        return;
      }
    } catch {
      /* fall through to browser speech */
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text.replace(/[*_`#>]/g, ""));
      utterance.onend = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    }
  }

  async function send(question: string) {
    if (!question.trim() || pending) return;
    setError(null);
    setPending(true);
    setStage("thinking");
    setMessages((current) => [...current, { role: "user", content: question }]);
    setInput("");

    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lessonId, question, sessionId: sessionRef.current }),
      });
      const payload = (await response.json()) as {
        message?: string;
        error?: string;
        sessionId?: string;
        citations?: Citation[];
        status?: string;
        configured?: boolean;
        suggestedDemo?: string | null;
      };
      if (!response.ok) {
        setError(payload.error ?? "The tutor could not answer.");
        return;
      }
      if (payload.sessionId) sessionRef.current = payload.sessionId;
      setMessages((current) => [
        ...current,
        {
          role: "tutor",
          content: payload.message ?? "",
          citations: payload.citations ?? [],
          status: payload.status,
        },
      ]);
      if (payload.suggestedDemo && demoIds.includes(payload.suggestedDemo)) {
        setDemoId(payload.suggestedDemo);
      }
      if (payload.status === "ok" && payload.message) void speak(payload.message);
      if (payload.status === "unconfigured") {
        setError("The AI provider is not configured on this deployment, so no answer is being simulated.");
      }
    } catch {
      setError("Network problem - your question was not sent.");
    } finally {
      setPending(false);
      setStage("idle");
    }
  }

  async function startServerListening() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceMode("browser");
      return startBrowserListening();
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setStage("transcribing");
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        try {
          const form = new FormData();
          form.append("audio", blob, "question.webm");
          const response = await fetch("/api/tutor/voice", { method: "POST", body: form });
          const payload = (await response.json()) as { text?: string; error?: string };
          if (!response.ok || !payload.text) {
            setError(payload.error ?? "That recording could not be transcribed. Type your question instead.");
            setStage("idle");
            return;
          }
          await send(payload.text);
        } catch {
          setError("Voice upload failed. Type your question instead.");
          setStage("idle");
        }
      };
      recorder.start();
      setStage("listening");
      window.setTimeout(() => recorder.state === "recording" && recorder.stop(), 20_000);
    } catch {
      setVoiceMode("browser");
      startBrowserListening();
    }
  }

  function startBrowserListening() {
    const globalWindow = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = globalWindow.SpeechRecognition ?? globalWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceMode("unavailable");
      setError("This browser has no speech recognition. Type your question instead.");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-GB";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) void send(transcript);
    };
    recognition.onerror = () => {
      setStage("idle");
      setError("Voice input stopped. Type your question instead.");
    };
    recognition.onend = () => setStage("idle");
    recognitionRef.current = recognition;
    setStage("listening");
    recognition.start();
  }

  function listen() {
    if (!voiceAllowed) return;
    if (stage === "listening") {
      recorderRef.current?.state === "recording" && recorderRef.current.stop();
      recognitionRef.current?.stop();
      return;
    }
    stopSpeaking();
    if (voiceMode === "server") void startServerListening();
    else startBrowserListening();
  }

  const demo = getDemo(demoId);

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="eyebrow">AI tutor</div>
          <strong>{lessonTitle}</strong>
        </div>
        <span className="badge">Grounded in this lesson</span>
      </div>

      <div className="chat" aria-live="polite" style={{ marginTop: "0.8rem" }}>
        {messages.length === 0 && (
          <p className="small muted">
            Ask about this lesson, or say &ldquo;explain that again more slowly&rdquo;. The tutor only
            uses this lesson&apos;s verified requirements and approved notes.
          </p>
        )}
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`bubble ${message.role}`}>
            <p className="small" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{message.content}</p>
            {message.citations && message.citations.length > 0 && (
              <p className="small muted" style={{ margin: "0.35rem 0 0" }}>
                Sources: {message.citations.map((citation) => citation.label).join("; ")}
              </p>
            )}
            {message.role === "tutor" && message.content && (
              <button type="button" className="linklike small" onClick={() => speak(message.content)}>
                Read aloud
              </button>
            )}
          </div>
        ))}
      </div>

      {(stage !== "idle" || speaking) && (
        <p className="small muted" role="status">
          {stage === "listening" && "Listening… tap again to stop."}
          {stage === "transcribing" && "Transcribing…"}
          {stage === "thinking" && "Preparing an explanation…"}
          {speaking && stage === "idle" && (
            <button type="button" className="linklike small" onClick={stopSpeaking}>
              Stop speaking
            </button>
          )}
        </p>
      )}

      {error && (
        <p className="small" style={{ color: "var(--warn)" }} role="alert">
          {error}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send(input);
        }}
        className="row"
        style={{ marginTop: "0.6rem" }}
      >
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask a question about this lesson"
          aria-label="Ask the tutor a question"
          style={{ flex: 1, minWidth: 0 }}
        />
        <button className="btn small" type="submit" disabled={pending || !input.trim()}>
          {pending ? "…" : "Ask"}
        </button>
        <button
          type="button"
          className="btn small ghost"
          onClick={listen}
          aria-pressed={stage === "listening"}
          disabled={!voiceAllowed}
        >
          {stage === "listening" ? "Stop" : "Ask by voice"}
        </button>
      </form>
      <p className="small muted" style={{ margin: "0.35rem 0 0" }}>
        {!voiceAllowed ? "Classroom microphone input is disabled in your account settings." : voiceMode === "server"
          ? "Recordings are sent to the configured speech provider and not stored by this platform."
          : voiceMode === "browser"
            ? "Using your browser's built-in speech recognition; audio does not reach this platform."
            : "Voice is unavailable in this browser; typing works the same way."}
      </p>

      {demo && (
        <div style={{ marginTop: "1rem", borderTop: "1px solid var(--paper-line)", paddingTop: "1rem" }}>
          <DemoKeyboard demo={demo} />
        </div>
      )}
    </div>
  );
}

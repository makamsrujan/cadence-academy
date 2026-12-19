"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectLiveNote, LivePitchTracker, signalRms, type LiveNote } from "@/lib/music/live-pitch";

const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const noteName = (note: number) => `${names[note % 12]}${Math.floor(note / 12) - 1}`;

/** Listening is explicit, processed in this browser, and never used as a practice score. */
export function LivePitchMonitor() {
  const [listening, setListening] = useState(false);
  const [active, setActive] = useState<LiveNote | null>(null);
  const [last, setLast] = useState<LiveNote | null>(null);
  const [gate, setGate] = useState(0.008);
  const [status, setStatus] = useState("Microphone is off.");
  const [calibrating, setCalibrating] = useState(false);
  const gateRef = useRef(gate);
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runId = useRef(0);
  const calibration = useRef<{ until: number; levels: number[] } | null>(null);
  const tracker = useRef(new LivePitchTracker());

  const stop = useCallback(() => {
    runId.current++;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
    stream.current = null;
    if (context.current) void context.current.close();
    context.current = null; calibration.current = null;
    tracker.current = new LivePitchTracker();
    setActive(null); setListening(false); setCalibrating(false);
    setStatus("Microphone is off.");
  }, []);
  useEffect(() => () => { stop(); }, [stop]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus("Microphone access is unavailable in this browser."); return; }
    const run = ++runId.current;
    setStatus("Waiting for microphone permission…");
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (run !== runId.current) { input.getTracks().forEach((track) => track.stop()); return; }
      stream.current = input;
      const audio = new AudioContext(); context.current = audio;
      const source = audio.createMediaStreamSource(input);
      const analyser = audio.createAnalyser(); analyser.fftSize = 2048;
      source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      tracker.current = new LivePitchTracker();
      setListening(true); setStatus("Listening for one note at a time.");
      input.getAudioTracks().forEach((track) => { track.onended = () => { stop(); setStatus("Microphone disconnected."); }; });
      function tick() {
        if (run !== runId.current) return;
        analyser.getFloatTimeDomainData(samples);
        const now = performance.now();
        if (calibration.current) {
          calibration.current.levels.push(signalRms(samples));
          if (now >= calibration.current.until) {
            const levels = calibration.current.levels;
            const mean = levels.reduce((sum, level) => sum + level, 0) / Math.max(1, levels.length);
            calibration.current = null; setCalibrating(false);
            if (mean > 0.08) setStatus("Room is too loud to calibrate. Try again when quiet.");
            else { const next = Math.min(0.08, Math.max(0.002, mean * 2.5)); gateRef.current = next; setGate(next); setStatus("Noise gate calibrated. Play one note at a time."); }
          }
        } else {
          const result = tracker.current.update(detectLiveNote(samples, audio.sampleRate, gateRef.current), now);
          setActive(result.active);
          if (result.ended) setLast(result.ended);
        }
        timer.current = setTimeout(tick, 100);
      }
      tick();
    } catch {
      if (run !== runId.current) return;
      stop(); setStatus("Microphone access was denied or unavailable.");
    }
  }

  return <section className="live-monitor" aria-label="Live microphone note monitor">
    <div className="spread"><div><strong>Live microphone monitor</strong><p className="small muted" style={{ margin: "0.35rem 0" }}>Single notes only · audio is processed locally and is not saved or scored.</p></div><span className={`badge ${listening ? "ok" : ""}`}>{listening ? "Listening" : "Off"}</span></div>
    <div className="row" style={{ marginTop: ".6rem" }}>
      <button type="button" className="btn small ghost" onClick={listening ? stop : start}>{listening ? "Stop listening" : "Start listening"}</button>
      <button type="button" className="btn small ghost" disabled={!listening || calibrating} onClick={() => { calibration.current = { until: performance.now() + 1200, levels: [] }; tracker.current = new LivePitchTracker(); setActive(null); setCalibrating(true); setStatus("Be quiet for 1.2 seconds while the room is measured."); }}>Calibrate room noise</button>
    </div>
    <label className="small" style={{ display: "block", marginTop: ".75rem" }}>Noise gate: {gate.toFixed(3)} <input type="range" min="0.002" max="0.08" step="0.001" value={gate} onChange={(event) => { const value = Number(event.target.value); gateRef.current = value; setGate(value); }} /></label>
    <p className="small" role="status">{status}</p>
    <div className="live-pitch-reading" aria-live="polite">{active ? <><strong>{noteName(active.pitch)}</strong><span>{active.hz.toFixed(1)} Hz · {Math.round(active.confidence * 100)}% detector confidence · held ~{(active.durationMs / 1000).toFixed(1)} s</span></> : <span>{last ? `Last detected: ${noteName(last.pitch)} · ~${(last.durationMs / 1000).toFixed(1)} s` : "No stable note detected"}</span>}</div>
    <p className="small muted" style={{ marginBottom: 0 }}>Experimental: room noise, chords, repeated notes and device latency can affect detection. Detector confidence is not an accuracy guarantee.</p>
  </section>;
}

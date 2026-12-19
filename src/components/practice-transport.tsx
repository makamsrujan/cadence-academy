"use client";

import { useEffect, useRef, useState } from "react";
import { planReferencePlayback, type TransportNote } from "@/lib/music/transport";

/** Original generated reference tones; does not change or claim to grade exam tempo. */
export function PracticeTransport({ notes, originalBpm, exerciseId }: { notes: TransportNote[]; originalBpm: number; exerciseId: string }) {
  const [tempo, setTempo] = useState(() => Math.max(40, Math.min(240, Math.round(originalBpm))));
  const [countIn, setCountIn] = useState(false);
  const [metronome, setMetronome] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState("");
  const context = useRef<AudioContext | null>(null);
  const sources = useRef<Set<OscillatorNode>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finish = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);

  function stop() {
    running.current = false;
    if (timer.current) clearTimeout(timer.current);
    if (finish.current) clearTimeout(finish.current);
    timer.current = null; finish.current = null;
    for (const oscillator of sources.current) { try { oscillator.stop(); } catch { /* already stopped */ } }
    sources.current.clear(); setPlaying(false);
  }
  useEffect(() => {
    setTempo(Math.max(40, Math.min(240, Math.round(originalBpm))));
    return () => { stop(); if (context.current) void context.current.close(); context.current = null; };
  }, [exerciseId, originalBpm]);

  function oscillator(frequency: number, at: number, duration: number, volume: number, type: OscillatorType) {
    const audio = context.current!;
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.type = type; tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.01, duration / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    tone.connect(gain).connect(audio.destination); sources.current.add(tone);
    tone.onended = () => { sources.current.delete(tone); tone.disconnect(); gain.disconnect(); };
    tone.start(at); tone.stop(at + duration + 0.01);
  }

  async function play() {
    if (!notes.length) { setMessage("No reference notes are available for this exercise."); return; }
    try {
      const audio = context.current ?? new AudioContext(); context.current = audio;
      await audio.resume();
      stop(); running.current = true; setPlaying(true); setMessage("");
      const plan = planReferencePlayback(notes, originalBpm, tempo, countIn);
      const startAt = audio.currentTime + 0.12;
      const endMs = Math.max(plan.countInMs, ...plan.notes.map((note) => note.startMs + note.durationMs));
      for (const note of plan.notes) oscillator(440 * 2 ** ((note.pitch - 69) / 12), startAt + note.startMs / 1000, note.durationMs / 1000, 0.12, "triangle");
      let beatIndex = 0;
      const beats = countIn || metronome;
      function scheduleBeats() {
        if (!running.current) return;
        const limit = audio.currentTime + 0.2;
        while (beats && startAt + beatIndex * plan.beatMs / 1000 < limit && beatIndex * plan.beatMs <= endMs) {
          const countInBeat = beatIndex * plan.beatMs < plan.countInMs;
          if (countInBeat || metronome) oscillator(beatIndex % 4 === 0 ? 1000 : 760, startAt + beatIndex * plan.beatMs / 1000, 0.035, 0.12, "sine");
          beatIndex++;
        }
        if (beats) timer.current = setTimeout(scheduleBeats, 50);
      }
      scheduleBeats();
      finish.current = setTimeout(() => { stop(); setMessage("Reference playback finished."); }, endMs + 220);
    } catch {
      stop(); setMessage("Reference playback is unavailable in this browser.");
    }
  }

  return <div className="transport" aria-label="Reference playback controls">
    <div className="row">
      <label className="small">Playback tempo <input aria-label="Playback tempo in beats per minute" type="number" min={40} max={240} step={5} value={tempo} disabled={playing} onChange={(event) => setTempo(Number(event.target.value))} /> BPM</label>
      <label className="check"><input type="checkbox" checked={countIn} disabled={playing} onChange={(event) => setCountIn(event.target.checked)} /> Four-beat count-in</label>
      <label className="check"><input type="checkbox" checked={metronome} disabled={playing} onChange={(event) => setMetronome(event.target.checked)} /> Metronome during playback</label>
      <button type="button" className="btn small ghost" onClick={playing ? stop : play} disabled={!playing && (tempo < 40 || tempo > 240 || !Number.isFinite(tempo))}>{playing ? "Stop reference" : "Play reference"}</button>
    </div>
    <p className="small muted" style={{ margin: ".5rem 0 0" }}>Synthesised demonstration. Tempo affects playback only; practice analysis uses the authored reference. {message}</p>
  </div>;
}

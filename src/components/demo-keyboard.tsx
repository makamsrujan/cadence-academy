"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildTimeline, isBlackKey, noteName, type PianoDemo } from "@/lib/demo/piano";

const LOW = 60;
const HIGH = 84;

export function DemoKeyboard({ demo }: { demo: PianoDemo }) {
  const [bpm, setBpm] = useState(60);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const audio = useRef<AudioContext | null>(null);
  const timeline = useMemo(() => buildTimeline(demo, bpm), [demo, bpm]);

  function stop() {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    setPlaying(false);
    setActive(null);
    void audio.current?.close();
    audio.current = null;
  }

  useEffect(() => stop, []);

  function tone(midi: number, startMs: number, durationMs: number) {
    const context = audio.current;
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    gain.gain.setValueAtTime(0.0001, context.currentTime + startMs / 1000);
    gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + startMs / 1000 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + (startMs + durationMs) / 1000);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(context.currentTime + startMs / 1000);
    oscillator.stop(context.currentTime + (startMs + durationMs) / 1000 + 0.05);
  }

  function play() {
    stop();
    const context = new AudioContext();
    audio.current = context;
    setPlaying(true);
    timeline.events.forEach((event) => {
      timers.current.push(
        window.setTimeout(() => {
          setActive(event.midi);
          tone(event.midi, 0, event.durationMs);
        }, event.startMs),
      );
    });
    timers.current.push(window.setTimeout(() => stop(), timeline.totalMs + 200));
  }

  const keys = Array.from({ length: HIGH - LOW + 1 }, (_, index) => LOW + index);
  const whites = keys.filter((midi) => !isBlackKey(midi));
  const blacks = keys.filter((midi) => isBlackKey(midi));

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong style={{ fontSize: "0.95rem" }}>{demo.title}</strong>
        <span className="badge">Original demonstration</span>
      </div>
      <p className="small muted" style={{ margin: 0 }}>{demo.summary}</p>

      <div className="piano-keys" role="img" aria-label={`Keyboard showing ${demo.title}`}>
        {whites.map((midi) => (
          <div
            key={midi}
            className={`piano-white${active === midi ? " active" : ""}`}
            data-note={noteName(midi)}
          >
            <span>{noteName(midi)}</span>
            {demo.notes.find((note) => note.midi === midi)?.finger && (
              <em>{demo.notes.find((note) => note.midi === midi)?.finger}</em>
            )}
          </div>
        ))}
        {blacks.map((midi) => (
          <div
            key={midi}
            className={`piano-black${active === midi ? " active" : ""}`}
            style={{ left: `${(keys.indexOf(midi) / keys.length) * 100}%` }}
            aria-hidden="true"
          />
        ))}
      </div>

      <div className="row">
        <button type="button" className="btn small" onClick={play} disabled={playing}>
          {playing ? "Playing…" : "Play demonstration"}
        </button>
        <button type="button" className="btn small ghost" onClick={stop} disabled={!playing}>
          Stop
        </button>
        <label className="row small" style={{ gap: "0.4rem" }}>
          Tempo
          <input
            type="range"
            min={40}
            max={120}
            step={5}
            value={bpm}
            onChange={(event) => setBpm(Number(event.target.value))}
            aria-label="Demonstration tempo in beats per minute"
          />
          <span>{bpm} bpm</span>
        </label>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Synthesised tones, not a recording. Use it to see the notes and hear the shape before you
        play on your instrument.
      </p>
    </div>
  );
}

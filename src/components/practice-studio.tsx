"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { decodeLiveMidi } from "@/lib/music/live-midi";
import { LivePitchMonitor } from "@/components/live-pitch-monitor";
import { PracticeTransport } from "@/components/practice-transport";
import { advanceGuided, groupGuidedNotes, startGuided, type GuidedGroup, type GuidedState } from "@/lib/music/guided";
import { COMPUTER_KEYS, computerKeyPitch } from "@/lib/music/computer-keyboard";

type NoteEvent = { pitch: number; startMs: number; durationMs: number; velocity?: number };

type Exercise = {
  id: string;
  title: string;
  instrumentName: string | null;
  analysisProfile: string;
  status: string;
  reference: { tempoBpm: number; timeSignature: [number, number]; notes: NoteEvent[] };
};

type Issue = {
  type: string;
  severity: "info" | "minor" | "major";
  message: string;
  bar?: number;
  beat?: number;
};

type Analysis = {
  reliable: boolean;
  confidence: number;
  summary: string;
  practiceSuggestion: string | null;
  limitations: string[];
  metrics: Record<string, number>;
  issues: Issue[];
  profile: string;
};

function noteName(pitch: number) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return `${names[((pitch % 12) + 12) % 12]}${Math.floor(pitch / 12) - 1}`;
}

function float32ToBase64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function ScoreRibbon({ notes, totalMs }: { notes: NoteEvent[]; totalMs: number }) {
  if (notes.length === 0) return null;
  const pitches = notes.map((note) => note.pitch);
  const min = Math.min(...pitches) - 2;
  const max = Math.max(...pitches) + 2;
  const height = 140;
  const width = 720;
  const rows = max - min;
  const y = (pitch: number) => ((max - pitch) / Math.max(1, rows)) * (height - 20) + 10;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Reference notes: ${notes.map((note) => noteName(note.pitch)).join(", ")}`}
      style={{ width: "100%", height: "auto", display: "block" }}
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <line
          key={index}
          x1={0}
          x2={width}
          y1={20 + index * 24}
          y2={20 + index * 24}
          stroke="rgba(247,242,232,0.12)"
          strokeWidth={1}
        />
      ))}
      {notes.map((note, index) => {
        const x = (note.startMs / Math.max(1, totalMs)) * (width - 16) + 4;
        const w = Math.max(6, (note.durationMs / Math.max(1, totalMs)) * (width - 16) - 2);
        return (
          <g key={`${note.pitch}-${index}`}>
            <rect
              x={x}
              y={y(note.pitch) - 5}
              width={w}
              height={10}
              rx={2}
              fill="#d8b264"
              opacity={0.92}
            />
          </g>
        );
      })}
    </svg>
  );
}

export function PracticeStudio({ exercises, initialExerciseId }: { exercises: Exercise[]; initialExerciseId?: string }) {
  const [selectedId, setSelectedId] = useState(exercises.find((exercise) => exercise.id === initialExerciseId)?.id ?? exercises[0]?.id ?? "");
  const [captured, setCaptured] = useState<NoteEvent[]>([]);
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState<"midi" | "audio">("midi");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [consent, setConsent] = useState(false);
  const [midiSupported, setMidiSupported] = useState<boolean | null>(null);
  const [midiDevices, setMidiDevices] = useState<{ id: string; name: string }[]>([]);
  const [midiDevice, setMidiDevice] = useState("");
  const [activePitches, setActivePitches] = useState<number[]>([]);
  const [lastPitch, setLastPitch] = useState<number | null>(null);
  const [followKeys, setFollowKeys] = useState(true);
  const [keyboardOctave, setKeyboardOctave] = useState(4);
  const [sustainOn, setSustainOn] = useState(false);
  const [guided, setGuided] = useState(false);
  const [guide, setGuide] = useState<GuidedState>({ index: 0, remaining: [], wrong: null });
  const guideModeRef = useRef(false);
  const guideGroups = useRef<GuidedGroup[]>([]);
  const guideRef = useRef<GuidedState>({ index: 0, remaining: [], wrong: null });

  const startRef = useRef<number>(0);
  const openNotes = useRef<Map<string, { pitch: number; startMs: number; velocity?: number }>>(new Map());
  const selectedMidi = useRef("");
  const modeRef = useRef<"midi" | "audio">("midi");
  const midiAccess = useRef<MIDIAccess | null>(null);
  const pianoViewport = useRef<HTMLDivElement | null>(null);
  const pedalChannels = useRef<Set<number>>(new Set());
  const pedals = useRef<{ atMs: number; down: boolean }[]>([]);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const virtualVoices = useRef<Map<string, { tone: OscillatorNode; gain: GainNode }>>(new Map());

  const exercise = exercises.find((item) => item.id === selectedId) ?? exercises[0];
  const totalMs = useMemo(() => {
    if (!exercise) return 1000;
    return Math.max(
      1000,
      ...exercise.reference.notes.map((note) => note.startMs + note.durationMs),
    );
  }, [exercise]);

  useEffect(() => {
    silenceVirtualVoices();
    setCaptured([]);
    guideGroups.current = groupGuidedNotes(exercise?.reference.notes ?? []);
    guideRef.current = startGuided(guideGroups.current);
    setGuide(guideRef.current);
    openNotes.current.clear();
    setActivePitches([]);
    pedals.current = [];
    startRef.current = 0;
    setAnalysis(null);
    setStatus(null);
    setError(null);
  }, [selectedId]);

  useEffect(() => {
    const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<unknown> };
    setMidiSupported(Boolean(nav.requestMIDIAccess));
  }, []);

  function updateActiveKeys() {
    setActivePitches([...new Set([...openNotes.current.values()].map((note) => note.pitch))]);
  }

  function stopVirtualVoice(id: string) {
    const voice = virtualVoices.current.get(id);
    if (!voice) return;
    virtualVoices.current.delete(id);
    const now = voice.gain.context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0.0001, now, 0.01);
    try { voice.tone.stop(now + 0.06); } catch { /* already stopped */ }
  }

  function silenceVirtualVoices() {
    for (const id of virtualVoices.current.keys()) stopVirtualVoice(id);
  }

  function startVirtualVoice(pitch: number, id: string) {
    try {
      const audio = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = audio;
      void audio.resume().catch(() => setError("Browser audio could not be started."));
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.type = "triangle"; tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
      gain.gain.setValueAtTime(0.0001, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, audio.currentTime + 0.01);
      tone.connect(gain).connect(audio.destination);
      tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      virtualVoices.current.set(id, { tone, gain }); tone.start();
    } catch { setError("Browser audio is unavailable; notes can still be captured."); }
  }

  function registerNoteOn(pitch: number, id: string, velocity?: number) {
    if (openNotes.current.has(id)) return;
    const now = performance.now();
    if (startRef.current === 0) startRef.current = now;
    openNotes.current.set(id, { pitch, startMs: now - startRef.current, velocity });
    if (id.startsWith("screen:") || id.startsWith("computer:")) startVirtualVoice(pitch, id);
    updateActiveKeys();
    setLastPitch(pitch);
    if (guideModeRef.current) {
      guideRef.current = advanceGuided(guideGroups.current, guideRef.current, pitch);
      setGuide(guideRef.current);
    }
    setStatus(null);
  }

  function registerNoteOff(id: string) {
    stopVirtualVoice(id);
    const note = openNotes.current.get(id);
    if (!note) return;
    openNotes.current.delete(id);
    const duration = Math.max(10, performance.now() - startRef.current - note.startMs);
    setCaptured((current) => [...current, { pitch: note.pitch, startMs: Math.round(note.startMs), durationMs: Math.round(duration), ...(note.velocity === undefined ? {} : { velocity: note.velocity }) }]);
    updateActiveKeys();
  }

  function clearMidiKeys() {
    for (const key of openNotes.current.keys()) if (key.startsWith("midi:")) openNotes.current.delete(key);
    pedalChannels.current.clear();
    setSustainOn(false);
    updateActiveKeys();
  }

  function refreshMidiDevices(access: MIDIAccess) {
    const inputs = [...access.inputs.values()].filter((input) => input.state === "connected");
    const prior = selectedMidi.current;
    if (!inputs.some((input) => input.id === prior)) {
      selectedMidi.current = inputs[0]?.id ?? "";
      if (prior !== selectedMidi.current) clearMidiKeys();
    }
    setMidiDevice(selectedMidi.current);
    setMidiDevices(inputs.map((input) => ({ id: input.id, name: input.name || "MIDI keyboard" })));
    for (const input of inputs) {
      input.onmidimessage = (event) => {
        if (modeRef.current !== "midi" || input.id !== selectedMidi.current) return;
        const message = decodeLiveMidi(event.data);
        if (!message) return;
        if (message.type === "pedal") {
          if (message.down) pedalChannels.current.add(message.channel);
          else pedalChannels.current.delete(message.channel);
          setSustainOn(pedalChannels.current.size > 0);
          if (startRef.current !== 0 && pedals.current.length < 200) pedals.current.push({ atMs: Math.round(performance.now() - startRef.current), down: message.down });
          return;
        }
        const key = `midi:${message.channel}:${message.pitch}`;
        if (message.type === "on") registerNoteOn(message.pitch, key, message.velocity);
        else registerNoteOff(key);
      };
    }
    setStatus(inputs.length ? `${inputs.length} MIDI input${inputs.length === 1 ? "" : "s"} available. Play your keyboard to see its keys light up.` : "No MIDI keyboard found. Connect it and try again.");
  }

  async function connectMidi() {
    setError(null);
    if (!navigator.requestMIDIAccess) {
      setError("This browser does not support Web MIDI. Use Chrome or Edge, or the computer keyboard.");
      return;
    }
    try {
      const access = midiAccess.current ?? await navigator.requestMIDIAccess();
      midiAccess.current = access;
      access.onstatechange = () => refreshMidiDevices(access);
      refreshMidiDevices(access);
    } catch {
      setError("MIDI access was refused. Allow MIDI permission for this site, or use keyboard input.");
    }
  }

  useEffect(() => () => {
    const access = midiAccess.current;
    if (access) {
      access.onstatechange = null;
      access.inputs.forEach((input) => { input.onmidimessage = null; });
    }
    silenceVirtualVoices();
    if (audioContextRef.current) void audioContextRef.current.close();
    audioContextRef.current = null;
  }, []);

  useEffect(() => {
    const viewport = pianoViewport.current;
    const key = viewport?.querySelector<HTMLElement>(`[data-pitch="${lastPitch ?? 60}"]`);
    if (!viewport || !key || (lastPitch !== null && !followKeys)) return;
    const left = key.offsetLeft + (key.offsetParent instanceof HTMLElement ? key.offsetParent.offsetLeft : 0);
    if (lastPitch === null || left < viewport.scrollLeft || left + key.offsetWidth > viewport.scrollLeft + viewport.clientWidth) {
      viewport.scrollLeft = Math.max(0, left - viewport.clientWidth / 2 + key.offsetWidth / 2);
    }
  }, [lastPitch, followKeys, mode]);


  async function startAudio() {
    if (!consent) {
      setError("Tick the recording consent box before using the microphone.");
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunks.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      recorder.start();
      mediaRecorder.current = recorder;
      setRecording(true);
      setCaptured([]);
      setAnalysis(null);
      setStatus("Recording. Play the exercise, then stop.");
    } catch {
      setError("Microphone access was refused or unavailable.");
    }
  }

  async function stopAudio() {
    const recorder = mediaRecorder.current;
    if (!recorder) return;
    setRecording(false);
    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks.current, { type: recorder.mimeType }));
      recorder.stop();
    });
    streamRef.current?.getTracks().forEach((track) => track.stop());

    setPending(true);
    setError(null);
    try {
      const context = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = context;
      const buffer = await context.decodeAudioData(await blob.arrayBuffer());
      const channel = buffer.numberOfChannels > 1 ? 1 : 0;
      const data = buffer.getChannelData(channel);
      const response = await fetch("/api/practice/analyze-audio", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          exerciseId: exercise.id,
          pcmBase64: float32ToBase64(data),
          sampleRate: buffer.sampleRate,
          consent,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "The recording could not be analysed.");
        return;
      }
      setAnalysis(payload.result as Analysis);
    } catch {
      setError("The recording could not be decoded in this browser.");
    } finally {
      setPending(false);
    }
  }

  async function submitMidi() {
    if (captured.length === 0) {
      setError("No notes captured yet. Connect MIDI and play, or use the computer keyboard.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/practice/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ exerciseId: exercise.id, notes: captured, pedals: pedals.current, consent }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "The attempt could not be analysed.");
        return;
      }
      setAnalysis(payload.result as Analysis);
    } catch {
      setError("Network problem - the attempt was not analysed.");
    } finally {
      setPending(false);
    }
  }

  if (!exercise) {
    return (
      <div className="card flat">
        <h3>No exercises available</h3>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Original practice exercises appear here once published. Trinity course exercises appear
          only inside their course.
        </p>
      </div>
    );
  }

  const audioSupported = exercise.analysisProfile !== "piano_midi";

  return (
    <div className="stack">
      <div className="card">
        <div className="spread">
          <div>
            <div className="eyebrow">Exercise</div>
            <h2 style={{ fontSize: "1.5rem", marginTop: "0.25rem" }}>{exercise.title}</h2>
            {exercise.status !== "published" && <span className="badge warn">Staff preview · {exercise.status.replace("_", " ")}</span>}
            <p className="small muted" style={{ margin: "0.35rem 0 0" }}>
              {exercise.instrumentName ?? "General"} · {exercise.reference.tempoBpm} BPM ·{" "}
              {exercise.reference.timeSignature[0]}/{exercise.reference.timeSignature[1]} ·{" "}
              {exercise.reference.notes.length} notes · profile {exercise.analysisProfile}
            </p>
          </div>
          <div className="row">
            {exercises.length > 1 && (
              <select
                aria-label="Choose exercise"
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
                style={{ maxWidth: 320 }}
              >
                {exercises.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}{item.status !== "published" ? " (staff preview)" : ""}
                  </option>
                ))}
              </select>
            )}

          </div>
        </div>
        <div className="piano-roll" style={{ marginTop: "1rem" }}>
          <ScoreRibbon notes={exercise.reference.notes} totalMs={totalMs} />
        </div>
        <PracticeTransport notes={exercise.reference.notes} originalBpm={exercise.reference.tempoBpm} exerciseId={exercise.id} />
      </div>

      <div className="studio">
        <div className="card">
          <div className="row" style={{ marginBottom: "0.75rem" }}>
            <button
              type="button"
              className={`btn small ${mode === "midi" ? "" : "ghost"}`}
              onClick={() => { modeRef.current = "midi"; setMode("midi"); }}
            >
              MIDI / keyboard
            </button>
            <button
              type="button"
              className={`btn small ${mode === "audio" ? "" : "ghost"}`}
              onClick={() => { modeRef.current = "audio"; silenceVirtualVoices(); openNotes.current.clear(); updateActiveKeys(); pedalChannels.current.clear(); setSustainOn(false); setMode("audio"); }}
              disabled={!audioSupported}
              title={audioSupported ? undefined : "MIDI is the reliable input for piano and keyboards."}
            >
              Microphone
            </button>
          </div>

          {mode === "midi" ? (
            <>
              <p className="small muted">
                Connect a MIDI instrument and play. No MIDI hardware? Use the computer keyboard
                mapping shown below. Timing is measured from your first note.
              </p>
              <div className="row">
                <button type="button" className="btn small" onClick={connectMidi}>
                  {midiSupported === false ? "MIDI unavailable" : "Connect MIDI"}
                </button>
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => {
                    silenceVirtualVoices();
                    setCaptured([]);
                    guideRef.current = startGuided(guideGroups.current);
                    setGuide(guideRef.current);
                    openNotes.current.clear();
                    setActivePitches([]);
                    pedals.current = [];
                    pedalChannels.current.clear();
                    setSustainOn(false);
                    startRef.current = 0;
                    setAnalysis(null);
                    setStatus("Cleared. Play when ready.");
                  }}
                >
                  Clear
                </button>
                <span className="badge">{captured.length} notes captured</span>
              </div>
              <label className="check" style={{ marginTop: ".8rem" }}>
                <input type="checkbox" checked={guided} disabled={captured.length > 0 || activePitches.length > 0} onChange={(event) => {
                  guideModeRef.current = event.target.checked;
                  setGuided(event.target.checked);
                  guideRef.current = startGuided(guideGroups.current);
                  setGuide(guideRef.current);
                }} /> Step-by-step guidance
              </label>
              {guided && <p className="small" role="status">{guide.index >= guideGroups.current.length ? "Sequence complete. Release the keys, then analyse your attempt." : guide.wrong !== null ? `Try ${guide.remaining.map(noteName).join(" + ")}.` : `Next: ${guide.remaining.map(noteName).join(" + ")} · ${guide.index} of ${guideGroups.current.length} events completed`}</p>}
              {midiDevices.length > 0 && (
                <label className="label" style={{ display: "block", marginTop: "0.8rem" }}>
                  MIDI input
                  <select aria-label="MIDI input" value={midiDevice} onChange={(event) => {
                    clearMidiKeys();
                    selectedMidi.current = event.target.value;
                    setMidiDevice(event.target.value);
                  }}>
                    {midiDevices.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}
                  </select>
                </label>
              )}
              <div className="live-piano-header">
                <strong>Live keyboard</strong>
                <label className="check"><input type="checkbox" checked={followKeys} onChange={(event) => setFollowKeys(event.target.checked)} /> Follow played notes</label>
              </div>
              <div className="live-piano-viewport" ref={pianoViewport} role="region" aria-label="Scrollable piano keyboard" tabIndex={0}>
                <div className="live-piano">
                  {Array.from({ length: 128 }, (_, pitch) => pitch).filter((pitch) => ![1, 3, 6, 8, 10].includes(pitch % 12)).map((pitch) => {
                    const black = pitch < 127 && [1, 3, 6, 8, 10].includes((pitch + 1) % 12);
                    const key = (value: number, isBlack: boolean) => (
                      <button type="button" data-pitch={value} aria-label={noteName(value)} title={noteName(value)}
                        className={`live-piano-key ${isBlack ? "black" : "white"}${guided && guide.remaining.includes(value) ? " expected" : ""}${activePitches.includes(value) ? " active" : ""}`}
                        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); registerNoteOn(value, `screen:${value}`); }}
                        onPointerUp={() => registerNoteOff(`screen:${value}`)}
                        onPointerCancel={() => registerNoteOff(`screen:${value}`)}
                        onLostPointerCapture={() => registerNoteOff(`screen:${value}`)}
                        onKeyDown={(event) => { if ((event.key === " " || event.key === "Enter") && !event.repeat) { event.preventDefault(); registerNoteOn(value, `screen:${value}`); } }}
                        onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") { event.preventDefault(); registerNoteOff(`screen:${value}`); } }}>
                        {!isBlack && value % 12 === 0 ? noteName(value) : ""}
                      </button>
                    );
                    return <div className="live-piano-white" key={pitch}>{key(pitch, false)}{black && key(pitch + 1, true)}</div>;
                  })}
                </div>
              </div>
              <div className="live-piano-footer"><span>{lastPitch === null ? "Play a key to begin" : `Last note: ${noteName(lastPitch)} · MIDI ${lastPitch}`}</span><span>Sustain pedal: {sustainOn ? "on" : "off"}</span></div>
              <p className="small muted">The display shows held keys. Virtual keys use a synthesised tone; MIDI notes and pedal are captured for this attempt, but pedal use is not graded.</p>
              <div className="row" aria-label="Computer keyboard octave">
                <button type="button" className="btn small ghost" disabled={keyboardOctave === 0 || activePitches.length > 0} onClick={() => setKeyboardOctave((octave) => octave - 1)}>Lower octave</button>
                <span className="small" aria-live="polite">Computer keys: C{keyboardOctave} to C{keyboardOctave + 1}</span>
                <button type="button" className="btn small ghost" disabled={keyboardOctave === 8 || activePitches.length > 0} onClick={() => setKeyboardOctave((octave) => octave + 1)}>Higher octave</button>
              </div>
              <div
                className="card flat"
                tabIndex={0}
                aria-label="Computer keyboard input. Focus here and press keys A to K."
                onBlur={() => { for (const id of openNotes.current.keys()) if (id.startsWith("computer:")) registerNoteOff(id); }}
                onKeyDown={(event) => {
                  const pitch = computerKeyPitch(event.code, keyboardOctave);
                  if (pitch === null || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
                  event.preventDefault();
                  registerNoteOn(pitch, `computer:${pitch}`);
                }}
                onKeyUp={(event) => {
                  const pitch = computerKeyPitch(event.code, keyboardOctave);
                  if (pitch === null) return;
                  event.preventDefault();
                  registerNoteOff(`computer:${pitch}`);
                }}
                style={{ marginTop: "0.75rem", padding: "1rem", textAlign: "center" }}
              >
                <span className="small muted">Focus here, then play the physical QWERTY key positions:</span>
                <div className="small" style={{ marginTop: ".5rem", lineHeight: 1.8 }}>
                  {COMPUTER_KEYS.map(([code, label]) => <span key={code} style={{ display: "inline-block", margin: "0 .3rem" }}><strong>{label}</strong> {noteName(computerKeyPitch(code, keyboardOctave)!)}</span>)}
                </div>
              </div>
              {activePitches.length > 0 && <p className="small muted">Release all keys before analysing the attempt.</p>}
              <button
                type="button"
                className="btn"
                style={{ marginTop: "1rem" }}
                onClick={submitMidi}
                disabled={pending || captured.length === 0 || activePitches.length > 0}
              >
                {pending ? "Analysing…" : "Analyse attempt"}
              </button>
            </>
          ) : (
            <>
              <p className="small muted">
                Monophonic audio analysis: one note at a time, in a quiet room. Chords and heavy
                reverb are not reliably separated, and the analysis will say when the signal is too
                weak.
              </p>
              <label className="check">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                <span>
                  I consent to microphone capture for this attempt. Audio is analysed and not stored
                  unless I keep it.
                </span>
              </label>
              <div className="row">
                {!recording ? (
                  <button type="button" className="btn small" onClick={startAudio}>
                    Start recording
                  </button>
                ) : (
                  <button type="button" className="btn small danger" onClick={stopAudio}>
                    Stop and analyse
                  </button>
                )}
                {recording && <span className="badge bad">Recording</span>}
              </div>
            </>
          )}

          <LivePitchMonitor />
          {status && <p className="small" style={{ marginTop: "0.75rem", marginBottom: 0 }}>{status}</p>}
          {error && <div className="alert" style={{ marginTop: "0.9rem", marginBottom: 0 }} role="alert">{error}</div>}
        </div>

        <div className="stack">
          {analysis ? (
            <>
              <div className="card">
                <div className="row">
                  <span className={`badge ${analysis.reliable ? "ok" : "warn"}`}>
                    {analysis.reliable ? "Assessed" : "Low confidence"}
                  </span>
                  <span className="small muted">confidence {Math.round(analysis.confidence * 100)}%</span>
                </div>
                <p className="small" style={{ marginTop: "0.7rem" }}>{analysis.summary}</p>
                <div className="grid cols-2" style={{ gap: "0.5rem" }}>
                  {[
                    ["Pitch accuracy", `${Math.round((analysis.metrics.noteAccuracy ?? 0) * 100)}%`],
                    ["Timing (mean)", `${analysis.metrics.timingMeanAbsMs ?? 0} ms`],
                    ["Missing", String(analysis.metrics.missingNotes ?? 0)],
                    ["Extra", String(analysis.metrics.extraNotes ?? 0)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <div className="small muted">{label}</div>
                      <div className="display" style={{ fontSize: "1.25rem" }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <div className="eyebrow">What to fix</div>
                <div style={{ marginTop: "0.6rem" }}>
                  {analysis.issues.length === 0 && (
                    <p className="small" style={{ margin: 0 }}>No note-level issues were detected.</p>
                  )}
                  {analysis.issues.map((issue, index) => (
                    <div key={index} className={`issue ${issue.severity}`}>
                      {issue.message}
                    </div>
                  ))}
                </div>
                {analysis.practiceSuggestion && (
                  <p className="small" style={{ marginTop: "0.7rem", marginBottom: 0 }}>
                    <strong>Next step:</strong> {analysis.practiceSuggestion}
                  </p>
                )}
              </div>

              <div className="card flat">
                <div className="eyebrow">Limits of this analysis</div>
                <ul className="small muted" style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
                  {analysis.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <div className="card flat">
              <div className="eyebrow">How feedback works</div>
              <ul className="small muted" style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem", lineHeight: 1.8 }}>
                <li>Your notes are aligned to the exercise, allowing for a constant start delay.</li>
                <li>Wrong pitches, missing notes, extra notes and timing drift are reported separately.</li>
                <li>If too little is detected, you get an honest low-confidence notice instead of errors.</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

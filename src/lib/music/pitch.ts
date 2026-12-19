import type { DetectedNote } from "./types";

export type PitchFrame = {
  timeMs: number;
  hz: number | null;
  confidence: number;
};

export type PitchTrace = {
  frames: PitchFrame[];
  voicedRatio: number;
  meanConfidence: number;
};

export type YinOptions = {
  threshold?: number;
  minHz?: number;
  maxHz?: number;
  /** frames quieter than this RMS are treated as silence */
  silenceRms?: number;
};

export function hzToMidi(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function centsBetween(hz: number, targetHz: number): number {
  return 1200 * Math.log2(hz / targetHz);
}

function rms(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i += 1) sum += frame[i] * frame[i];
  return Math.sqrt(sum / Math.max(1, frame.length));
}

/**
 * YIN pitch detector (de Cheveigne & Kawahara, 2002): cumulative mean normalised
 * difference with absolute threshold and parabolic interpolation.
 * Monophonic signals only - this is the honest limit of the technique.
 */
export function detectPitchYin(
  frame: Float32Array,
  sampleRate: number,
  options: YinOptions = {},
): { hz: number; confidence: number } | null {
  const threshold = options.threshold ?? 0.15;
  const minHz = options.minHz ?? 65;
  const maxHz = options.maxHz ?? 1400;
  const silence = options.silenceRms ?? 0.004;

  if (frame.length < 512) return null;
  if (rms(frame) < silence) return null;

  const maxTau = Math.min(Math.floor(sampleRate / minHz), Math.floor(frame.length / 2) - 1);
  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  const window = frame.length - maxTau;
  if (window < 64) return null;

  const difference = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau += 1) {
    let sum = 0;
    for (let j = 0; j < window; j += 1) {
      const delta = frame[j] - frame[j + tau];
      sum += delta * delta;
    }
    difference[tau] = sum;
  }

  const normalized = new Float32Array(maxTau + 1);
  normalized[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau += 1) {
    runningSum += difference[tau];
    normalized[tau] = runningSum === 0 ? 1 : (difference[tau] * tau) / runningSum;
  }

  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau += 1) {
    if (normalized[tau] < threshold) {
      while (tau + 1 <= maxTau && normalized[tau + 1] < normalized[tau]) tau += 1;
      tauEstimate = tau;
      break;
    }
  }

  if (tauEstimate < 0) {
    // No dip under threshold: take the global minimum above minTau and report low confidence.
    let bestTau = minTau;
    for (let tau = minTau + 1; tau <= maxTau; tau += 1) {
      if (normalized[tau] < normalized[bestTau]) bestTau = tau;
    }
    if (normalized[bestTau] > 0.6) return null;
    tauEstimate = bestTau;
  }

  let refined = tauEstimate;
  if (tauEstimate > minTau && tauEstimate < maxTau) {
    const s0 = normalized[tauEstimate - 1];
    const s1 = normalized[tauEstimate];
    const s2 = normalized[tauEstimate + 1];
    const denominator = 2 * (2 * s1 - s2 - s0);
    if (denominator !== 0) {
      const shift = (s2 - s0) / denominator;
      if (Math.abs(shift) < 1) refined = tauEstimate + shift;
    }
  }

  const hz = sampleRate / refined;
  if (!Number.isFinite(hz) || hz < minHz || hz > maxHz) return null;

  return { hz, confidence: Math.max(0, Math.min(1, 1 - normalized[tauEstimate])) };
}

export function resampleLinear(
  samples: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate === toRate) return samples;
  const ratio = toRate / fromRate;
  const length = Math.max(1, Math.floor(samples.length * ratio));
  const output = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const source = i / ratio;
    const index = Math.floor(source);
    const frac = source - index;
    const a = samples[index] ?? 0;
    const b = samples[index + 1] ?? a;
    output[i] = a + (b - a) * frac;
  }
  return output;
}

export function tracePitch(
  samples: Float32Array,
  sampleRate: number,
  options: { frameSize?: number; hopSize?: number; minConfidence?: number } = {},
): PitchTrace {
  const frameSize = options.frameSize ?? 2048;
  const hopSize = options.hopSize ?? 256;
  const minConfidence = options.minConfidence ?? 0.55;
  const frames: PitchFrame[] = [];

  for (let offset = 0; offset + frameSize <= samples.length; offset += hopSize) {
    const frame = samples.subarray(offset, offset + frameSize);
    const detected = detectPitchYin(frame, sampleRate);
    frames.push({
      timeMs: (offset / sampleRate) * 1000,
      hz: detected && detected.confidence >= minConfidence ? detected.hz : null,
      confidence: detected?.confidence ?? 0,
    });
  }

  const voiced = frames.filter((frame) => frame.hz !== null);
  return {
    frames,
    voicedRatio: frames.length === 0 ? 0 : voiced.length / frames.length,
    meanConfidence: voiced.length === 0 ? 0 : voiced.reduce((sum, f) => sum + f.confidence, 0) / voiced.length,
  };
}

/**
 * Groups a pitch trace into discrete notes. A new note starts when the tracked
 * pitch changes by more than ~0.7 semitone or the signal drops out.
 */
export function segmentNotes(
  trace: PitchTrace,
  options: { minDurationMs?: number; frameHopMs?: number } = {},
): { notes: DetectedNote[]; reliability: number } {
  const minDurationMs = options.minDurationMs ?? 70;
  const hopMs = options.frameHopMs ?? (trace.frames.length > 1 ? trace.frames[1].timeMs - trace.frames[0].timeMs : 5.8);

  const notes: DetectedNote[] = [];
  let current: { pitches: number[]; startMs: number; endMs: number; confidences: number[] } | null = null;

  const flush = () => {
    if (!current) return;
    const duration = current.endMs - current.startMs + hopMs;
    if (duration >= minDurationMs && current.pitches.length >= 2) {
      const sorted = [...current.pitches].sort((a, b) => a - b);
      const medianMidi = sorted[Math.floor(sorted.length / 2)];
      notes.push({
        pitch: Math.round(medianMidi),
        startMs: Math.round(current.startMs),
        durationMs: Math.round(duration),
        confidence:
          current.confidences.reduce((sum, value) => sum + value, 0) / current.confidences.length,
      });
    }
    current = null;
  };

  for (const frame of trace.frames) {
    if (frame.hz === null) {
      flush();
      continue;
    }
    const midi = hzToMidi(frame.hz);
    if (!current) {
      current = { pitches: [midi], startMs: frame.timeMs, endMs: frame.timeMs, confidences: [frame.confidence] };
      continue;
    }
    const referencePitch = current.pitches[current.pitches.length - 1];
    if (Math.abs(midi - referencePitch) > 0.7) {
      flush();
      current = { pitches: [midi], startMs: frame.timeMs, endMs: frame.timeMs, confidences: [frame.confidence] };
    } else {
      current.pitches.push(midi);
      current.endMs = frame.timeMs;
      current.confidences.push(frame.confidence);
    }
  }
  flush();

  return { notes, reliability: trace.voicedRatio * Math.min(1, trace.meanConfidence * 1.4) };
}

/**
 * Energy-based onset detection for percussive material. Compares each hop's RMS
 * against a local moving average; reports onsets in milliseconds.
 */
export function detectOnsets(
  samples: Float32Array,
  sampleRate: number,
  options: { hopMs?: number; threshold?: number; refractoryMs?: number; floor?: number } = {},
): number[] {
  const hopMs = options.hopMs ?? 5;
  const threshold = options.threshold ?? 1.8;
  const refractoryMs = options.refractoryMs ?? 45;
  const floor = options.floor ?? 0.01;
  const hop = Math.max(1, Math.round((hopMs / 1000) * sampleRate));

  const energies: number[] = [];
  for (let offset = 0; offset + hop <= samples.length; offset += hop) {
    let sum = 0;
    for (let i = 0; i < hop; i += 1) sum += samples[offset + i] * samples[offset + i];
    energies.push(Math.sqrt(sum / hop));
  }

  const onsets: number[] = [];
  let lastOnset = -Infinity;
  for (let index = 1; index < energies.length; index += 1) {
    const from = Math.max(0, index - 20);
    const window = energies.slice(from, index);
    const mean = window.reduce((a, b) => a + b, 0) / Math.max(1, window.length);
    const time = index * hopMs;
    if (
      energies[index] > floor &&
      energies[index] > mean * threshold &&
      energies[index] > energies[index - 1] &&
      time - lastOnset >= refractoryMs
    ) {
      onsets.push(Math.round(time));
      lastOnset = time;
    }
  }
  return onsets;
}

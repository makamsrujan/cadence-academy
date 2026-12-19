"use client";

import { useEffect, useRef, useState } from "react";
import type { Chapter } from "@/lib/media/transcript";

type Props = {
  lessonId: string;
  src: string | null;
  captionsSrc?: string | null;
  startSeconds: number;
  chapters: Chapter[];
  transcriptCues: { atSeconds: number; text: string }[];
  videoState: "missing" | "no_provider";
};

function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function LessonPlayer({
  lessonId,
  src,
  captionsSrc,
  startSeconds,
  chapters,
  transcriptCues,
  videoState,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const savedRef = useRef(0);
  const [current, setCurrent] = useState(startSeconds);
  const [rate, setRate] = useState(1);
  const [captions, setCaptions] = useState(true);
  const [resumed, setResumed] = useState(false);

  async function save(position: number) {
    if (!Number.isFinite(position) || Math.abs(position - savedRef.current) < 3) return;
    savedRef.current = position;
    try {
      await fetch("/api/progress", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lessonId, positionSeconds: Math.round(position) }),
        keepalive: true,
      });
    } catch {
      /* progress will be retried on the next tick */
    }
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onLoaded = () => {
      if (startSeconds > 5 && startSeconds < video.duration - 10) {
        video.currentTime = startSeconds;
        setResumed(true);
      }
    };
    const onTime = () => {
      setCurrent(video.currentTime);
      if (Math.floor(video.currentTime) % 10 === 0) void save(video.currentTime);
    };
    const onPause = () => void save(video.currentTime);
    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("pause", onPause);
    return () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("pause", onPause);
      if (video.currentTime > 0) void save(video.currentTime);
    };
  }, [lessonId, startSeconds]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = rate;
  }, [rate]);

  if (!src) {
    return (
      <div className="stack">
        <div className="card flat" style={{ borderStyle: "dashed" }}>
          <div className="row">
            <span className="badge warn">
              {videoState === "no_provider" ? "Playback not configured" : "Video in production"}
            </span>
          </div>
          <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
            {videoState === "no_provider"
              ? "A video asset exists for this lesson, but this deployment has no playback provider configured. Set VIDEO_PROVIDER and its signing key to stream it."
              : "This lesson has no published instructional video yet. Teaching notes and the tutor appear below only where approved material exists; the lesson is never described as a finished AI video lesson."}
          </p>
        </div>
        {transcriptCues.length > 0 && (
          <details className="card">
            <summary className="small" style={{ cursor: "pointer" }}>Lesson transcript</summary>
            <ol className="small" style={{ marginTop: "0.6rem", paddingLeft: "1.1rem" }}>
              {transcriptCues.map((cue) => (
                <li key={`${cue.atSeconds}-${cue.text}`} style={{ marginBottom: "0.35rem" }}>
                  [{clock(cue.atSeconds)}] {cue.text}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    );
  }

  return (
    <div className="stack">
      <div style={{ position: "relative", background: "var(--ink)", borderRadius: 14, overflow: "hidden" }}>
        <video
          ref={videoRef}
          controls
          preload="metadata"
          playsInline
          poster={undefined}
          style={{ width: "100%", display: "block", aspectRatio: "16 / 9" }}
          aria-label="Lesson video"
        >
          <source src={src} />
          {captionsSrc && captions && <track kind="captions" src={captionsSrc} default />}
        </video>
      </div>

      {resumed && (
        <p className="small muted" style={{ margin: 0 }}>
          Resumed at {clock(startSeconds)}. Use replay to start from the beginning.
        </p>
      )}

      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="row small">
          <label className="row" style={{ gap: "0.35rem" }}>
            Speed
            <select value={rate} onChange={(event) => setRate(Number(event.target.value))} aria-label="Playback speed">
              {[0.5, 0.75, 1, 1.25, 1.5].map((value) => (
                <option key={value} value={value}>
                  {value}×
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn small ghost" onClick={() => videoRef.current?.requestFullscreen?.()}>
            Full screen
          </button>
          <button type="button" className="btn small ghost" onClick={() => { const v = videoRef.current; if (v) v.currentTime = 0; }}>
            Replay
          </button>
          {captionsSrc && (
            <label className="row" style={{ gap: "0.35rem" }}>
              <input type="checkbox" checked={captions} onChange={(event) => setCaptions(event.target.checked)} />
              Subtitles
            </label>
          )}
        </div>
        <span className="small muted">{clock(current)}</span>
      </div>

      {chapters.length > 0 && (
        <div className="row small" style={{ flexWrap: "wrap", gap: "0.4rem" }}>
          {chapters.map((chapter) => (
            <button
              key={`${chapter.atSeconds}-${chapter.title}`}
              type="button"
              className="btn small ghost"
              onClick={() => { const v = videoRef.current; if (v) v.currentTime = chapter.atSeconds; }}
            >
              {clock(chapter.atSeconds)} · {chapter.title}
            </button>
          ))}
        </div>
      )}

      {transcriptCues.length > 0 && (
        <details className="card">
          <summary className="small" style={{ cursor: "pointer" }}>Transcript</summary>
          <ol className="small" style={{ marginTop: "0.6rem", paddingLeft: "1.1rem" }}>
            {transcriptCues.map((cue) => (
              <li key={`${cue.atSeconds}-${cue.text}`} style={{ marginBottom: "0.35rem" }}>
                <button
                  type="button"
                  className="linklike"
                  onClick={() => { const v = videoRef.current; if (v) { v.currentTime = cue.atSeconds; void v.play(); } }}
                >
                  [{clock(cue.atSeconds)}] {cue.text}
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

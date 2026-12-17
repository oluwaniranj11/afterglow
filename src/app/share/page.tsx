"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getTrackById, type StudioTrackId } from "@/lib/audio/musicCatalog";
import {
  startStudioSoundtrack,
  type ActiveAudioSession,
} from "@/lib/audio/soundtrackEngine";
import { decodeShareHash, type SharedRecapPayload } from "@/lib/share/shareHelper";

export default function SharedRecapPage() {
  const [payload, setPayload] = useState<SharedRecapPayload | null>(null);
  const [checkedHash, setCheckedHash] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [musicEnabled, setMusicEnabled] = useState(false);

  const audioRef = useRef<ActiveAudioSession | null>(null);

  useEffect(() => {
    const decoded = decodeShareHash(window.location.hash);
    setPayload(decoded);
    setCheckedHash(true);
  }, []);

  useEffect(() => {
    audioRef.current?.stop();
    audioRef.current = null;
    if (!musicEnabled || !payload) return;

    audioRef.current = startStudioSoundtrack({
      trackId: payload.trackId as StudioTrackId,
      durationSec: 120,
      captureStreamOnly: false,
    });

    return () => {
      audioRef.current?.stop();
      audioRef.current = null;
    };
  }, [musicEnabled, payload]);

  useEffect(() => {
    if (!payload || !isPlaying) return;
    const ch = payload.chapters[currentIdx];
    if (!ch) return;

    const durationMs = ch.durationSec * 1000;
    const tickMs = 50;
    const step = (tickMs / durationMs) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          setCurrentIdx((idx) => (idx + 1) % payload.chapters.length);
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [payload, currentIdx, isPlaying]);

  if (!checkedHash) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B0B0D] text-[#F2EFE9]">
        <span className="font-mono-telemetry text-xs text-[#9B978E]">
          Loading shared story…
        </span>
      </main>
    );
  }

  if (!payload) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#0B0B0D] px-6 text-center text-[#F2EFE9]">
        <h1 className="font-serif-editorial text-4xl">Shared Recap Unavailable</h1>
        <p className="mt-3 max-w-md text-sm text-[#9B978E]">
          This recap link appears incomplete or expired. You can create your own year recap
          story and video reel in seconds.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#E8FF47] px-6 py-3 text-xs font-bold uppercase tracking-wider text-[#0B0B0D]"
        >
          Create Your Own Recap
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </main>
    );
  }

  const active = payload.chapters[currentIdx];
  const thumb =
    typeof active?.mediaIdx === "number" ? payload.thumbs[active.mediaIdx] : undefined;
  const track = getTrackById(payload.trackId as StudioTrackId);

  const goTo = (idx: number) => {
    const len = payload.chapters.length;
    setCurrentIdx(((idx % len) + len) % len);
    setProgress(0);
  };

  return (
    <main className="min-h-screen bg-[#0B0B0D] px-4 py-8 text-[#F2EFE9] sm:px-6">
      <div className="mx-auto max-w-[680px]">
        {/* Top Attribution Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-mono-telemetry text-[10px] uppercase tracking-[0.22em] text-[#E8FF47]">
              Afterglow Shared Keepsake · {payload.year}
            </span>
            <h1 className="mt-0.5 font-serif-editorial text-2xl sm:text-3xl">
              {payload.headline}
            </h1>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs text-[#F2EFE9] transition hover:border-[#E8FF47] hover:text-[#E8FF47]"
          >
            Make Yours
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Story Stage */}
        {active && (
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              style={{ backgroundColor: active.bgColor, color: active.inkColor }}
              className="relative overflow-hidden rounded-[2rem] border border-white/15 p-6 shadow-2xl select-none sm:p-8"
            >
              <div className="relative z-20 mb-5 grid grid-cols-6 gap-2">
                {payload.chapters.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    aria-label={`Chapter ${idx + 1}`}
                    onClick={() => goTo(idx)}
                    className="h-1 overflow-hidden rounded-full bg-current/20"
                  >
                    <div
                      className="h-full"
                      style={{
                        backgroundColor: active.accentColor,
                        width:
                          idx < currentIdx
                            ? "100%"
                            : idx === currentIdx
                              ? `${progress}%`
                              : "0%",
                      }}
                    />
                  </button>
                ))}
              </div>

              <div className="relative z-20 mb-5 flex flex-wrap items-center justify-between gap-2 font-mono-telemetry text-[11px] uppercase tracking-wider">
                <span style={{ color: active.accentColor }} className="font-semibold">
                  {active.eyebrow}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMusicEnabled((m) => !m)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-current/20 px-3 py-1 text-[10px]"
                  >
                    {musicEnabled ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    {musicEnabled ? "Sound On" : `Play ${track.title.split("(")[0].trim()}`}
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? "Pause" : "Play"}
                    onClick={() => setIsPlaying((p) => !p)}
                    className="rounded-full border border-current/20 p-1.5"
                  >
                    {isPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="button"
                aria-label="Previous"
                onClick={() => goTo(currentIdx - 1)}
                className="absolute inset-y-20 left-0 z-10 w-1/6 cursor-w-resize"
              />
              <button
                type="button"
                aria-label="Next"
                onClick={() => goTo(currentIdx + 1)}
                className="absolute inset-y-20 right-0 z-10 w-1/6 cursor-e-resize"
              />

              {thumb && (
                <div className="mb-6 flex h-[300px] items-center justify-center rounded-2xl bg-black/15 p-3 sm:h-[380px]">
                  <img
                    src={thumb}
                    alt={active.title}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              )}

              <div className="relative z-20 space-y-4">
                <div>
                  <h2 className="font-serif-editorial text-3xl leading-tight sm:text-4xl">
                    {active.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed opacity-85">
                    {active.narrative}
                  </p>
                </div>

                {active.exchanges && active.exchanges.length > 0 ? (
                  <div className="space-y-2 rounded-2xl border border-current/15 bg-current/[0.04] p-4">
                    {active.exchanges.map((line, i) => (
                      <div key={i} className="text-xs leading-relaxed">
                        <span
                          className="font-semibold"
                          style={{ color: active.accentColor }}
                        >
                          {line.sender}
                        </span>{" "}
                        <span className="font-mono-telemetry text-[10px] opacity-55">
                          ({line.timeLabel})
                        </span>
                        <p className="mt-0.5 opacity-90">&ldquo;{line.text}&rdquo;</p>
                      </div>
                    ))}
                  </div>
                ) : active.quote ? (
                  <div className="rounded-2xl border border-current/15 bg-current/[0.04] p-4">
                    <p className="text-sm italic leading-relaxed opacity-90">
                      &ldquo;{active.quote.text}&rdquo;
                    </p>
                    <p
                      className="mt-2 font-mono-telemetry text-[10px] uppercase"
                      style={{ color: active.accentColor }}
                    >
                      — {active.quote.author} · {active.quote.dateLabel}
                    </p>
                  </div>
                ) : null}

                {active.highlights && active.highlights.length > 0 && (
                  <div className="flex flex-wrap gap-2 border-t border-current/15 pt-3">
                    {active.highlights.map((h, i) => (
                      <span
                        key={i}
                        className="rounded-full border border-current/15 px-3 py-1 font-mono-telemetry text-[10px] opacity-80"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        )}

        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => goTo(currentIdx - 1)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs text-[#F2EFE9]"
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </button>
          <span className="font-mono-telemetry text-xs text-[#9B978E]">
            Moment {currentIdx + 1} of {payload.chapters.length}
          </span>
          <button
            type="button"
            onClick={() => goTo(currentIdx + 1)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs text-[#F2EFE9]"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </main>
  );
}

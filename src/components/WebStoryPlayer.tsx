"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Film,
  Music,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CURATED_SONG_SUGGESTIONS,
  STUDIO_SOUNDTRACKS,
  getTrackById,
  type StudioTrackId,
} from "@/lib/audio/musicCatalog";
import {
  startStudioSoundtrack,
  type ActiveAudioSession,
} from "@/lib/audio/soundtrackEngine";
import type {
  AestheticMode,
  ChapterSlide,
  MediaAsset,
  YearAnalysis,
} from "@/types/recap";

interface WebStoryPlayerProps {
  analysis: YearAnalysis;
  mediaAssets: MediaAsset[];
  selectedTrackId: StudioTrackId;
  onSelectTrack: (trackId: StudioTrackId) => void;
  customAudioUrl: string | null;
  customAudioName: string | null;
  onUploadCustomAudio: (file: File) => void;
  onClearCustomAudio: () => void;
  onOverrideChapterMode: (chapterId: string, mode: AestheticMode) => void;
  onJumpToExport: () => void;
}

export function WebStoryPlayer({
  analysis,
  mediaAssets,
  selectedTrackId,
  onSelectTrack,
  customAudioUrl,
  customAudioName,
  onUploadCustomAudio,
  onClearCustomAudio,
  onOverrideChapterMode,
  onJumpToExport,
}: WebStoryPlayerProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [musicEnabled, setMusicEnabled] = useState(false);

  const audioSessionRef = useRef<ActiveAudioSession | null>(null);
  const customAudioElRef = useRef<HTMLAudioElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const chapters = analysis.chapters;
  const active: ChapterSlide | undefined = chapters[currentIdx];
  const activeTrack = getTrackById(selectedTrackId);

  useEffect(() => {
    setCurrentIdx(0);
    setProgress(0);
  }, [analysis.id]);

  // Live soundtrack playback toggle inside Web Story
  useEffect(() => {
    audioSessionRef.current?.stop();
    audioSessionRef.current = null;
    if (customAudioElRef.current) {
      customAudioElRef.current.pause();
      customAudioElRef.current = null;
    }

    if (!musicEnabled) return;

    if (customAudioUrl) {
      const el = new Audio(customAudioUrl);
      el.loop = true;
      el.volume = 0.78;
      el.play().catch(() => {});
      customAudioElRef.current = el;
    } else {
      audioSessionRef.current = startStudioSoundtrack({
        trackId: selectedTrackId,
        durationSec: 120,
        captureStreamOnly: false,
      });
    }

    return () => {
      audioSessionRef.current?.stop();
      audioSessionRef.current = null;
      if (customAudioElRef.current) {
        customAudioElRef.current.pause();
        customAudioElRef.current = null;
      }
    };
  }, [musicEnabled, selectedTrackId, customAudioUrl]);

  // Auto-advance timer
  useEffect(() => {
    if (!isPlaying || !active) return;

    const durationMs = active.durationSec * 1000;
    const tickMs = 50;
    const step = (tickMs / durationMs) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          setCurrentIdx((idx) => (idx + 1) % chapters.length);
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [isPlaying, active, chapters.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowRight") {
        setCurrentIdx((i) => (i + 1) % chapters.length);
        setProgress(0);
      } else if (e.key === "ArrowLeft") {
        setCurrentIdx((i) => (i - 1 + chapters.length) % chapters.length);
        setProgress(0);
      } else if (e.key === " ") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chapters.length]);

  if (!active) return null;

  const activeMedia = active.mediaIds
    .map((id) => mediaAssets.find((m) => m.id === id))
    .filter((m): m is MediaAsset => Boolean(m));
  const primaryMedia = activeMedia[0];
  const secondaryMedia = activeMedia[1];

  const goTo = (idx: number) => {
    setCurrentIdx(((idx % chapters.length) + chapters.length) % chapters.length);
    setProgress(0);
  };

  return (
    <div className="grid items-start gap-8 lg:grid-cols-12">
      {/* Left: Generous Editorial Story & Scrapbook Spread */}
      <div className="lg:col-span-7">
        <div className="relative mx-auto w-full max-w-[680px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${active.id}-${active.dominantMode}`}
              initial={{ opacity: 0, scale: 0.985, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.99, y: -8 }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              style={{
                backgroundColor: active.bgColor,
                color: active.inkColor,
              }}
              className="relative overflow-hidden rounded-[2rem] border border-white/15 p-6 shadow-2xl select-none sm:p-8"
            >
              {/* Story Progress Bars */}
              <div className="relative z-20 mb-5 grid grid-cols-6 gap-2">
                {chapters.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    aria-label={`Jump to chapter ${idx + 1}`}
                    onClick={() => goTo(idx)}
                    className="h-1 overflow-hidden rounded-full bg-current/20"
                  >
                    <div
                      className="h-full transition-[width] duration-75"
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

              {/* Clean Top Human Bar (No technical jargon) */}
              <div className="relative z-20 mb-5 flex flex-wrap items-center justify-between gap-2 font-mono-telemetry text-[11px] uppercase tracking-wider">
                <span style={{ color: active.accentColor }} className="font-semibold">
                  {active.eyebrow}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMusicEnabled((m) => !m)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-current/20 px-3 py-1 text-[10px] transition hover:border-current/50"
                  >
                    {musicEnabled ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    {musicEnabled ? "Sound On" : "Play Music"}
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? "Pause story" : "Play story"}
                    onClick={() => setIsPlaying((p) => !p)}
                    className="rounded-full border border-current/20 p-1.5 transition hover:border-current/50"
                  >
                    {isPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Tap Zones for Previous / Next */}
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => goTo(currentIdx - 1)}
                className="absolute inset-y-20 left-0 z-10 w-1/6 cursor-w-resize"
              />
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => goTo(currentIdx + 1)}
                className="absolute inset-y-20 right-0 z-10 w-1/6 cursor-e-resize"
              />

              {/* Generous, Uncropped Media Stage */}
              <div className="relative mb-6">
                {active.dominantMode === "scrapbook" && (
                  <div className="relative mx-auto w-full bg-white p-3.5 pb-6 shadow-xl sm:p-4">
                    <div className="mx-auto -mt-6 mb-3 h-4 w-24 bg-[#DAC6A5]/85" />
                    <div
                      className={`grid gap-3 ${
                        secondaryMedia ? "sm:grid-cols-12" : "grid-cols-1"
                      }`}
                    >
                      <div
                        className={`flex h-[320px] items-center justify-center bg-[#EFE8DC] p-2 sm:h-[400px] ${
                          secondaryMedia ? "sm:col-span-8" : ""
                        }`}
                      >
                        {primaryMedia ? (
                          primaryMedia.kind === "video" ? (
                            <video
                              src={primaryMedia.url}
                              autoPlay
                              muted
                              loop
                              playsInline
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <motion.img
                              src={primaryMedia.url}
                              alt={primaryMedia.name}
                              initial={{ scale: 0.97, opacity: 0.85 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                              className="max-h-full max-w-full object-contain"
                            />
                          )
                        ) : (
                          <div
                            className="h-full w-full"
                            style={{
                              background: `linear-gradient(135deg, ${active.accentColor}, #EADBC8)`,
                            }}
                          />
                        )}
                      </div>

                      {secondaryMedia && (
                        <div className="flex h-[200px] items-center justify-center bg-[#EFE8DC] p-2 sm:col-span-4 sm:h-[400px]">
                          {secondaryMedia.kind === "video" ? (
                            <video
                              src={secondaryMedia.url}
                              autoPlay
                              muted
                              loop
                              playsInline
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <img
                              src={secondaryMedia.url}
                              alt={secondaryMedia.name}
                              className="max-h-full max-w-full object-contain"
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#574D43]">
                      <span className="font-serif-editorial text-sm italic">
                        {active.dateLabel || active.eyebrow}
                      </span>
                      <span className="font-mono-telemetry text-[10px] uppercase opacity-70">
                        {customAudioName || activeTrack.title}
                      </span>
                    </div>
                  </div>
                )}

                {active.dominantMode === "kinetic" && (
                  <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#15171D]">
                    <div className="relative flex h-[320px] items-center justify-center bg-[#0F1015] p-3 sm:h-[400px]">
                      {primaryMedia ? (
                        primaryMedia.kind === "video" ? (
                          <video
                            src={primaryMedia.url}
                            autoPlay
                            muted
                            loop
                            playsInline
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <motion.img
                            src={primaryMedia.url}
                            alt={primaryMedia.name}
                            initial={{ scale: 0.97, opacity: 0.85 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                            className="max-h-full max-w-full object-contain"
                          />
                        )
                      ) : (
                        <div
                          className="h-full w-full"
                          style={{
                            background: `radial-gradient(circle at top right, ${active.accentColor}, #14151A)`,
                          }}
                        />
                      )}
                    </div>
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                      style={{ backgroundColor: active.accentColor }}
                      className="h-1.5 origin-left"
                    />
                  </div>
                )}

                {active.dominantMode === "cinema" && (
                  <div className="relative rounded-xl bg-black p-3">
                    <div className="relative flex h-[320px] items-center justify-center border-y border-[#D4A359]/40 bg-black p-2 sm:h-[390px]">
                      {primaryMedia ? (
                        primaryMedia.kind === "video" ? (
                          <video
                            src={primaryMedia.url}
                            autoPlay
                            muted
                            loop
                            playsInline
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <motion.img
                            src={primaryMedia.url}
                            alt={primaryMedia.name}
                            initial={{ scale: 0.97, opacity: 0.8 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                            className="max-h-full max-w-full object-contain"
                          />
                        )
                      ) : (
                        <div className="h-full w-full bg-gradient-to-b from-[#1F2736] to-[#08090C]" />
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Rich Conversation Story & Details */}
              <div className="relative z-20 space-y-4">
                <div>
                  <h3
                    className={`text-3xl leading-[1.08] sm:text-4xl ${
                      active.dominantMode === "kinetic"
                        ? "font-display font-extrabold uppercase tracking-tight"
                        : "font-serif-editorial"
                    }`}
                  >
                    {active.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed opacity-85">{active.narrative}</p>
                </div>

                {/* Real Multi-Line Conversation Moment */}
                {active.exchanges && active.exchanges.length > 0 ? (
                  <div className="space-y-2 rounded-2xl border border-current/15 bg-current/[0.04] p-4">
                    <div
                      className="font-mono-telemetry text-[10px] uppercase tracking-widest"
                      style={{ color: active.accentColor }}
                    >
                      From that conversation · {active.dateLabel}
                    </div>
                    <div className="space-y-2.5">
                      {active.exchanges.map((line, i) => (
                        <div key={i} className="text-xs leading-relaxed">
                          <span
                            className="font-semibold"
                            style={{ color: active.accentColor }}
                          >
                            {line.sender}
                          </span>{" "}
                          <span className="opacity-55 font-mono-telemetry text-[10px]">
                            ({line.timeLabel})
                          </span>
                          <p className="mt-0.5 opacity-90">&ldquo;{line.text}&rdquo;</p>
                        </div>
                      ))}
                    </div>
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
                      {active.quote.timeLabel ? ` · ${active.quote.timeLabel}` : ""}
                    </p>
                  </div>
                ) : null}

                {/* Human Story Highlights */}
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

          {/* Under-player Prev/Next Controls */}
          <div className="mt-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => goTo(currentIdx - 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs text-[#F2EFE9] transition hover:border-white/35"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>
            <span className="font-mono-telemetry text-xs text-[#9B978E]">
              Moment {currentIdx + 1} of {chapters.length}
            </span>
            <button
              type="button"
              onClick={() => goTo(currentIdx + 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs text-[#F2EFE9] transition hover:border-white/35"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Story Director + Soundtrack Selector + Savy Henry & Mood-Matched Playlist */}
      <div className="space-y-6 lg:col-span-5">
        {/* Chapter Style & Navigator */}
        <div className="rounded-3xl border border-white/10 bg-[#131418] p-6">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-mono-telemetry text-[11px] uppercase tracking-widest text-[#9B978E]">
                Story Moments · Page {currentIdx + 1}
              </span>
              <h3 className="mt-1 font-serif-editorial text-2xl">{active.title}</h3>
            </div>
            <SlidersHorizontal className="h-5 w-5 text-[#9B978E]" />
          </div>

          <div className="mt-4">
            <span className="font-mono-telemetry text-[10px] uppercase tracking-wider text-[#9B978E]">
              Page Look
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["scrapbook", "kinetic", "cinema"] as AestheticMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onOverrideChapterMode(active.id, mode)}
                  className={`rounded-xl border px-3 py-2 font-mono-telemetry text-xs uppercase transition ${
                    active.dominantMode === mode
                      ? "border-[#E8FF47] bg-[#E8FF47]/15 text-[#E8FF47]"
                      : "border-white/10 bg-white/[0.02] text-[#9B978E] hover:border-white/25 hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-1.5">
            {chapters.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => goTo(idx)}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-left transition ${
                  idx === currentIdx
                    ? "border-white/30 bg-white/[0.07]"
                    : "border-white/8 bg-transparent hover:border-white/20"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate font-mono-telemetry text-[10px] text-[#9B978E]">
                    {ch.eyebrow}
                  </div>
                  <div className="truncate text-xs font-medium text-[#F2EFE9]">
                    {ch.title}
                  </div>
                </div>
                <span
                  className="shrink-0 rounded-full px-2 py-0.5 font-mono-telemetry text-[9px] uppercase"
                  style={{
                    backgroundColor: `${ch.accentColor}20`,
                    color: ch.accentColor,
                  }}
                >
                  {ch.dominantMode}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Soundtrack & Song Matchmaker */}
        <div className="rounded-3xl border border-white/10 bg-[#131418] p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-[#E8FF47]" />
              <span className="font-mono-telemetry text-[11px] uppercase tracking-wider text-[#E8FF47]">
                Soundtrack &amp; Mood Songs
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMusicEnabled((m) => !m)}
              className="rounded-full border border-white/15 px-3 py-1 font-mono-telemetry text-[10px] text-white hover:border-[#E8FF47]"
            >
              {musicEnabled ? "Stop Preview" : "Listen Now"}
            </button>
          </div>

          {/* Built-in Playable Mood Arrangements */}
          <div className="mt-4 space-y-2">
            {STUDIO_SOUNDTRACKS.map((track) => {
              const selected = !customAudioUrl && selectedTrackId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    onClearCustomAudio();
                    onSelectTrack(track.id);
                    setMusicEnabled(true);
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selected
                      ? "border-[#E8FF47] bg-[#E8FF47]/10"
                      : "border-white/10 bg-white/[0.02] hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F2EFE9]">
                      {track.title}
                    </span>
                    <span className="font-mono-telemetry text-[10px] text-[#D4A359]">
                      {track.bpm} BPM
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#9B978E]">
                    {track.inspiredBy} · {track.vibeTag}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Upload Own Song (.mp3 / .m4a / .wav) */}
          <div className="mt-4 rounded-xl border border-dashed border-white/20 p-3.5">
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.wav,.ogg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  onUploadCustomAudio(f);
                  setMusicEnabled(true);
                }
                e.target.value = "";
              }}
            />
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#F2EFE9]">
                  <Music className="h-3.5 w-3.5 text-[#C86D4A]" />
                  {customAudioName ? (
                    <span className="truncate text-[#E8FF47]">{customAudioName}</span>
                  ) : (
                    <span>Use Your Own Song (.mp3 / .m4a / .wav)</span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-[#9B978E]">
                  Drop e.g. Savy Henry – The Best Part directly into your story &amp; video.
                </p>
              </div>
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="shrink-0 rounded-full border border-white/20 px-3 py-1.5 font-mono-telemetry text-[10px] uppercase text-white hover:border-[#E8FF47]"
              >
                {customAudioName ? "Change" : "Upload Song"}
              </button>
            </div>
          </div>

          {/* Curated Song Pairings (Savy Henry & Similar Mood Matches) */}
          <div className="mt-5 border-t border-white/10 pt-4">
            <span className="font-mono-telemetry text-[10px] uppercase tracking-wider text-[#9B978E]">
              Songs That Match This Year&apos;s Mood (Savy Henry &amp; Similar)
            </span>
            <div className="mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-1">
              {CURATED_SONG_SUGGESTIONS.map((song) => (
                <div
                  key={`${song.artist}-${song.title}`}
                  className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F2EFE9]">
                      {song.title} — <span className="text-[#D4A359]">{song.artist}</span>
                    </span>
                    <span className="shrink-0 font-mono-telemetry text-[9px] text-[#9B978E]">
                      {song.bpmLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#9B978E]">{song.vibeNote}</p>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onJumpToExport}
            className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-full bg-[#E8FF47] px-6 py-3.5 text-sm font-bold text-[#0B0B0D] transition hover:brightness-95"
          >
            <Film className="h-4 w-4" />
            Render &amp; Download Video Reel
          </button>
        </div>
      </div>
    </div>
  );
}

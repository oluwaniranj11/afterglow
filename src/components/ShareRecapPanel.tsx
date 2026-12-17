"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Film,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Send,
  Share2,
} from "lucide-react";
import type { StudioTrackId } from "@/lib/audio/musicCatalog";
import {
  buildDmMessage,
  buildShareUrl,
  dataUrlToBlob,
  shareFileOrLinkNatively,
} from "@/lib/share/shareHelper";
import { renderPosterPng, type RenderedReelResult } from "@/lib/video/reelRenderer";
import type { MediaAsset, YearAnalysis } from "@/types/recap";

interface ShareRecapPanelProps {
  analysis: YearAnalysis;
  mediaAssets: MediaAsset[];
  trackId: StudioTrackId;
  renderedReel: RenderedReelResult | null;
  posterUrl: string | null;
  onPosterGenerated: (url: string) => void;
  onRequestRenderReel: () => void;
  isRenderingReel: boolean;
}

export function ShareRecapPanel({
  analysis,
  mediaAssets,
  trackId,
  renderedReel,
  posterUrl,
  onPosterGenerated,
  onRequestRenderReel,
  isRenderingReel,
}: ShareRecapPanelProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const ensureShareUrl = async () => {
    return buildShareUrl({ analysis, mediaAssets, trackId });
  };

  const handleCopyDm = async () => {
    setBusyAction("copy");
    try {
      const url = await ensureShareUrl();
      const dmText = buildDmMessage(analysis, url);
      await navigator.clipboard.writeText(dmText);
      setCopiedLink(true);
      setStatusNote("Copied recap link & DM message to clipboard.");
      setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      setStatusNote("Could not access clipboard—try using one of the direct share buttons.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDirectDmPlatform = async (
    platform: "whatsapp" | "telegram" | "x" | "facebook"
  ) => {
    setBusyAction(platform);
    try {
      const url = await ensureShareUrl();
      const text = buildDmMessage(analysis, url);
      let target = "";
      if (platform === "whatsapp") {
        target = `https://wa.me/?text=${encodeURIComponent(text)}`;
      } else if (platform === "telegram") {
        target = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(
          `My ${analysis.year} recap: "${analysis.headline}"`
        )}`;
      } else if (platform === "x") {
        target = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
      } else {
        target = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
      }
      window.open(target, "_blank", "noopener,noreferrer");
      setStatusNote(`Opened ${platform.toUpperCase()} share window.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareVideoToStatusOrDm = async () => {
    if (!renderedReel) {
      onRequestRenderReel();
      setStatusNote("Rendering your video reel first—once complete, tap Share Video again.");
      return;
    }

    setBusyAction("video");
    try {
      const res = await shareFileOrLinkNatively({
        blob: renderedReel.blob,
        filename: `afterglow-${analysis.year}-reel.${renderedReel.extension}`,
        title: analysis.headline,
        text: `My ${analysis.year} recap — ${analysis.headline}`,
      });

      if (res.shared) {
        setStatusNote("Shared video reel via device share sheet.");
      } else {
        // Fallback: trigger clean download for desktop WhatsApp Web / IG upload
        const a = document.createElement("a");
        a.href = renderedReel.url;
        a.download = `afterglow-${analysis.year}-reel.${renderedReel.extension}`;
        a.click();
        setStatusNote(
          `${res.reason || "Desktop browser fallback:"} Downloaded your video reel so you can drop it straight into WhatsApp Status, Instagram Story, or any DM.`
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSharePosterToStatusOrDm = async () => {
    setBusyAction("poster");
    try {
      let currentPoster = posterUrl;
      if (!currentPoster) {
        currentPoster = await renderPosterPng(analysis, mediaAssets);
        if (currentPoster) onPosterGenerated(currentPoster);
      }
      if (!currentPoster) {
        setStatusNote("Could not prepare poster image.");
        return;
      }

      const blob = dataUrlToBlob(currentPoster);
      const res = await shareFileOrLinkNatively({
        blob,
        filename: `afterglow-${analysis.year}-status.png`,
        title: analysis.headline,
        text: `My ${analysis.year} recap — ${analysis.headline}`,
      });

      if (res.shared) {
        setStatusNote("Shared keepsake card via device share sheet.");
      } else {
        const a = document.createElement("a");
        a.href = currentPoster;
        a.download = `afterglow-${analysis.year}-status.png`;
        a.click();
        setStatusNote(
          "Saved your Keepsake Poster PNG—ready to post directly to WhatsApp Status, Instagram Story, or any DM."
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeStoryLinkShare = async () => {
    setBusyAction("link-native");
    try {
      const url = await ensureShareUrl();
      const res = await shareFileOrLinkNatively({
        title: analysis.headline,
        text: `My ${analysis.year} recap — "${analysis.headline}"`,
        url,
      });
      if (res.shared) {
        setStatusNote("Shared interactive story link.");
      } else {
        await navigator.clipboard.writeText(buildDmMessage(analysis, url));
        setCopiedLink(true);
        setStatusNote(
          "Copied your interactive recap link so you can paste it into any DM or Status."
        );
        setTimeout(() => setCopiedLink(false), 2600);
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="rounded-3xl border border-[#E8FF47]/25 bg-[#14151B] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-mono-telemetry text-[11px] uppercase tracking-widest text-[#E8FF47]">
            <Share2 className="h-3.5 w-3.5" />
            Share Directly to DM or Status
          </div>
          <p className="mt-1 text-xs text-[#9B978E]">
            Send your video reel or keepsake poster straight to WhatsApp Status, Instagram
            Stories, or drop an interactive story link in any DM.
          </p>
        </div>
      </div>

      {/* Primary Status / Story Media Share Actions */}
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          disabled={busyAction !== null || isRenderingReel}
          onClick={handleShareVideoToStatusOrDm}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#E8FF47] px-4 py-3 text-xs font-bold text-[#0B0B0D] transition hover:brightness-95 disabled:opacity-60"
        >
          {busyAction === "video" || isRenderingReel ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Film className="h-4 w-4" />
          )}
          {renderedReel ? "Share Video to Status / DM" : "Render & Share Video"}
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleSharePosterToStatusOrDm}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] px-4 py-3 text-xs font-semibold text-[#F2EFE9] transition hover:border-[#E8FF47]/60"
        >
          {busyAction === "poster" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ImageIcon className="h-4 w-4 text-[#D4A359]" />
          )}
          Share Poster to Status / DM
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleNativeStoryLinkShare}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] px-4 py-3 text-xs font-semibold text-[#F2EFE9] transition hover:border-[#E8FF47]/60"
        >
          <Send className="h-4 w-4 text-[#C86D4A]" />
          Share Story Link (IG / Snap / More)
        </button>
      </div>

      {/* Direct DM Platform Links */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
        <span className="mr-1 font-mono-telemetry text-[10px] uppercase tracking-wider text-[#9B978E]">
          Quick DM:
        </span>
        <button
          type="button"
          onClick={() => handleDirectDmPlatform("whatsapp")}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-[#F2EFE9] transition hover:border-emerald-400/60 hover:text-emerald-300"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp DM
        </button>
        <button
          type="button"
          onClick={() => handleDirectDmPlatform("telegram")}
          className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-[#F2EFE9] transition hover:border-sky-400/60 hover:text-sky-300"
        >
          Telegram
        </button>
        <button
          type="button"
          onClick={() => handleDirectDmPlatform("x")}
          className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-[#F2EFE9] transition hover:border-white/40"
        >
          X / Twitter
        </button>
        <button
          type="button"
          onClick={() => handleDirectDmPlatform("facebook")}
          className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-[#F2EFE9] transition hover:border-blue-400/60 hover:text-blue-300"
        >
          Facebook
        </button>
        <button
          type="button"
          onClick={handleCopyDm}
          className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-4 py-1.5 font-mono-telemetry text-[11px] text-[#E8FF47] transition hover:border-[#E8FF47]"
        >
          {copiedLink ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied DM &amp; Link
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Link for Any DM
            </>
          )}
        </button>
      </div>

      {statusNote && (
        <p className="mt-3 font-mono-telemetry text-[11px] text-[#D4A359]">{statusNote}</p>
      )}
    </div>
  );
}

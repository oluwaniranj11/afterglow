import { z } from "zod";
import type { StudioTrackId } from "@/lib/audio/musicCatalog";
import { sanitizeText } from "@/lib/security";
import type { MediaAsset, YearAnalysis } from "@/types/recap";

const SafeDataImageSchema = z
  .string()
  .max(45_000)
  .regex(/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/);

export const SharedChapterSchema = z.object({
  id: z.string().max(48),
  index: z.number().int().min(0).max(12),
  eyebrow: z.string().max(120),
  dateLabel: z.string().max(64).optional(),
  title: z.string().max(140),
  narrative: z.string().max(500),
  highlights: z.array(z.string().max(100)).max(4).optional(),
  quote: z
    .object({
      text: z.string().max(260),
      author: z.string().max(80),
      platform: z.enum(["whatsapp", "instagram", "facebook", "messages"]),
      dateLabel: z.string().max(64),
      timeLabel: z.string().max(32).optional(),
    })
    .optional(),
  exchanges: z
    .array(
      z.object({
        sender: z.string().max(80),
        text: z.string().max(240),
        timeLabel: z.string().max(32),
      })
    )
    .max(4)
    .optional(),
  dominantMode: z.enum(["scrapbook", "kinetic", "cinema"]),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  bgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  inkColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  mediaIdx: z.number().int().min(0).max(5).optional(),
  durationSec: z.number().min(2).max(10),
});

export const SharedRecapPayloadSchema = z.object({
  v: z.literal(1),
  year: z.number().int().min(2000).max(2035),
  headline: z.string().max(140),
  subheadline: z.string().max(200),
  archetype: z.string().max(100),
  archetypeSummary: z.string().max(450),
  trackId: z.string().max(48),
  thumbs: z.array(SafeDataImageSchema).max(4),
  chapters: z.array(SharedChapterSchema).min(1).max(8),
});

export type SharedRecapPayload = z.infer<typeof SharedRecapPayloadSchema>;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(token: string): Uint8Array {
  const padded = token.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressThumbnail(asset: MediaAsset): Promise<string | null> {
  const src = asset.thumbnailUrl || (asset.kind === "image" ? asset.url : "");
  if (!src) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const maxDim = 260;
      const w = img.naturalWidth || 260;
      const h = img.naturalHeight || 260;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.56);
      resolve(dataUrl.length <= 44_000 ? dataUrl : null);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function buildShareUrl(params: {
  analysis: YearAnalysis;
  mediaAssets: MediaAsset[];
  trackId: StudioTrackId;
}): Promise<string> {
  const { analysis, mediaAssets, trackId } = params;

  const candidateAssets = mediaAssets.slice(0, 4);
  const compressed = await Promise.all(candidateAssets.map(compressThumbnail));
  const thumbs = compressed.filter((t): t is string => Boolean(t));

  const payload: SharedRecapPayload = {
    v: 1,
    year: analysis.year,
    headline: sanitizeText(analysis.headline, 130),
    subheadline: sanitizeText(analysis.subheadline, 180),
    archetype: sanitizeText(analysis.archetype, 90),
    archetypeSummary: sanitizeText(analysis.archetypeSummary, 400),
    trackId,
    thumbs,
    chapters: analysis.chapters.slice(0, 6).map((ch, idx) => ({
      id: ch.id,
      index: ch.index,
      eyebrow: sanitizeText(ch.eyebrow, 110),
      dateLabel: ch.dateLabel ? sanitizeText(ch.dateLabel, 60) : undefined,
      title: sanitizeText(ch.title, 130),
      narrative: sanitizeText(ch.narrative, 450),
      highlights: ch.highlights?.slice(0, 3).map((h) => sanitizeText(h, 90)),
      quote: ch.quote
        ? {
            text: sanitizeText(ch.quote.text, 240),
            author: sanitizeText(ch.quote.author, 70),
            platform: ch.quote.platform,
            dateLabel: sanitizeText(ch.quote.dateLabel, 60),
            timeLabel: ch.quote.timeLabel
              ? sanitizeText(ch.quote.timeLabel, 30)
              : undefined,
          }
        : undefined,
      exchanges: ch.exchanges?.slice(0, 3).map((ex) => ({
        sender: sanitizeText(ex.sender, 70),
        text: sanitizeText(ex.text, 220),
        timeLabel: sanitizeText(ex.timeLabel, 30),
      })),
      dominantMode: ch.dominantMode,
      accentColor: ch.accentColor,
      bgColor: ch.bgColor,
      inkColor: ch.inkColor,
      mediaIdx: thumbs.length > 0 ? idx % thumbs.length : undefined,
      durationSec: ch.durationSec,
    })),
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const token = toBase64Url(jsonBytes);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/share#data=${token}`;
}

export function decodeShareHash(hash: string): SharedRecapPayload | null {
  try {
    if (!hash) return null;
    const raw = hash.replace(/^#/, "");
    const match = raw.match(/(?:^|&)data=([A-Za-z0-9_-]+)/);
    const token = match?.[1];
    if (!token || token.length > 180_000) return null;

    const jsonStr = new TextDecoder().decode(fromBase64Url(token));
    const parsed = JSON.parse(jsonStr);
    const checked = SharedRecapPayloadSchema.safeParse(parsed);
    return checked.success ? checked.data : null;
  } catch {
    return null;
  }
}

export function buildDmMessage(analysis: YearAnalysis, shareUrl: string): string {
  return `Here's my ${analysis.year} recap — "${analysis.headline}". Watch the story here: ${shareUrl}`;
}

export async function shareFileOrLinkNatively(params: {
  blob?: Blob;
  filename?: string;
  title: string;
  text: string;
  url?: string;
}): Promise<{ shared: boolean; reason?: string }> {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    return {
      shared: false,
      reason: "Native share sheet is not supported in this desktop browser.",
    };
  }

  try {
    if (params.blob && params.filename) {
      const file = new File([params.blob], params.filename, {
        type: params.blob.type || "application/octet-stream",
      });

      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: params.title,
          text: params.text,
        });
        return { shared: true };
      }
    }

    await navigator.share({
      title: params.title,
      text: params.text,
      url: params.url,
    });
    return { shared: true };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { shared: false, reason: "Share cancelled." };
    }
    return {
      shared: false,
      reason:
        err instanceof Error
          ? err.message
          : "Could not open the device share sheet.",
    };
  }
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(",");
  const mimeMatch = header.match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const bin = atob(b64 || "");
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return new Blob([arr], { type: mime });
}

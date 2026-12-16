import type { AestheticMode, MediaAsset, MediaOrientation } from "@/types/recap";
import { sanitizeFilename } from "@/lib/security";

function detectOrientation(width: number, height: number): MediaOrientation {
  if (!width || !height) return "portrait";
  if (width > height) return "landscape";
  if (height > width) return "portrait";
  return "square";
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function classifyVisualMood(r: number, g: number, b: number): AestheticMode {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lum = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lum - 1));

  if (lum < 0.36) return "cinema"; // Low-key, moody lighting
  if (sat > 0.48) return "kinetic"; // Vivid, punchy, high-energy color
  return "scrapbook"; // Warm/soft editorial tones
}

function sampleCanvasColors(canvas: HTMLCanvasElement): {
  dominantColor: string;
  palette: string[];
  moodTag: AestheticMode;
} {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      dominantColor: "#C87D55",
      palette: ["#C87D55", "#1F2421", "#F2E9DF"],
      moodTag: "scrapbook",
    };
  }

  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  const swatches: Array<{ r: number; g: number; b: number }> = [];
  const step = Math.max(4, Math.floor(data.length / 4 / 120)) * 4;

  for (let i = 0; i < data.length; i += step) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 128) continue;
    rSum += r;
    gSum += g;
    bSum += b;
    count++;
    if (swatches.length < 3 && (r + g + b > 60 && r + g + b < 720)) {
      swatches.push({ r, g, b });
    }
  }

  if (count === 0) {
    return {
      dominantColor: "#C87D55",
      palette: ["#C87D55", "#18181B", "#EFECE6"],
      moodTag: "scrapbook",
    };
  }

  const avgR = rSum / count;
  const avgG = gSum / count;
  const avgB = bSum / count;
  const dominantColor = rgbToHex(avgR, avgG, avgB);
  const palette = [
    dominantColor,
    ...swatches.map((s) => rgbToHex(s.r, s.g, s.b)),
  ].slice(0, 4);

  return {
    dominantColor,
    palette,
    moodTag: classifyVisualMood(avgR, avgG, avgB),
  };
}

export async function inspectImageFile(file: File): Promise<MediaAsset> {
  const url = URL.createObjectURL(file);

  const analysis = await new Promise<{
    width: number;
    height: number;
    dominantColor: string;
    palette: string[];
    moodTag: AestheticMode;
  }>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 48;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, 48, 48);
      }
      const colors = sampleCanvasColors(canvas);
      resolve({
        width: img.naturalWidth || 720,
        height: img.naturalHeight || 960,
        ...colors,
      });
    };
    img.onerror = () => {
      resolve({
        width: 720,
        height: 960,
        dominantColor: "#C87D55",
        palette: ["#C87D55", "#1F2421", "#F2E9DF"],
        moodTag: "scrapbook",
      });
    };
    img.src = url;
  });

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: "image",
    name: sanitizeFilename(file.name),
    mimeType: file.type || "image/jpeg",
    sizeBytes: file.size,
    width: analysis.width,
    height: analysis.height,
    orientation: detectOrientation(analysis.width, analysis.height),
    url,
    thumbnailUrl: url,
    dominantColor: analysis.dominantColor,
    palette: analysis.palette,
    timestamp: file.lastModified || Date.now(),
    moodTag: analysis.moodTag,
  };
}

export async function inspectVideoFile(file: File): Promise<MediaAsset> {
  const url = URL.createObjectURL(file);

  const meta = await new Promise<{
    durationSec: number;
    width: number;
    height: number;
    thumbnailUrl?: string;
    dominantColor: string;
    palette: string[];
    moodTag: AestheticMode;
  }>((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (
      durationSec: number,
      width: number,
      height: number,
      thumbnailUrl?: string,
      colors?: { dominantColor: string; palette: string[]; moodTag: AestheticMode }
    ) => {
      if (settled) return;
      settled = true;
      resolve({
        durationSec,
        width,
        height,
        thumbnailUrl,
        dominantColor: colors?.dominantColor ?? "#263238",
        palette: colors?.palette ?? ["#263238", "#E07A5F", "#F4F1DE"],
        moodTag: colors?.moodTag ?? "cinema",
      });
    };

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 10;
      const seekTarget = Math.min(dur * 0.25, 1.5);
      try {
        video.currentTime = seekTarget;
      } catch {
        finish(dur, video.videoWidth || 1280, video.videoHeight || 720);
      }
    };

    video.onseeked = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 10;
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 240;
        canvas.height = Math.max(
          135,
          Math.round((vh / Math.max(1, vw)) * 240)
        );
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const thumb = canvas.toDataURL("image/jpeg", 0.72);
          const colors = sampleCanvasColors(canvas);
          finish(dur, vw, vh, thumb, colors);
          return;
        }
      } catch {
        // Fallback if canvas capture fails
      }
      finish(dur, vw, vh);
    };

    video.onerror = () => finish(0, 1280, 720);
    setTimeout(
      () =>
        finish(
          Number.isFinite(video.duration) ? video.duration : 0,
          video.videoWidth || 1280,
          video.videoHeight || 720
        ),
      4000
    );
    video.src = url;
  });

  return {
    id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: "video",
    name: sanitizeFilename(file.name),
    mimeType: file.type || "video/mp4",
    sizeBytes: file.size,
    width: meta.width,
    height: meta.height,
    orientation: detectOrientation(meta.width, meta.height),
    durationSec: meta.durationSec,
    url,
    thumbnailUrl: meta.thumbnailUrl,
    dominantColor: meta.dominantColor,
    palette: meta.palette,
    timestamp: file.lastModified || Date.now(),
    moodTag: meta.moodTag,
    trimStartSec: 0,
    trimEndSec: Math.min(meta.durationSec, 120),
  };
}

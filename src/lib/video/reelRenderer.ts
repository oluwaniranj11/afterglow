import type {
  AestheticMode,
  ChapterSlide,
  MediaAsset,
  ReelOrientation,
  TierPlan,
  YearAnalysis,
} from "@/types/recap";
import { TIER_LIMITS } from "@/types/recap";

export interface RenderedReelResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: "mp4" | "webm";
  durationSec: number;
  width: number;
  height: number;
  orientation: ReelOrientation;
}

export interface OrientationPolicy {
  portraitAllowed: boolean;
  landscapeAllowed: boolean;
  recommended: ReelOrientation;
  landscapeCount: number;
  portraitCount: number;
  squareCount: number;
  blockReason?: string;
}

export function getAllowedReelOrientations(
  mediaAssets: MediaAsset[]
): OrientationPolicy {
  let landscapeCount = 0;
  let portraitCount = 0;
  let squareCount = 0;

  for (const m of mediaAssets) {
    if (m.orientation === "landscape") landscapeCount++;
    else if (m.orientation === "portrait") portraitCount++;
    else squareCount++;
  }

  // Landscape videos support both portrait & landscape uncropped.
  // Portrait videos are strictly restricted to portrait-only media (no landscape items).
  const portraitAllowed = landscapeCount === 0;
  const recommended: ReelOrientation =
    landscapeCount > 0 ? "landscape" : portraitCount > 0 ? "portrait" : "landscape";

  return {
    portraitAllowed,
    landscapeAllowed: true,
    recommended,
    landscapeCount,
    portraitCount,
    squareCount,
    blockReason: portraitAllowed
      ? undefined
      : `Portrait video is disabled because your upload includes ${landscapeCount} landscape item${
          landscapeCount === 1 ? "" : "s"
        }. Landscape video (16:9) supports both portrait & landscape items with zero cropping.`,
  };
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Draws the entire image or video frame completely uncropped (`contain`)
 * inside (dx, dy, dw, dh), returning the exact rendered bounds.
 */
function drawContainMedia(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  scaleFactor = 1
): { ox: number; oy: number; drawW: number; drawH: number } {
  const sw =
    source instanceof HTMLVideoElement ? source.videoWidth || 720 : source.naturalWidth || 720;
  const sh =
    source instanceof HTMLVideoElement ? source.videoHeight || 960 : source.naturalHeight || 960;

  if (!sw || !sh) {
    return { ox: dx, oy: dy, drawW: dw, drawH: dh };
  }

  const clampedScale = Math.min(1, Math.max(0.85, scaleFactor));
  const fitScale = Math.min(dw / sw, dh / sh) * clampedScale;
  const drawW = sw * fitScale;
  const drawH = sh * fitScale;
  const ox = dx + (dw - drawW) / 2;
  const oy = dy + (dh - drawH) / 2;

  ctx.drawImage(source, 0, 0, sw, sh, ox, oy, drawW, drawH);
  return { ox, oy, drawW, drawH };
}

function drawFilmGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number,
  seed: number
) {
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  for (let i = 0; i < 110; i++) {
    const x = ((seed * 9301 + i * 49297) % 233280) / 233280;
    const y = ((seed * 4231 + i * 19753) % 233280) / 233280;
    ctx.fillRect(x * width, y * height, 2, 2);
  }
  ctx.restore();
}

async function loadMediaElements(
  assets: MediaAsset[]
): Promise<Map<string, HTMLImageElement | HTMLVideoElement>> {
  const map = new Map<string, HTMLImageElement | HTMLVideoElement>();

  await Promise.all(
    assets.map(
      (asset) =>
        new Promise<void>((resolve) => {
          if (asset.kind === "image") {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              map.set(asset.id, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = asset.url;
          } else {
            const vid = document.createElement("video");
            vid.crossOrigin = "anonymous";
            vid.muted = true;
            vid.playsInline = true;
            vid.loop = true;
            vid.onloadeddata = () => {
              map.set(asset.id, vid);
              resolve();
            };
            vid.onerror = () => resolve();
            setTimeout(() => resolve(), 3500);
            vid.src = asset.url;
          }
        })
    )
  );

  return map;
}

function createProceduralSoundtrack(
  mood: AestheticMode,
  durationSec: number
): {
  stream: MediaStream;
  stop: () => void;
} | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 1.2);
    master.gain.setValueAtTime(
      0.18,
      Math.max(ctx.currentTime + 1.3, ctx.currentTime + durationSec - 1.4)
    );
    master.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = mood === "kinetic" ? 1900 : mood === "scrapbook" ? 1200 : 880;
    filter.connect(master);
    master.connect(dest);

    const chords =
      mood === "kinetic"
        ? [
            [220, 277.18, 329.63, 415.3],
            [246.94, 293.66, 369.99, 440],
            [196, 246.94, 293.66, 369.99],
            [220, 261.63, 329.63, 392],
          ]
        : mood === "cinema"
          ? [
              [146.83, 220, 261.63, 329.63],
              [130.81, 196, 246.94, 293.66],
              [116.54, 174.61, 220, 261.63],
              [130.81, 196, 246.94, 329.63],
            ]
          : [
              [261.63, 329.63, 392, 493.88],
              [220, 261.63, 329.63, 392],
              [174.61, 220, 261.63, 329.63],
              [196, 246.94, 293.66, 392],
            ];

    const oscs: OscillatorNode[] = [];
    const stepDur = Math.max(2.5, durationSec / chords.length);

    chords.forEach((chord, idx) => {
      const start = ctx.currentTime + idx * stepDur;
      const end = Math.min(ctx.currentTime + durationSec, start + stepDur + 0.35);

      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = mood === "kinetic" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, start);

        noteGain.gain.setValueAtTime(0.0001, start);
        noteGain.gain.linearRampToValueAtTime(0.11, start + 0.45);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, end);

        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(start);
        osc.stop(end + 0.05);
        oscs.push(osc);
      });
    });

    return {
      stream: dest.stream,
      stop: () => {
        oscs.forEach((o) => {
          try {
            o.stop();
          } catch {
            // ignore
          }
        });
        ctx.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}

function drawStyledUncroppedMedia(params: {
  ctx: CanvasRenderingContext2D;
  chapter: ChapterSlide;
  mediaEl: HTMLImageElement | HTMLVideoElement | undefined;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  localProgress: number;
  enter: number;
  baseScale: number;
}) {
  const { ctx, chapter, mediaEl, boxX, boxY, boxW, boxH, localProgress, enter, baseScale } =
    params;

  // Gentle settle animation strictly <= 1.0 so zero pixels are ever cropped
  const scale = 0.96 + 0.04 * easeOutExpo(Math.min(1, localProgress / 0.35));

  if (chapter.dominantMode === "scrapbook") {
    const pad = Math.round(baseScale * 0.022);
    const footerPad = Math.round(baseScale * 0.055);
    const tilt = ((chapter.index % 2 === 0 ? -1 : 1) * 1.4 * Math.PI) / 180;

    ctx.save();
    ctx.translate(boxX + boxW / 2, boxY + boxH / 2);
    ctx.rotate(tilt);
    ctx.translate(-(boxX + boxW / 2), -(boxY + boxH / 2));

    // Measure exact uncropped image bounds first
    let bounds = {
      ox: boxX + pad,
      oy: boxY + pad,
      drawW: boxW - pad * 2,
      drawH: boxH - pad - footerPad,
    };

    if (mediaEl) {
      const sw =
        mediaEl instanceof HTMLVideoElement
          ? mediaEl.videoWidth || 720
          : mediaEl.naturalWidth || 720;
      const sh =
        mediaEl instanceof HTMLVideoElement
          ? mediaEl.videoHeight || 960
          : mediaEl.naturalHeight || 960;
      const availW = boxW - pad * 2;
      const availH = boxH - pad - footerPad;
      const fit = Math.min(availW / sw, availH / sh) * scale;
      const drawW = sw * fit;
      const drawH = sh * fit;
      bounds = {
        ox: boxX + (boxW - drawW) / 2,
        oy: boxY + (boxH - footerPad - drawH) / 2,
        drawW,
        drawH,
      };
    }

    // Polaroid mat hugs the exact uncropped image!
    ctx.shadowColor = "rgba(30,27,24,0.18)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(
      bounds.ox - pad,
      bounds.oy - pad,
      bounds.drawW + pad * 2,
      bounds.drawH + pad + footerPad
    );
    ctx.shadowColor = "transparent";

    if (mediaEl) {
      drawContainMedia(ctx, mediaEl, bounds.ox, bounds.oy, bounds.drawW, bounds.drawH, 1);
    } else {
      ctx.fillStyle = chapter.accentColor;
      ctx.fillRect(bounds.ox, bounds.oy, bounds.drawW, bounds.drawH);
    }

    // Masking tape strip centered on top edge of polaroid
    const tapeW = Math.min(bounds.drawW * 0.35, baseScale * 0.22);
    const tapeH = Math.round(baseScale * 0.032);
    ctx.fillStyle = "rgba(218, 198, 165, 0.78)";
    ctx.fillRect(
      bounds.ox + bounds.drawW / 2 - tapeW / 2,
      bounds.oy - pad - tapeH / 2,
      tapeW,
      tapeH
    );

    ctx.fillStyle = "#4A4138";
    ctx.font = `italic ${Math.round(baseScale * 0.026)}px Georgia, serif`;
    ctx.fillText(chapter.eyebrow, bounds.ox, bounds.oy + bounds.drawH + footerPad * 0.62);
    ctx.restore();
    return;
  }

  if (chapter.dominantMode === "kinetic") {
    let bounds = { ox: boxX, oy: boxY, drawW: boxW, drawH: boxH };
    if (mediaEl) {
      bounds = drawContainMedia(ctx, mediaEl, boxX, boxY, boxW, boxH, scale);
    } else {
      const kGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
      kGrad.addColorStop(0, "#1E222B");
      kGrad.addColorStop(1, chapter.accentColor);
      ctx.fillStyle = kGrad;
      ctx.fillRect(boxX, boxY, boxW, boxH);
    }

    // Sharp kinetic frame & sweeping accent bar around exact image bounds
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(bounds.ox, bounds.oy, bounds.drawW, bounds.drawH);

    ctx.fillStyle = chapter.accentColor;
    ctx.fillRect(bounds.ox, bounds.oy + bounds.drawH - 6, bounds.drawW * enter, 6);

    const badgeW = Math.min(bounds.drawW, Math.round(baseScale * 0.38) * enter);
    ctx.fillStyle = chapter.accentColor;
    ctx.fillRect(bounds.ox, bounds.oy - 32, badgeW, 24);
    if (badgeW > 80) {
      ctx.fillStyle = "#0F1014";
      ctx.font = `700 ${Math.round(baseScale * 0.021)}px monospace`;
      ctx.fillText(chapter.eyebrow, bounds.ox + 10, bounds.oy - 14);
    }
    return;
  }

  // Cinema mode: uncropped full frame inside subtle theater border + timecode HUD
  let bounds = { ox: boxX, oy: boxY, drawW: boxW, drawH: boxH };
  if (mediaEl) {
    bounds = drawContainMedia(ctx, mediaEl, boxX, boxY, boxW, boxH, scale);
  } else {
    ctx.fillStyle = "#141820";
    ctx.fillRect(boxX, boxY, boxW, boxH);
  }

  ctx.strokeStyle = "rgba(201,154,91,0.55)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bounds.ox, bounds.oy, bounds.drawW, bounds.drawH);

  ctx.fillStyle = "rgba(234,230,223,0.68)";
  ctx.font = `500 ${Math.round(baseScale * 0.02)}px monospace`;
  ctx.fillText(`24FPS // ${chapter.eyebrow}`, bounds.ox, bounds.oy - 12);
}

function drawChapterFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  orientation: ReelOrientation;
  chapter: ChapterSlide;
  localProgress: number;
  frameSeed: number;
  mediaMap: Map<string, HTMLImageElement | HTMLVideoElement>;
  watermark: boolean;
  year: number;
}) {
  const {
    ctx,
    width,
    height,
    orientation,
    chapter,
    localProgress,
    frameSeed,
    mediaMap,
    watermark,
    year,
  } = params;

  const enter = easeOutExpo(Math.min(1, localProgress / 0.24));
  const exit = localProgress > 0.86 ? (localProgress - 0.86) / 0.14 : 0;
  const mediaEl = chapter.mediaIds.map((id) => mediaMap.get(id)).find(Boolean);
  const baseScale = Math.min(width, height);

  // Mode Background Wash
  if (chapter.dominantMode === "scrapbook") {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.4,
      20,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.85
    );
    grad.addColorStop(0, "#FBF7F0");
    grad.addColorStop(1, "#EAE1D3");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    drawFilmGrain(ctx, width, height, 0.035, frameSeed);
  } else if (chapter.dominantMode === "kinetic") {
    ctx.fillStyle = "#0F1014";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = "#090A0D";
    ctx.fillRect(0, 0, width, height);
    drawFilmGrain(ctx, width, height, 0.04, frameSeed);
  }

  // Dedicated Landscape (16:9) vs Portrait (9:16) composition
  if (orientation === "landscape") {
    // Left 55%: uncropped media stage
    drawStyledUncroppedMedia({
      ctx,
      chapter,
      mediaEl,
      boxX: width * 0.045,
      boxY: height * 0.11 + (1 - enter) * 18,
      boxW: width * 0.52,
      boxH: height * 0.78,
      localProgress,
      enter,
      baseScale,
    });

    // Right 37%: editorial narrative column (zero overlap with media!)
    const textX = width * 0.605;
    const maxTextW = width * 0.35;
    let cursorY = height * 0.22 + (1 - enter) * 18;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, enter * (1 - exit * 0.85)));

    ctx.fillStyle = chapter.accentColor;
    ctx.font = `600 ${Math.round(baseScale * 0.022)}px monospace`;
    ctx.fillText(
      `${chapter.dominantMode.toUpperCase()} · ${chapter.blendWeights.scrapbook}/${chapter.blendWeights.kinetic}/${chapter.blendWeights.cinema}`,
      textX,
      cursorY
    );
    cursorY += height * 0.075;

    ctx.fillStyle = chapter.inkColor;
    ctx.font =
      chapter.dominantMode === "kinetic"
        ? `800 ${Math.round(baseScale * 0.062)}px system-ui, sans-serif`
        : `600 ${Math.round(baseScale * 0.064)}px Georgia, serif`;
    const titleLines = wrapTextLines(ctx, chapter.title, maxTextW, 3);
    for (const line of titleLines) {
      ctx.fillText(line, textX, cursorY);
      cursorY += height * 0.076;
    }

    cursorY += height * 0.02;

    const bodyCopy = chapter.quote ? `"${chapter.quote.text}"` : chapter.narrative;
    ctx.fillStyle =
      chapter.dominantMode === "scrapbook"
        ? "rgba(30,27,24,0.82)"
        : "rgba(244,241,234,0.84)";
    ctx.font = `400 ${Math.round(baseScale * 0.028)}px system-ui, sans-serif`;
    const bodyLines = wrapTextLines(ctx, bodyCopy, maxTextW, 4);
    for (const line of bodyLines) {
      ctx.fillText(line, textX, cursorY);
      cursorY += height * 0.044;
    }

    if (chapter.quote) {
      cursorY += 8;
      ctx.fillStyle = chapter.accentColor;
      ctx.font = `500 ${Math.round(baseScale * 0.021)}px monospace`;
      ctx.fillText(
        `— ${chapter.quote.author} · ${chapter.quote.platform.toUpperCase()}`,
        textX,
        cursorY
      );
    }

    if (chapter.statValue) {
      ctx.fillStyle =
        chapter.dominantMode === "scrapbook"
          ? "rgba(30,27,24,0.58)"
          : "rgba(255,255,255,0.55)";
      ctx.font = `600 ${Math.round(baseScale * 0.021)}px monospace`;
      ctx.fillText(
        `${chapter.statLabel?.toUpperCase()}: ${chapter.statValue}`,
        textX,
        height * 0.86
      );
    }

    if (watermark) {
      ctx.fillStyle =
        chapter.dominantMode === "scrapbook"
          ? "rgba(30,27,24,0.42)"
          : "rgba(255,255,255,0.38)";
      ctx.font = `500 ${Math.round(baseScale * 0.02)}px monospace`;
      ctx.fillText(`AFTERGLOW '${String(year).slice(-2)}`, width - 190, height * 0.93);
    }
    ctx.restore();
  } else {
    // Portrait 9:16: Top 53% uncropped portrait media stage, bottom 37% narrative
    drawStyledUncroppedMedia({
      ctx,
      chapter,
      mediaEl,
      boxX: width * 0.08,
      boxY: height * 0.085 + (1 - enter) * 20,
      boxW: width * 0.84,
      boxH: height * 0.51,
      localProgress,
      enter,
      baseScale,
    });

    const textX = width * 0.08;
    const maxTextW = width * 0.84;
    let cursorY = height * 0.66 + (1 - enter) * 20;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, enter * (1 - exit * 0.85)));

    ctx.fillStyle = chapter.accentColor;
    ctx.font = `600 ${Math.round(baseScale * 0.024)}px monospace`;
    ctx.fillText(
      `${chapter.dominantMode.toUpperCase()} BLEND · ${chapter.blendWeights.scrapbook}/${chapter.blendWeights.kinetic}/${chapter.blendWeights.cinema}`,
      textX,
      cursorY
    );
    cursorY += height * 0.045;

    ctx.fillStyle = chapter.inkColor;
    ctx.font =
      chapter.dominantMode === "kinetic"
        ? `800 ${Math.round(baseScale * 0.068)}px system-ui, sans-serif`
        : `600 ${Math.round(baseScale * 0.066)}px Georgia, serif`;
    const titleLines = wrapTextLines(ctx, chapter.title, maxTextW, 2);
    for (const line of titleLines) {
      ctx.fillText(line, textX, cursorY);
      cursorY += height * 0.056;
    }

    cursorY += height * 0.012;

    const bodyCopy = chapter.quote ? `"${chapter.quote.text}"` : chapter.narrative;
    ctx.fillStyle =
      chapter.dominantMode === "scrapbook"
        ? "rgba(30,27,24,0.8)"
        : "rgba(244,241,234,0.82)";
    ctx.font = `400 ${Math.round(baseScale * 0.032)}px system-ui, sans-serif`;
    const bodyLines = wrapTextLines(ctx, bodyCopy, maxTextW, 3);
    for (const line of bodyLines) {
      ctx.fillText(line, textX, cursorY);
      cursorY += height * 0.033;
    }

    if (chapter.quote) {
      cursorY += 6;
      ctx.fillStyle = chapter.accentColor;
      ctx.font = `500 ${Math.round(baseScale * 0.025)}px monospace`;
      ctx.fillText(
        `— ${chapter.quote.author} · ${chapter.quote.platform.toUpperCase()} (${chapter.quote.dateLabel})`,
        textX,
        cursorY
      );
    }

    if (chapter.statValue) {
      ctx.fillStyle =
        chapter.dominantMode === "scrapbook"
          ? "rgba(30,27,24,0.55)"
          : "rgba(255,255,255,0.5)";
      ctx.font = `600 ${Math.round(baseScale * 0.024)}px monospace`;
      ctx.fillText(
        `${chapter.statLabel?.toUpperCase()}: ${chapter.statValue}`,
        textX,
        height * 0.93
      );
    }

    if (watermark) {
      ctx.fillStyle =
        chapter.dominantMode === "scrapbook"
          ? "rgba(30,27,24,0.42)"
          : "rgba(255,255,255,0.38)";
      ctx.font = `500 ${Math.round(baseScale * 0.022)}px monospace`;
      ctx.fillText(`AFTERGLOW '${String(year).slice(-2)}`, width - 210, height * 0.96);
    }
    ctx.restore();
  }

  // Exit transition fade/wipe
  if (exit > 0) {
    ctx.save();
    if (chapter.transitionEffect === "kinetic-whip") {
      ctx.fillStyle = chapter.accentColor;
      ctx.fillRect(0, 0, width * easeOutExpo(exit), height);
    } else {
      ctx.fillStyle =
        chapter.dominantMode === "scrapbook"
          ? `rgba(244,239,230,${exit})`
          : `rgba(9,10,13,${exit})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }
}

export async function renderDownloadableReel(params: {
  analysis: YearAnalysis;
  mediaAssets: MediaAsset[];
  plan: TierPlan;
  orientation: ReelOrientation;
  previewCanvas?: HTMLCanvasElement | null;
  onProgress?: (progressPct: number, label: string) => void;
}): Promise<RenderedReelResult> {
  const { analysis, mediaAssets, plan, orientation, previewCanvas, onProgress } = params;

  const policy = getAllowedReelOrientations(mediaAssets);
  if (orientation === "portrait" && !policy.portraitAllowed) {
    throw new Error(
      policy.blockReason ||
        "Portrait video only allows portrait images. Choose Landscape (16:9) for mixed or landscape images."
    );
  }

  const limits = TIER_LIMITS[plan];
  const res =
    orientation === "landscape"
      ? limits.exportLandscapeResolution
      : limits.exportResolution;
  const width = res.width;
  const height = res.height;

  onProgress?.(5, "Preloading uncropped media & color grades…");
  const mediaMap = await loadMediaElements(mediaAssets);

  mediaMap.forEach((el) => {
    if (el instanceof HTMLVideoElement) {
      el.currentTime = 0;
      el.play().catch(() => {});
    }
  });

  const canvas = previewCanvas || document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context for reel export.");
  }

  const chapters = analysis.chapters.map((ch) => ({
    ...ch,
    durationSec: Math.min(3.5, ch.durationSec),
  }));
  const totalDurationSec = chapters.reduce((acc, c) => acc + c.durationSec, 0);

  const audioTrack = createProceduralSoundtrack(analysis.dominantMood, totalDurationSec);
  const canvasStream = canvas.captureStream(30);
  const combinedTracks = [...canvasStream.getVideoTracks()];
  if (audioTrack) {
    combinedTracks.push(...audioTrack.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);

  const mimeCandidates = [
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" as const },
    { mime: "video/mp4", ext: "mp4" as const },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" as const },
    { mime: "video/webm;codecs=vp8,opus", ext: "webm" as const },
    { mime: "video/webm", ext: "webm" as const },
  ];

  const chosen =
    mimeCandidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) || {
      mime: "video/webm",
      ext: "webm" as const,
    };

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: plan === "free" ? 3_500_000 : 6_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const stopPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: chosen.mime }));
    };
  });

  recorder.start(250);
  const startTime = performance.now();

  await new Promise<void>((resolve) => {
    let frameCount = 0;

    const tick = () => {
      const elapsedSec = (performance.now() - startTime) / 1000;
      if (elapsedSec >= totalDurationSec) {
        onProgress?.(98, "Finalizing reel encoding…");
        resolve();
        return;
      }

      let acc = 0;
      let activeChapter = chapters[chapters.length - 1];
      let localProgress = 1;

      for (const ch of chapters) {
        if (elapsedSec < acc + ch.durationSec) {
          activeChapter = ch;
          localProgress = (elapsedSec - acc) / ch.durationSec;
          break;
        }
        acc += ch.durationSec;
      }

      drawChapterFrame({
        ctx,
        width,
        height,
        orientation,
        chapter: activeChapter,
        localProgress,
        frameSeed: frameCount++,
        mediaMap,
        watermark: limits.watermark,
        year: analysis.year,
      });

      const pct = Math.min(96, Math.round(10 + (elapsedSec / totalDurationSec) * 86));
      onProgress?.(
        pct,
        `Cutting ${activeChapter.eyebrow} (${orientation} · uncropped)…`
      );

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  });

  recorder.stop();
  const blob = await stopPromise;

  audioTrack?.stop();
  mediaMap.forEach((el) => {
    if (el instanceof HTMLVideoElement) {
      el.pause();
    }
  });

  onProgress?.(100, "Reel ready to download.");
  return {
    blob,
    url: URL.createObjectURL(blob),
    mimeType: chosen.mime,
    extension: chosen.ext,
    durationSec: totalDurationSec,
    width,
    height,
    orientation,
  };
}

export async function renderPosterPng(
  analysis: YearAnalysis,
  mediaAssets: MediaAsset[]
): Promise<string> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#121316";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#EAE6DF";
  ctx.font = "600 28px monospace";
  ctx.fillText(`AFTERGLOW · ${analysis.year} ARCHIVE RECEIPT`, 72, 92);

  ctx.fillStyle = analysis.chapters[0]?.accentColor || "#E8FF47";
  ctx.font = "600 72px Georgia, serif";
  const lines = wrapTextLines(ctx, analysis.archetype, width - 144, 2);
  let y = 186;
  for (const line of lines) {
    ctx.fillText(line, 72, y);
    y += 78;
  }

  ctx.fillStyle = "rgba(234,230,223,0.72)";
  ctx.font = "400 30px system-ui, sans-serif";
  const summaryLines = wrapTextLines(ctx, analysis.archetypeSummary, width - 144, 3);
  y += 16;
  for (const l of summaryLines) {
    ctx.fillText(l, 72, y);
    y += 40;
  }

  const swatchW = (width - 144) / Math.max(1, analysis.palette.length);
  analysis.palette.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.fillRect(72 + idx * swatchW, 470, swatchW - 8, 56);
  });

  // Uncropped media preview mosaic
  const mediaMap = await loadMediaElements(mediaAssets.slice(0, 3));
  const thumbs = mediaAssets.slice(0, 3);
  thumbs.forEach((asset, idx) => {
    const el = mediaMap.get(asset.id);
    const x = 72 + idx * 320;
    const ty = 568;
    ctx.fillStyle = "#1A1C22";
    ctx.fillRect(x, ty, 296, 380);
    if (el) {
      drawContainMedia(ctx, el, x + 8, ty + 8, 280, 364, 1);
    } else {
      ctx.fillStyle = asset.dominantColor;
      ctx.fillRect(x + 8, ty + 8, 280, 364);
    }
  });

  const rows = [
    ["MOOD BLEND", analysis.subheadline],
    ["MESSAGES ANALYZED", analysis.stats.totalMessages.toLocaleString()],
    ["PEAK MONTH & HOUR", `${analysis.stats.peakMonth} · ${analysis.stats.peakHourLabel}`],
    ["LONGEST STREAK", `${analysis.stats.longestStreakDays} days`],
  ];
  let ry = 1040;
  rows.forEach(([label, val]) => {
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.moveTo(72, ry - 32);
    ctx.lineTo(width - 72, ry - 32);
    ctx.stroke();

    ctx.fillStyle = "rgba(234,230,223,0.55)";
    ctx.font = "500 22px monospace";
    ctx.fillText(label, 72, ry);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 26px monospace";
    ctx.fillText(val, 430, ry);
    ry += 68;
  });

  return canvas.toDataURL("image/png");
}

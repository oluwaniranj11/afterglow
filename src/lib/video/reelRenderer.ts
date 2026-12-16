import {
  startCustomAudioForStream,
  startStudioSoundtrack,
} from "@/lib/audio/soundtrackEngine";
import { getTrackById, type StudioTrackId } from "@/lib/audio/musicCatalog";
import type {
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
        }. Landscape video (16:9) shows both portrait & landscape items uncropped.`,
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

  const clampedScale = Math.min(1, Math.max(0.88, scaleFactor));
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
  for (let i = 0; i < 95; i++) {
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

  const scale = 0.97 + 0.03 * easeOutExpo(Math.min(1, localProgress / 0.35));

  if (chapter.dominantMode === "scrapbook") {
    // Generous, crisp archival mat that keeps photos large and 100% uncropped
    const pad = Math.round(baseScale * 0.014);
    const footerPad = Math.round(baseScale * 0.038);
    const tilt = ((chapter.index % 2 === 0 ? -1 : 1) * 0.8 * Math.PI) / 180;

    ctx.save();
    ctx.translate(boxX + boxW / 2, boxY + boxH / 2);
    ctx.rotate(tilt);
    ctx.translate(-(boxX + boxW / 2), -(boxY + boxH / 2));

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

    ctx.shadowColor = "rgba(30,27,24,0.16)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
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

    const tapeW = Math.min(bounds.drawW * 0.28, baseScale * 0.18);
    const tapeH = Math.round(baseScale * 0.026);
    ctx.fillStyle = "rgba(218, 198, 165, 0.78)";
    ctx.fillRect(
      bounds.ox + bounds.drawW / 2 - tapeW / 2,
      bounds.oy - pad - tapeH / 2,
      tapeW,
      tapeH
    );

    ctx.fillStyle = "#4A4138";
    ctx.font = `italic ${Math.round(baseScale * 0.023)}px Georgia, serif`;
    ctx.fillText(
      chapter.dateLabel || chapter.eyebrow,
      bounds.ox,
      bounds.oy + bounds.drawH + footerPad * 0.66
    );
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

    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(bounds.ox, bounds.oy, bounds.drawW, bounds.drawH);

    ctx.fillStyle = chapter.accentColor;
    ctx.fillRect(bounds.ox, bounds.oy + bounds.drawH - 6, bounds.drawW * enter, 6);
    return;
  }

  // Cinema mode: uncropped full frame with warm amber hairline border
  let bounds = { ox: boxX, oy: boxY, drawW: boxW, drawH: boxH };
  if (mediaEl) {
    bounds = drawContainMedia(ctx, mediaEl, boxX, boxY, boxW, boxH, scale);
  } else {
    ctx.fillStyle = "#141820";
    ctx.fillRect(boxX, boxY, boxW, boxH);
  }

  ctx.strokeStyle = "rgba(201,154,91,0.5)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bounds.ox, bounds.oy, bounds.drawW, bounds.drawH);
}

function drawStoryDetailsColumn(params: {
  ctx: CanvasRenderingContext2D;
  chapter: ChapterSlide;
  textX: number;
  startY: number;
  maxTextW: number;
  bottomY: number;
  baseScale: number;
  lineHeightScale: number;
  enter: number;
  exit: number;
  year: number;
  width: number;
  watermark: boolean;
}) {
  const {
    ctx,
    chapter,
    textX,
    startY,
    maxTextW,
    bottomY,
    baseScale,
    lineHeightScale,
    enter,
    exit,
    year,
    width,
    watermark,
  } = params;

  let cursorY = startY;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, enter * (1 - exit * 0.85)));

  // Pure human date/moment eyebrow (no system percentages)
  ctx.fillStyle = chapter.accentColor;
  ctx.font = `600 ${Math.round(baseScale * 0.022)}px monospace`;
  ctx.fillText(chapter.eyebrow, textX, cursorY);
  cursorY += Math.round(baseScale * 0.048);

  // Chapter headline
  ctx.fillStyle = chapter.inkColor;
  ctx.font =
    chapter.dominantMode === "kinetic"
      ? `800 ${Math.round(baseScale * 0.056)}px system-ui, sans-serif`
      : `600 ${Math.round(baseScale * 0.058)}px Georgia, serif`;
  const titleLines = wrapTextLines(ctx, chapter.title, maxTextW, 2);
  for (const line of titleLines) {
    ctx.fillText(line, textX, cursorY);
    cursorY += Math.round(baseScale * 0.062 * lineHeightScale);
  }

  cursorY += Math.round(baseScale * 0.014);

  // Story context narrative
  ctx.fillStyle =
    chapter.dominantMode === "scrapbook"
      ? "rgba(30,27,24,0.82)"
      : "rgba(244,241,234,0.82)";
  ctx.font = `400 ${Math.round(baseScale * 0.025)}px system-ui, sans-serif`;
  const narrativeLines = wrapTextLines(ctx, chapter.narrative, maxTextW, 3);
  for (const line of narrativeLines) {
    ctx.fillText(line, textX, cursorY);
    cursorY += Math.round(baseScale * 0.034 * lineHeightScale);
  }

  // Real conversation moment (multi-line back-and-forth if available, else quote)
  if (chapter.exchanges && chapter.exchanges.length > 0) {
    cursorY += Math.round(baseScale * 0.018);
    for (const ex of chapter.exchanges.slice(0, 2)) {
      if (cursorY > bottomY - Math.round(baseScale * 0.09)) break;
      const lineStr = `${ex.sender}: "${ex.text}"`;
      ctx.fillStyle = chapter.accentColor;
      ctx.font = `600 ${Math.round(baseScale * 0.019)}px monospace`;
      ctx.fillText(`${ex.sender} · ${ex.timeLabel}`, textX, cursorY);
      cursorY += Math.round(baseScale * 0.025);

      ctx.fillStyle =
        chapter.dominantMode === "scrapbook"
          ? "rgba(30,27,24,0.9)"
          : "rgba(255,255,255,0.9)";
      ctx.font = `italic ${Math.round(baseScale * 0.023)}px Georgia, serif`;
      const qLines = wrapTextLines(ctx, `"${ex.text}"`, maxTextW, 2);
      for (const ql of qLines) {
        if (cursorY > bottomY - Math.round(baseScale * 0.04)) break;
        ctx.fillText(ql, textX, cursorY);
        cursorY += Math.round(baseScale * 0.029);
      }
      void lineStr;
      cursorY += Math.round(baseScale * 0.012);
    }
  } else if (chapter.quote) {
    cursorY += Math.round(baseScale * 0.02);
    ctx.fillStyle =
      chapter.dominantMode === "scrapbook"
        ? "rgba(30,27,24,0.9)"
        : "rgba(255,255,255,0.92)";
    ctx.font = `italic ${Math.round(baseScale * 0.025)}px Georgia, serif`;
    const qLines = wrapTextLines(ctx, `"${chapter.quote.text}"`, maxTextW, 3);
    for (const ql of qLines) {
      ctx.fillText(ql, textX, cursorY);
      cursorY += Math.round(baseScale * 0.032);
    }
    ctx.fillStyle = chapter.accentColor;
    ctx.font = `500 ${Math.round(baseScale * 0.019)}px monospace`;
    ctx.fillText(
      `— ${chapter.quote.author} · ${chapter.quote.dateLabel}`,
      textX,
      cursorY + 4
    );
  }

  // Human highlights footer
  if (chapter.highlights && chapter.highlights.length > 0) {
    ctx.fillStyle =
      chapter.dominantMode === "scrapbook"
        ? "rgba(30,27,24,0.58)"
        : "rgba(255,255,255,0.54)";
    ctx.font = `500 ${Math.round(baseScale * 0.019)}px monospace`;
    ctx.fillText(chapter.highlights.slice(0, 2).join("  ·  "), textX, bottomY);
  }

  if (watermark) {
    ctx.fillStyle =
      chapter.dominantMode === "scrapbook"
        ? "rgba(30,27,24,0.4)"
        : "rgba(255,255,255,0.36)";
    ctx.font = `500 ${Math.round(baseScale * 0.018)}px monospace`;
    ctx.fillText(`AFTERGLOW '${String(year).slice(-2)}`, width - 175, bottomY + 22);
  }

  ctx.restore();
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
  const exit = localProgress > 0.87 ? (localProgress - 0.87) / 0.13 : 0;
  const mediaEl = chapter.mediaIds.map((id) => mediaMap.get(id)).find(Boolean);
  const baseScale = Math.min(width, height);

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
    drawFilmGrain(ctx, width, height, 0.03, frameSeed);
  } else if (chapter.dominantMode === "kinetic") {
    ctx.fillStyle = "#0F1014";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = "#090A0D";
    ctx.fillRect(0, 0, width, height);
    drawFilmGrain(ctx, width, height, 0.038, frameSeed);
  }

  if (orientation === "landscape") {
    // Generous 56% left uncropped media stage
    drawStyledUncroppedMedia({
      ctx,
      chapter,
      mediaEl,
      boxX: width * 0.035,
      boxY: height * 0.08 + (1 - enter) * 14,
      boxW: width * 0.55,
      boxH: height * 0.84,
      localProgress,
      enter,
      baseScale,
    });

    drawStoryDetailsColumn({
      ctx,
      chapter,
      textX: width * 0.615,
      startY: height * 0.16 + (1 - enter) * 14,
      maxTextW: width * 0.345,
      bottomY: height * 0.89,
      baseScale,
      lineHeightScale: 1.0,
      enter,
      exit,
      year,
      width,
      watermark,
    });
  } else {
    // Generous 56% portrait stage with rich details below
    drawStyledUncroppedMedia({
      ctx,
      chapter,
      mediaEl,
      boxX: width * 0.05,
      boxY: height * 0.05 + (1 - enter) * 14,
      boxW: width * 0.9,
      boxH: height * 0.54,
      localProgress,
      enter,
      baseScale,
    });

    drawStoryDetailsColumn({
      ctx,
      chapter,
      textX: width * 0.07,
      startY: height * 0.64 + (1 - enter) * 14,
      maxTextW: width * 0.86,
      bottomY: height * 0.94,
      baseScale,
      lineHeightScale: 0.92,
      enter,
      exit,
      year,
      width,
      watermark,
    });
  }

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
  trackId: StudioTrackId;
  customAudioUrl?: string | null;
  previewCanvas?: HTMLCanvasElement | null;
  onProgress?: (progressPct: number, label: string) => void;
}): Promise<RenderedReelResult> {
  const {
    analysis,
    mediaAssets,
    plan,
    orientation,
    trackId,
    customAudioUrl,
    previewCanvas,
    onProgress,
  } = params;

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

  onProgress?.(5, "Preloading full-resolution memories & song…");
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
    durationSec: Math.min(4.0, ch.durationSec),
  }));
  const totalDurationSec = chapters.reduce((acc, c) => acc + c.durationSec, 0);

  const trackMeta = getTrackById(trackId);
  const audioSession = customAudioUrl
    ? await startCustomAudioForStream({
        audioUrl: customAudioUrl,
        durationSec: totalDurationSec,
      })
    : startStudioSoundtrack({
        trackId,
        durationSec: totalDurationSec,
        captureStreamOnly: true,
      });

  const canvasStream = canvas.captureStream(30);
  const combinedTracks = [...canvasStream.getVideoTracks()];
  if (audioSession?.stream) {
    combinedTracks.push(...audioSession.stream.getAudioTracks());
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
    videoBitsPerSecond: plan === "free" ? 3_800_000 : 6_800_000,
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
        onProgress?.(98, "Finalizing video & audio mix…");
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
        `Cutting ${activeChapter.eyebrow} with ${
          customAudioUrl ? "your uploaded song" : trackMeta.title
        }…`
      );

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  });

  recorder.stop();
  const blob = await stopPromise;

  audioSession?.stop();
  mediaMap.forEach((el) => {
    if (el instanceof HTMLVideoElement) {
      el.pause();
    }
  });

  onProgress?.(100, "Video reel ready to download.");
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
  ctx.fillText(`AFTERGLOW · ${analysis.year} KEEPSAKE`, 72, 92);

  ctx.fillStyle = analysis.chapters[0]?.accentColor || "#E8FF47";
  ctx.font = "600 72px Georgia, serif";
  const lines = wrapTextLines(ctx, analysis.archetype, width - 144, 2);
  let y = 186;
  for (const line of lines) {
    ctx.fillText(line, 72, y);
    y += 78;
  }

  ctx.fillStyle = "rgba(234,230,223,0.78)";
  ctx.font = "400 28px system-ui, sans-serif";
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
    ["STORY ARC", analysis.subheadline],
    ["PEAK SEASON & HOUR", `${analysis.stats.peakMonth} · ${analysis.stats.peakHourLabel}`],
    [
      "STANDOUT THREADS",
      analysis.stats.topWords.slice(0, 3).map((w) => w.word).join(", ") || "shared moments",
    ],
    ["FAVORITE VOICES", analysis.stats.topSenders.slice(0, 2).map((s) => s.name).join(" & ") || "your circle"],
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
    ctx.font = "600 24px monospace";
    ctx.fillText(val.slice(0, 42), 410, ry);
    ry += 68;
  });

  return canvas.toDataURL("image/png");
}

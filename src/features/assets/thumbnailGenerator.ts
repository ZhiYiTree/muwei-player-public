import { assetStorage } from "./indexedDbAssetStorage";
import { POSTER_KEY, type PosterGenerationResult } from "./assetTypes";
import { extractFrameTint } from "./frameColor";

/**
 * 缩略图生成器。
 *
 * 用临时 hidden <video> 加载文件 → seek 到 10% → canvas 截图 → jpeg blob → 存 IndexedDB。
 *
 * ponytail: 任何步骤失败都返回 null，UI 走 tint fallback。
 * 已有 poster 时跳过生成（调用方检查）。
 */

const POSTER_WIDTH = 640;
const JPEG_QUALITY = 0.82;

export async function generatePoster(
  file: File,
  mediaId: string,
): Promise<PosterGenerationResult | null> {
  // 先查缓存
  const existing = await assetStorage.getPoster(mediaId);
  if (existing) {
    return { mediaId, posterKey: existing.posterKey, tint: existing.tint, width: existing.width, height: existing.height };
  }

  try {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "metadata";
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      video.addEventListener("loadedmetadata", () => resolve(), { once: true });
      video.addEventListener("error", () => reject(new Error("metadata load failed")), { once: true });
      // 兜底超时
      window.setTimeout(() => reject(new Error("timeout")), 8000);
    });

    const vw = video.videoWidth || 1920;
    const vh = video.videoHeight || 1080;
    const scale = POSTER_WIDTH / vw;
    const duration = video.duration || 0;
    const captureTimes = pickCaptureTimes(duration);
    let best: { canvas: HTMLCanvasElement; score: number } | null = null;

    for (const captureTime of captureTimes) {
      await seekTo(video, captureTime);
      const canvas = document.createElement("canvas");
      canvas.width = POSTER_WIDTH;
      canvas.height = Math.round(vh * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas ctx");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const score = posterScore(canvas);
      if (!best || score > best.score) best = { canvas, score };
    }
    if (!best || best.score < 0.08) throw new Error("poster frame too flat");

    const canvas = best.canvas;
    const tint = extractFrameTint(canvas);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", JPEG_QUALITY),
    );
    if (!blob) throw new Error("toBlob failed");

    const posterKey = POSTER_KEY(mediaId);
    await assetStorage.savePoster({
      mediaId,
      posterKey,
      blob,
      width: canvas.width,
      height: canvas.height,
      tint,
      createdAt: Date.now(),
    });

    URL.revokeObjectURL(url);
    return { mediaId, posterKey, tint, width: canvas.width, height: canvas.height };
  } catch {
    return null;
  }
}

function pickCaptureTimes(duration: number): number[] {
  if (!duration || duration < 8) return [1];
  const raw = [0.12, 0.28, 0.52, 0.74].map((ratio) => duration * ratio);
  return [...new Set(raw.map((time) => Math.min(Math.max(time, 3), Math.max(3, duration - 2))).map((time) => Math.round(time * 10) / 10))];
}

export function posterScore(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext("2d");
  if (!ctx) return 0;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let count = 0;
  let lumSum = 0;
  let lumSq = 0;
  let satSum = 0;
  const stride = Math.max(4, Math.floor((width * height) / 1800) * 4);
  for (let index = 0; index < data.length; index += stride) {
    const r = data[index] / 255;
    const g = data[index + 1] / 255;
    const b = data[index + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = r * 0.2126 + g * 0.7152 + b * 0.0722;
    lumSum += lum;
    lumSq += lum * lum;
    satSum += max === 0 ? 0 : (max - min) / max;
    count += 1;
  }
  if (!count) return 0;
  const lum = lumSum / count;
  const variance = Math.max(0, lumSq / count - lum * lum);
  const saturation = satSum / count;
  const exposure = 1 - Math.min(1, Math.abs(lum - 0.48) / 0.48);
  return exposure * 0.42 + Math.min(1, variance * 18) * 0.38 + Math.min(1, saturation * 2.6) * 0.2;
}

function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => { video.removeEventListener("seeked", onSeeked); resolve(); };
    video.addEventListener("seeked", onSeeked);
    try {
      video.currentTime = time;
    } catch {
      resolve();
    }
    // 兜底
    window.setTimeout(() => { video.removeEventListener("seeked", onSeeked); resolve(); }, 2000);
  });
}

/** 开发用：强制重新生成（不检查缓存） */
export async function regeneratePoster(file: File, mediaId: string): Promise<PosterGenerationResult | null> {
  await assetStorage.removePoster(mediaId);
  return generatePoster(file, mediaId);
}

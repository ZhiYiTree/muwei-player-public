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

const POSTER_WIDTH = 480;
const JPEG_QUALITY = 0.72;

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

    const duration = video.duration || 0;
    const captureTime = Math.min(Math.max(duration * 0.1, 1), 60);

    await seekTo(video, captureTime);

    const vw = video.videoWidth || 1920;
    const vh = video.videoHeight || 1080;
    const scale = POSTER_WIDTH / vw;
    const canvas = document.createElement("canvas");
    canvas.width = POSTER_WIDTH;
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas ctx");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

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

import { invoke } from "@tauri-apps/api/core";
import { POSTER_KEY, type PosterGenerationResult } from "./assetTypes";
import { extractFrameTint } from "./frameColor";
import { assetStorage } from "./indexedDbAssetStorage";
import { posterScore } from "./thumbnailGenerator";

const POSTER_WIDTH = 640;
const JPEG_QUALITY = 0.82;

export async function captureMpvPoster(mediaId: string, options: { force?: boolean } = {}): Promise<PosterGenerationResult | null> {
  const existing = options.force ? null : await assetStorage.getPoster(mediaId);
  if (existing) {
    return { mediaId, posterKey: existing.posterKey, tint: existing.tint, width: existing.width, height: existing.height };
  }
  if (options.force) await assetStorage.removePoster(mediaId);
  try {
    const bytes = await invoke<number[]>("mpv_capture_poster", { mediaId });
    if (!bytes.length) return null;
    const sourceBlob = new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });
    const image = await loadImage(sourceBlob);
    const scale = POSTER_WIDTH / Math.max(1, image.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = POSTER_WIDTH;
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (posterScore(canvas) < 0.08) return null;
    const tint = extractFrameTint(canvas);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
    if (!blob) return null;
    const posterKey = POSTER_KEY(mediaId);
    await assetStorage.savePoster({ mediaId, posterKey, blob, tint, width: canvas.width, height: canvas.height, createdAt: Date.now() });
    const saved = await assetStorage.getPoster(mediaId);
    if (!saved) return null;
    return { mediaId, posterKey, tint, width: canvas.width, height: canvas.height };
  } catch (err) {
    console.warn("[Lumi] mpv poster capture failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("poster decode failed"));
    };
    image.src = url;
  });
}

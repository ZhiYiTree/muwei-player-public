// AssetStorageAdapter 抽象 + 类型。
// UI 只依赖 AssetStorageAdapter / 类型，不直接碰 IndexedDB。

export interface MediaPosterAsset {
  mediaId: string;
  posterKey: string; // `poster:${mediaId}`
  blob: Blob;
  width: number;
  height: number;
  tint: string; // CSS rgb/hex 字符串
  createdAt: number;
}

export interface PosterGenerationResult {
  mediaId: string;
  posterKey: string;
  tint: string;
  width: number;
  height: number;
}

export interface AssetStorageAdapter {
  getPoster(mediaId: string): Promise<MediaPosterAsset | null>;
  savePoster(asset: MediaPosterAsset): Promise<void>;
  removePoster(mediaId: string): Promise<void>;
  clearPosters(): Promise<void>;
}

export const POSTER_KEY = (mediaId: string) => `poster:${mediaId}`;
export const DEFAULT_TINT = "#2a2a2e";

import type { SubtitleFormat } from "../filesystem/fileSystemTypes";
import type { GlassIntensity } from "../glass/glassTypes";
import type { PlaybackEnginePreference, VideoQualityProfile } from "../playback/playbackTypes";

// StorageAdapter 抽象 + 持久化数据类型
// UI 只依赖 StorageAdapter / 类型，不直接碰 localStorage。
// 未来 SQLiteStorageAdapter 实现同一接口即可替换。

export type SubtitleEncoding = "auto" | "utf-8" | "gbk" | "big5";
export type SubtitleSize = "small" | "standard" | "large";
export type SubtitlePosition = "low" | "middle" | "high";
export type SubtitleStylePreset = "cinema" | "clear" | "glass" | "accessibility";
export type VideoFitMode = "fit" | "fill" | "original";

export interface RecentMediaItem {
  id: string; // createMediaId(file)
  title: string;
  fileName: string;
  filePath?: string;
  fileSize?: number;
  duration: number;
  lastPosition: number;
  progress: number; // 0-100
  lastPlayedAt: number;
  addedAt: number;
  posterKey?: string;
  posterTint?: string;
}

export interface SavedPlaybackState {
  mediaId: string;
  duration: number;
  position: number;
  progress: number;
  lastPlayedAt: number;
  completed: boolean;
}

export interface SubtitlePreferences {
  encoding: SubtitleEncoding;
  size: SubtitleSize;
  position: SubtitlePosition;
  enabled: boolean;
  stylePreset: SubtitleStylePreset;
  overrideAssStyle: boolean;
}

export interface PlayerPreferences {
  volume: number;
  muted: boolean;
  speed: number;
  lastPanel: "subtitles" | "info" | null;
  controlsAutoHide: boolean;
  videoFitMode: VideoFitMode;
  glassIntensity: GlassIntensity;
  playbackEngine: PlaybackEnginePreference;
  videoQuality: VideoQualityProfile;
  alwaysOnTop: boolean;
  continuousPlayback: boolean;
  volumeBoostConsent: boolean;
  compatibilityNoticeSeen: boolean;
  autoSafeNoticeSeen: boolean;
}

export interface SavedSubtitleBinding {
  mediaId: string;
  subtitleName: string;
  subtitleIdentityId: string;
  format: "srt" | "vtt" | "ass" | "ssa";
  addedAt: number;
}

export const DEFAULT_SUBTITLE_PREFS: SubtitlePreferences = {
  encoding: "auto",
  size: "standard",
  position: "low",
  enabled: true,
  stylePreset: "cinema",
  overrideAssStyle: false,
};

export const DEFAULT_PLAYER_PREFS: PlayerPreferences = {
  volume: 65,
  muted: false,
  speed: 1,
  lastPanel: null,
  controlsAutoHide: true,
  videoFitMode: "fit",
  glassIntensity: "balanced",
  playbackEngine: "auto",
  videoQuality: "balanced",
  alwaysOnTop: false,
  continuousPlayback: false,
  volumeBoostConsent: false,
  compatibilityNoticeSeen: false,
  autoSafeNoticeSeen: false,
};

export interface StorageAdapter {
  getRecentMedia(): Promise<RecentMediaItem[]>;
  upsertRecentMedia(item: RecentMediaItem): Promise<void>;
  removeRecentMedia(id: string): Promise<void>;
  clearRecentMedia(): Promise<void>;

  getPlaybackState(mediaId: string): Promise<SavedPlaybackState | null>;
  savePlaybackState(state: SavedPlaybackState): Promise<void>;

  getSubtitlePreferences(): Promise<SubtitlePreferences>;
  saveSubtitlePreferences(preferences: SubtitlePreferences): Promise<void>;

  getPlayerPreferences(): Promise<PlayerPreferences>;
  savePlayerPreferences(preferences: PlayerPreferences): Promise<void>;

  getSubtitleBinding(mediaId: string): Promise<SavedSubtitleBinding | null>;
  saveSubtitleBinding(binding: SavedSubtitleBinding): Promise<void>;
  removeSubtitleBinding(mediaId: string): Promise<void>;
}

/** 浏览器模式稳定 id：name + size + lastModified。Tauri fs 接入后升级为路径 hash。 */
export function createMediaId(file: File): string {
  return `${file.name}_${file.size}_${file.lastModified}`;
}

/** UI 用中文字符串（"中"/"顶部"）和枚举互转的桥； ponytail: 集中一处避免散落 */
export const SIZE_CN: Record<SubtitleSize, string> = { small: "小", standard: "标准", large: "大" };
export const SIZE_CN_REV: Record<string, SubtitleSize> = { "小": "small", "标准": "standard", "中": "standard", "大": "large" };
export const POS_CN: Record<SubtitlePosition, string> = { low: "低", middle: "中", high: "高" };
export const POS_CN_REV: Record<string, SubtitlePosition> = { "低": "low", "底部": "low", "中": "middle", "中部": "middle", "高": "high", "顶部": "high" };

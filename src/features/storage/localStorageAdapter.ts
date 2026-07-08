import {
  DEFAULT_PLAYER_PREFS,
  DEFAULT_SUBTITLE_PREFS,
  type PlayerPreferences,
  type RecentMediaItem,
  type SavedPlaybackState,
  type SavedSubtitleBinding,
  type StorageAdapter,
  type SubtitlePreferences,
} from "./storageTypes";

/**
 * LocalStorageAdapter —— 浏览器侧实现。
 *
 * 三组 key：
 *   lumi:recent        -> RecentMediaItem[]
 *   lumi:playback:<id> -> SavedPlaybackState
 *   lumi:prefs         -> { subtitle, player }
 *
 * ponytail: 单文件 JSON 读写，无 schema 迁移。条目上限 50 防止无限增长。
 */

const KEY_RECENT = "lumi:recent";
const KEY_PLAYBACK = (id: string) => `lumi:playback:${id}`;
const KEY_SUBTITLE = (id: string) => `lumi:subtitle:${id}`;
const KEY_PREFS = "lumi:prefs";
const KEY_AUTO_OVERLAY_MIGRATION = "lumi:migration:auto-overlay-beta5";
const RECENT_MAX = 50;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota / privacy mode —— 静默降级，不阻塞播放
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage may be unavailable in hardened WebView profiles.
  }
}

function objectOrEmpty(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function finite(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizeRecent(value: unknown): RecentMediaItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((candidate) => {
    const item = objectOrEmpty(candidate);
    if (typeof item.id !== "string" || typeof item.title !== "string" || typeof item.fileName !== "string") return [];
    return [{
      id: item.id,
      title: item.title,
      fileName: item.fileName,
      filePath: typeof item.filePath === "string" ? item.filePath : undefined,
      fileSize: typeof item.fileSize === "number" ? item.fileSize : undefined,
      duration: finite(item.duration),
      lastPosition: finite(item.lastPosition),
      progress: Math.max(0, Math.min(100, finite(item.progress))),
      lastPlayedAt: finite(item.lastPlayedAt),
      addedAt: finite(item.addedAt, finite(item.lastPlayedAt)),
      posterKey: typeof item.posterKey === "string" ? item.posterKey : undefined,
      posterTint: typeof item.posterTint === "string" ? item.posterTint : undefined,
    }];
  });
}

function sanitizeSubtitlePreferences(value: unknown): SubtitlePreferences {
  const prefs = objectOrEmpty(value);
  return {
    encoding: ["auto", "utf-8", "gbk", "big5"].includes(String(prefs.encoding)) ? prefs.encoding as SubtitlePreferences["encoding"] : DEFAULT_SUBTITLE_PREFS.encoding,
    size: prefs.size === "medium" ? "standard" : ["small", "standard", "large"].includes(String(prefs.size)) ? prefs.size as SubtitlePreferences["size"] : DEFAULT_SUBTITLE_PREFS.size,
    position: prefs.position === "top" ? "high" : prefs.position === "bottom" ? "low" : ["low", "middle", "high"].includes(String(prefs.position)) ? prefs.position as SubtitlePreferences["position"] : DEFAULT_SUBTITLE_PREFS.position,
    enabled: typeof prefs.enabled === "boolean" ? prefs.enabled : DEFAULT_SUBTITLE_PREFS.enabled,
    stylePreset: ["cinema", "clear", "glass", "accessibility"].includes(String(prefs.stylePreset)) ? prefs.stylePreset as SubtitlePreferences["stylePreset"] : DEFAULT_SUBTITLE_PREFS.stylePreset,
    overrideAssStyle: typeof prefs.overrideAssStyle === "boolean" ? prefs.overrideAssStyle : DEFAULT_SUBTITLE_PREFS.overrideAssStyle,
  };
}

function sanitizePlayerPreferences(value: unknown): PlayerPreferences {
  const prefs = objectOrEmpty(value);
  const panels = ["subtitles", "info"];
  return {
    volume: Math.max(0, Math.min(130, finite(prefs.volume, DEFAULT_PLAYER_PREFS.volume))),
    muted: typeof prefs.muted === "boolean" ? prefs.muted : DEFAULT_PLAYER_PREFS.muted,
    speed: Math.max(0.5, Math.min(5, finite(prefs.speed, DEFAULT_PLAYER_PREFS.speed))),
    lastPanel: panels.includes(String(prefs.lastPanel)) ? prefs.lastPanel as PlayerPreferences["lastPanel"] : null,
    controlsAutoHide: typeof prefs.controlsAutoHide === "boolean" ? prefs.controlsAutoHide : DEFAULT_PLAYER_PREFS.controlsAutoHide,
    videoFitMode: ["fit", "fill", "original"].includes(String(prefs.videoFitMode)) ? prefs.videoFitMode as PlayerPreferences["videoFitMode"] : DEFAULT_PLAYER_PREFS.videoFitMode,
    glassIntensity: ["low", "balanced", "strong"].includes(String(prefs.glassIntensity)) ? prefs.glassIntensity as PlayerPreferences["glassIntensity"] : DEFAULT_PLAYER_PREFS.glassIntensity,
    playbackEngine: prefs.playbackEngine === "mpv" || prefs.playbackEngine === "compatibility" ? "compatibility" : "auto",
    videoQuality: ["balanced", "quality", "power-saving"].includes(String(prefs.videoQuality)) ? prefs.videoQuality as PlayerPreferences["videoQuality"] : DEFAULT_PLAYER_PREFS.videoQuality,
    alwaysOnTop: typeof prefs.alwaysOnTop === "boolean" ? prefs.alwaysOnTop : DEFAULT_PLAYER_PREFS.alwaysOnTop,
    continuousPlayback: typeof prefs.continuousPlayback === "boolean" ? prefs.continuousPlayback : DEFAULT_PLAYER_PREFS.continuousPlayback,
    volumeBoostConsent: typeof prefs.volumeBoostConsent === "boolean" ? prefs.volumeBoostConsent : DEFAULT_PLAYER_PREFS.volumeBoostConsent,
    compatibilityNoticeSeen: typeof prefs.compatibilityNoticeSeen === "boolean" ? prefs.compatibilityNoticeSeen : DEFAULT_PLAYER_PREFS.compatibilityNoticeSeen,
    autoSafeNoticeSeen: typeof prefs.autoSafeNoticeSeen === "boolean" ? prefs.autoSafeNoticeSeen : DEFAULT_PLAYER_PREFS.autoSafeNoticeSeen,
  };
}

export class LocalStorageAdapter implements StorageAdapter {
  async getRecentMedia(): Promise<RecentMediaItem[]> {
    return sanitizeRecent(read<unknown>(KEY_RECENT, []));
  }

  async upsertRecentMedia(item: RecentMediaItem): Promise<void> {
    const list = await this.getRecentMedia();
    const idx = list.findIndex((x) => x.id === item.id);
    if (idx >= 0) list[idx] = { ...list[idx], ...item };
    else list.unshift(item);
    // 截断到上限
    if (list.length > RECENT_MAX) list.length = RECENT_MAX;
    write(KEY_RECENT, list);
  }

  async removeRecentMedia(id: string): Promise<void> {
    const list = await this.getRecentMedia();
    write(KEY_RECENT, list.filter((x) => x.id !== id));
    remove(KEY_PLAYBACK(id));
  }

  async clearRecentMedia(): Promise<void> {
    const list = await this.getRecentMedia();
    list.forEach((x) => remove(KEY_PLAYBACK(x.id)));
    remove(KEY_RECENT);
  }

  async getPlaybackState(mediaId: string): Promise<SavedPlaybackState | null> {
    const value = objectOrEmpty(read<unknown>(KEY_PLAYBACK(mediaId), null));
    if (typeof value.mediaId !== "string") return null;
    return {
      mediaId: value.mediaId,
      duration: finite(value.duration),
      position: finite(value.position),
      progress: Math.max(0, Math.min(100, finite(value.progress))),
      lastPlayedAt: finite(value.lastPlayedAt),
      completed: value.completed === true,
    };
  }

  async savePlaybackState(state: SavedPlaybackState): Promise<void> {
    write(KEY_PLAYBACK(state.mediaId), state);
  }

  async getSubtitlePreferences(): Promise<SubtitlePreferences> {
    const prefs = objectOrEmpty(read<unknown>(KEY_PREFS, {}));
    return sanitizeSubtitlePreferences(prefs.subtitle);
  }

  async saveSubtitlePreferences(preferences: SubtitlePreferences): Promise<void> {
    const prefs = objectOrEmpty(read<unknown>(KEY_PREFS, {}));
    prefs.subtitle = preferences;
    write(KEY_PREFS, prefs);
  }

  async getPlayerPreferences(): Promise<PlayerPreferences> {
    const prefs = objectOrEmpty(read<unknown>(KEY_PREFS, {}));
    const player = sanitizePlayerPreferences(prefs.player);
    try {
      if (localStorage.getItem(KEY_AUTO_OVERLAY_MIGRATION) !== "1") {
        localStorage.setItem(KEY_AUTO_OVERLAY_MIGRATION, "1");
        if (player.playbackEngine === "compatibility") {
          player.playbackEngine = "auto";
          prefs.player = player;
          write(KEY_PREFS, prefs);
        }
      }
    } catch { /* storage fallback already handled by read/write */ }
    return player;
  }

  async savePlayerPreferences(preferences: PlayerPreferences): Promise<void> {
    const prefs = objectOrEmpty(read<unknown>(KEY_PREFS, {}));
    prefs.player = preferences;
    write(KEY_PREFS, prefs);
  }

  async getSubtitleBinding(mediaId: string): Promise<SavedSubtitleBinding | null> {
    const value = objectOrEmpty(read<unknown>(KEY_SUBTITLE(mediaId), null));
    if (typeof value.mediaId !== "string" || typeof value.subtitleName !== "string" || typeof value.subtitleIdentityId !== "string") return null;
    if (!["srt", "vtt", "ass", "ssa"].includes(String(value.format))) return null;
    return { mediaId: value.mediaId, subtitleName: value.subtitleName, subtitleIdentityId: value.subtitleIdentityId, format: value.format as SavedSubtitleBinding["format"], addedAt: finite(value.addedAt) };
  }

  async saveSubtitleBinding(binding: SavedSubtitleBinding): Promise<void> {
    write(KEY_SUBTITLE(binding.mediaId), binding);
  }

  async removeSubtitleBinding(mediaId: string): Promise<void> {
    remove(KEY_SUBTITLE(mediaId));
  }
}

/** 单例。UI 全程通过 `storage` 访问，不直接碰 localStorage。 */
export const storage = new LocalStorageAdapter();

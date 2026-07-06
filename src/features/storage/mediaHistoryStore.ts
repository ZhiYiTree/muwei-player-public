import { useEffect, useState } from "react";
import { storage } from "./localStorageAdapter";
import type { RecentMediaItem, SavedPlaybackState } from "./storageTypes";
import { assetStorage } from "../assets/indexedDbAssetStorage";

/**
 * mediaHistoryStore —— 最近播放的响应式层。
 *
 * playbackStore 那套模式的复刻：Set<listener> + 广播。
 * UI 通过 useRecentMedia 订阅，storage 变更后自动重渲染。
 * 写操作走 storage 持久化 + 通知订阅者刷新内存。
 */

type Listener = () => void;

class MediaHistoryStore {
  private cache: RecentMediaItem[] | null = null;
  private listeners = new Set<Listener>();

  async getAll(): Promise<RecentMediaItem[]> {
    if (this.cache) return this.cache;
    this.cache = await storage.getRecentMedia();
    return this.cache;
  }

  /** 继续观看：未看完 + 按时间倒序 + 最多 6 个 */
  async getContinueWatching(): Promise<RecentMediaItem[]> {
    const all = await this.getAll();
    return all
      .filter((x) => x.progress < 95)
      .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
      .slice(0, 6);
  }

  /** 最近播放：全部，按时间倒序 */
  async getRecent(): Promise<RecentMediaItem[]> {
    const all = await this.getAll();
    return [...all].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private invalidate() {
    this.cache = null; // 下次读会重新拉
    for (const l of this.listeners) l();
  }

  async upsert(item: RecentMediaItem): Promise<void> {
    await storage.upsertRecentMedia(item);
    this.invalidate();
  }

  async remove(id: string): Promise<void> {
    await storage.removeRecentMedia(id);
    await assetStorage.removePoster(id); // 同步清理缩略图
    this.invalidate();
  }

  async clear(): Promise<void> {
    await storage.clearRecentMedia();
    await assetStorage.clearPosters(); // 同步清理所有缩略图
    this.invalidate();
  }

  async savePlayback(state: SavedPlaybackState): Promise<void> {
    await storage.savePlaybackState(state);
    // 同步更新 recent 列表里的进度
    const all = await this.getAll();
    const idx = all.findIndex((x) => x.id === state.mediaId);
    if (idx >= 0) {
      all[idx] = {
        ...all[idx],
        duration: state.duration,
        lastPosition: state.position,
        progress: state.progress,
        lastPlayedAt: state.lastPlayedAt,
      };
      await storage.upsertRecentMedia(all[idx]);
      this.invalidate();
    }
  }
}

export const mediaHistory = new MediaHistoryStore();

/**
 * React hook：订阅最近播放列表。
 * ponytail: 沿用 playbackStore 的 useState + useEffect 订阅模式，react 19 + vite hmr 下稳定。
 */
export function useRecentMedia(): RecentMediaItem[] {
  const [list, setList] = useState<RecentMediaItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void mediaHistory.getRecent().then((l) => {
        if (!cancelled) setList(l);
      });
    };
    refresh();
    const unsub = mediaHistory.subscribe(refresh);
    return () => { cancelled = true; unsub(); };
  }, []);

  return list;
}

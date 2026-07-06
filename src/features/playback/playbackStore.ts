import { initialState, type PlaybackState, type SubtitleEncoding } from "./playbackTypes";

// 极简订阅式 store。不引入 zustand——一个 Set<listener> 就够。
// ponytail: 状态变更通过 setState 合并 + 广播；UI 用 usePlayback 订阅。

type Listener = (s: PlaybackState) => void;

class PlaybackStore {
  private state: PlaybackState = { ...initialState };
  private listeners = new Set<Listener>();

  get(): PlaybackState {
    return this.state;
  }

  set(patch: Partial<PlaybackState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    l(this.state); // 立即推一次当前值，省去 UI 的初始化竞态
    return () => this.listeners.delete(l);
  }
}

export const playbackStore = new PlaybackStore();

// 便捷 action 包装
export const actions = {
  setPhase: (phase: PlaybackState["phase"]) => playbackStore.set({ phase }),
  setError: (error: string | null) => playbackStore.set({ error, phase: error ? "error" : playbackStore.get().phase }),
  setPlaying: (isPlaying: boolean) => playbackStore.set({ isPlaying, isPaused: !isPlaying }),
  setPosition: (position: number) => playbackStore.set({ position }),
  setDuration: (duration: number) => playbackStore.set({ duration }),
  setVolume: (volume: number) => playbackStore.set({ volume }),
  setMuted: (muted: boolean) => playbackStore.set({ muted }),
  setSpeed: (speed: number) => playbackStore.set({ speed }),
  setTitle: (title: string) => playbackStore.set({ title }),
  setFilePath: (filePath: string | null) => playbackStore.set({ filePath }),
  setSubtitle: (subtitlePath: string | null) => playbackStore.set({ subtitlePath }),
  setEncoding: (subtitleEncoding: SubtitleEncoding) => playbackStore.set({ subtitleEncoding }),
  setEngine: (engine: PlaybackState["engine"]) => playbackStore.set({ engine }),
  setFullscreen: (fullscreen: boolean) => playbackStore.set({ fullscreen }),
  setMpvProcessState: (mpvProcessState: PlaybackState["mpvProcessState"]) => playbackStore.set({ mpvProcessState }),
  setTracks: (tracks: PlaybackState["tracks"]) => playbackStore.set({ tracks }),
  reset: () => playbackStore.set({ ...initialState, volume: playbackStore.get().volume }),
};

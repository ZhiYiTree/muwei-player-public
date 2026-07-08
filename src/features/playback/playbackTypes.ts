import type { LocalFileSource, SubtitleFormat } from "../filesystem/fileSystemTypes";
import type { SubtitlePreferences, VideoFitMode } from "../storage/storageTypes";
import type { PlaybackEngineKind, PlaybackMode } from "./playbackEngineTypes";

// PlaybackAdapter 接口与状态定义
// UI 只与这个抽象通信，不感知底层是 HTML <video> 还是 mpv 子进程。
// 未来切 libmpv / mpv 子进程，只换 adapter 实现，UI 不动。

export type SubtitleEncoding = "auto" | "utf-8" | "gbk" | "big5";
export type PlaybackEngine = PlaybackEngineKind;
export type PlaybackEnginePreference = PlaybackMode;
export type VideoQualityProfile = "balanced" | "quality" | "power-saving";
export type MpvPresentationMode = "quality" | "balanced" | "safe";
export type MpvProcessState =
  | "idle"
  | "starting"
  | "connecting"
  | "ready"
  | "loading"
  | "playing"
  | "paused"
  | "stopping"
  | "exited"
  | "error";

export type PlayerPhase = "empty" | "loading" | "playing" | "error";

export interface PlaybackTrack {
  id: number | string;
  kind: "audio" | "subtitle";
  label: string;
  language: string | null;
  selected: boolean;
}

export interface PlaybackState {
  filePath: string | null;
  title: string;
  phase: PlayerPhase;
  isPlaying: boolean;
  isPaused: boolean;
  duration: number; // 秒
  position: number; // 秒
  volume: number; // 0-130; >100 requires explicit boost consent and engine support
  muted: boolean;
  speed: number; // 0.5 - 5
  hasVideo: boolean;
  hasAudio: boolean;
  subtitlePath: string | null;
  subtitleEncoding: SubtitleEncoding;
  error: string | null;
  engine: PlaybackEngine;
  fullscreen: boolean;
  mpvProcessState: MpvProcessState;
  tracks: PlaybackTrack[];
}

export const initialState: PlaybackState = {
  filePath: null,
  title: "",
  phase: "empty",
  isPlaying: false,
  isPaused: false,
  duration: 0,
  position: 0,
  volume: 65,
  muted: false,
  speed: 1,
  hasVideo: false,
  hasAudio: false,
  subtitlePath: null,
  subtitleEncoding: "auto",
  error: null,
  engine: "html5",
  fullscreen: false,
  mpvProcessState: "idle",
  tracks: [],
};

export interface PlaybackAdapter {
  loadFile(file: LocalFileSource): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  togglePlay(): Promise<void>;
  seek(seconds: number): Promise<void>; // 相对
  seekTo(position: number): Promise<void>; // 绝对
  setVolume(volume: number): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  setSpeed(speed: number): Promise<void>;
  setVideoFitMode(mode: VideoFitMode): Promise<void>;
  loadSubtitle(file: LocalFileSource): Promise<{ format: SubtitleFormat; name: string } | null>;
  setSubtitleEncoding(encoding: SubtitleEncoding): Promise<void>;
  setSubtitlePreferences(preferences: SubtitlePreferences): Promise<void>;
  selectSubtitleTrack(id: number | string | null): Promise<void>;
  selectAudioTrack(id: number | string): Promise<void>;
  toggleFullscreen(): Promise<void>;
  onStateChange(listener: (s: PlaybackState) => void): () => void;
  destroy(): Promise<void>;
}

import { isVideoFile as _isVideo, isSubtitleFile as _isSub, getFileExtension as _ext } from "../filesystem/fileSystemTypes";

export const VIDEO_EXTENSIONS = [".mp4", ".mkv", ".mov", ".avi", ".webm", ".m4v", ".ts", ".m2ts", ".mts", ".m2v", ".vob", ".mpls", ".flv", ".wmv", ".hevc", ".h265"];
export const SUBTITLE_EXTENSIONS = [".srt", ".ass", ".ssa", ".vtt"];

// ponytail: 文件判断的真源在 filesystem/fileSystemTypes，这里 re-export 保持旧 import 不破。
export const isVideoFile = _isVideo;
export const isSubtitleFile = _isSub;
export const getFileExtension = _ext;

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

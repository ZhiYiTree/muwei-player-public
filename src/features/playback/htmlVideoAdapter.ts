import { actions, playbackStore } from "./playbackStore";
import { convertFileSrc, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { isSubtitleFile, type PlaybackAdapter, type PlaybackState, type SubtitleEncoding } from "./playbackTypes";
import { convertSrtToVtt } from "../subtitles/srtToVtt";
import type { LocalFileSource, SubtitleFormat } from "../filesystem/fileSystemTypes";
import type { SubtitlePreferences, VideoFitMode } from "../storage/storageTypes";

/**
 * HTMLVideoAdapter —— 用原生 <video> 实现 PlaybackAdapter。
 *
 * 这是 P0 的可用实现：mp4/webm/mov 真实播放、真实 seek、真实音量、
 * 通过 <track> 挂字幕、原生错误事件。
 *
 * 不依赖 mpv / Rust，浏览器与 Tauri webview 均可运行。
 * 未来 TauriMpvAdapter 落地后，在 usePlayback 的工厂里换一行即可。
 */

type AudioBoostPipeline = {
  context: AudioContext;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
};

const audioBoostPipelines = new WeakMap<HTMLVideoElement, AudioBoostPipeline>();

export class HtmlVideoAdapter implements PlaybackAdapter {
  private video: HTMLVideoElement;
  private track: HTMLTrackElement | null = null;
  private listeners = new Set<(s: PlaybackState) => void>();
  private objectUrl: string | null = null;
  private lastPositionUpdate = 0;
  private audioContext: AudioContext | null = null;
  private audioSource: MediaElementAudioSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private requestedVolume = playbackStore.get().volume;

  constructor(video: HTMLVideoElement) {
    this.video = video;
    this.applyVolume(this.requestedVolume);
    video.muted = false;
    this.bindEvents();
  }

  private bindEvents() {
    const v = this.video;
    v.addEventListener("loadedmetadata", this.onMeta);
    v.addEventListener("timeupdate", this.onTime);
    v.addEventListener("play", this.onPlay);
    v.addEventListener("pause", this.onPause);
    v.addEventListener("ended", this.onEnded);
    v.addEventListener("volumechange", this.onVol);
    v.addEventListener("ratechange", this.onRate);
    v.addEventListener("error", this.onError);
    v.addEventListener("waiting", this.onWaiting);
    v.addEventListener("canplay", this.onCanPlay);
  }

  private onMeta = () => {
    actions.setDuration(this.video.duration || 0);
    // hasAudio 浏览器无标准 API，按 video 元素存在即认为有音轨
    playbackStore.set({ hasVideo: this.video.videoWidth > 0, hasAudio: true });
  };
  private onTime = () => {
    const now = performance.now();
    if (now - this.lastPositionUpdate < 250 && this.video.currentTime < this.video.duration - 0.25) return;
    this.lastPositionUpdate = now;
    actions.setPosition(this.video.currentTime);
  };
  private onPlay = () => { actions.setPlaying(true); actions.setPhase("playing"); };
  private onPause = () => actions.setPlaying(false);
  private onEnded = () => { actions.setPlaying(false); actions.setPosition(this.video.duration || 0); };
  private onVol = () => {
    actions.setVolume(this.requestedVolume > 100 ? this.requestedVolume : Math.round(this.video.volume * 100));
    actions.setMuted(this.video.muted);
  };
  private onRate = () => actions.setSpeed(this.video.playbackRate);
  private onError = () => {
    const code = this.video.error?.code;
    const msg = code === 4 ? "此视频需要兼容播放，正在切换…" : "播放遇到问题，请检查文件是否完整。";
    actions.setError(msg);
  };
  private onWaiting = () => {
    const state = playbackStore.get();
    if (!state.duration || state.phase === "empty" || state.phase === "loading") actions.setPhase("loading");
  };
  private onCanPlay = () => { if (playbackStore.get().phase === "loading") actions.setPhase("playing"); };

  async loadFile(file: LocalFileSource): Promise<void> {
    if (this.track) {
      URL.revokeObjectURL(this.track.src);
      this.video.removeChild(this.track);
      this.track = null;
    }
    playbackStore.set({
      phase: "loading",
      error: null,
      duration: 0,
      position: 0,
      isPlaying: false,
      isPaused: true,
      hasVideo: false,
      hasAudio: false,
      subtitlePath: null,
      title: file.name,
      filePath: file instanceof File ? file.name : file.path,
      engine: "html5",
      tracks: [],
    });
    // 释放上一次的 object URL，避免内存泄漏
    if (this.objectUrl) { URL.revokeObjectURL(this.objectUrl); this.objectUrl = null; }
    const src = file instanceof File ? URL.createObjectURL(file) : convertFileSrc(file.path);
    if (file instanceof File) this.objectUrl = src;
    this.video.src = src;
    this.video.load();
    try {
      await this.video.play();
    } catch {
      // 自动播放策略可能阻止，留给用户点播放
      if (!this.video.error) actions.setPhase("playing");
    }
  }

  async play(): Promise<void> { await this.video.play(); }
  async pause(): Promise<void> { this.video.pause(); }
  async togglePlay(): Promise<void> { this.video.paused ? await this.play() : await this.pause(); }
  async seek(seconds: number): Promise<void> {
    this.video.currentTime = Math.max(0, Math.min(this.video.duration || 0, this.video.currentTime + seconds));
    actions.setPosition(this.video.currentTime);
  }
  async seekTo(position: number): Promise<void> {
    if (this.video.readyState < 2) {
      await new Promise<void>((resolve) => {
        const done = () => {
          window.clearTimeout(timeout);
          this.video.removeEventListener("canplay", done);
          this.video.removeEventListener("error", done);
          resolve();
        };
        const timeout = window.setTimeout(done, 1500);
        this.video.addEventListener("canplay", done, { once: true });
        this.video.addEventListener("error", done, { once: true });
      });
    }
    this.video.currentTime = Math.max(0, Math.min(this.video.duration || 0, position));
    actions.setPosition(this.video.currentTime);
  }
  private ensureGainPipeline() {
    if (this.gainNode) return this.gainNode;
    const existing = audioBoostPipelines.get(this.video);
    if (existing) {
      this.audioContext = existing.context;
      this.audioSource = existing.source;
      this.gainNode = existing.gain;
      return this.gainNode;
    }
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      this.audioContext = this.audioContext ?? new AudioCtor();
      this.audioSource = this.audioSource ?? this.audioContext.createMediaElementSource(this.video);
      this.gainNode = this.audioContext.createGain();
      this.audioSource.connect(this.gainNode);
      this.gainNode.connect(this.audioContext.destination);
      audioBoostPipelines.set(this.video, { context: this.audioContext, source: this.audioSource, gain: this.gainNode });
      return this.gainNode;
    } catch {
      return null;
    }
  }

  private applyVolume(volume: number) {
    const safeVolume = Math.max(0, Math.min(130, volume));
    this.requestedVolume = safeVolume;
    this.video.volume = Math.min(1, safeVolume / 100);
    const gain = safeVolume > 100 ? this.ensureGainPipeline() : this.gainNode;
    if (gain) gain.gain.value = safeVolume > 100 ? safeVolume / 100 : 1;
    if (safeVolume > 100) void this.audioContext?.resume().catch(() => undefined);
    playbackStore.set({ volume: safeVolume });
  }

  async setVolume(volume: number): Promise<void> {
    this.applyVolume(volume);
  }
  async setMuted(muted: boolean): Promise<void> { this.video.muted = muted; }
  async setSpeed(speed: number): Promise<void> { this.video.playbackRate = Math.max(0.5, Math.min(5, speed)); }
  async setVideoFitMode(_mode: VideoFitMode): Promise<void> { /* CSS owns HTML video fitting. */ }

  async loadSubtitle(file: LocalFileSource): Promise<{ format: SubtitleFormat; name: string } | null> {
    // 移除旧 track
    if (this.track) { this.video.removeChild(this.track); this.track = null; }
    const name = file.name;
    const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase() as SubtitleFormat;
    if (ext === "ass" || ext === "ssa") {
      actions.setSubtitle(name);
      return { format: ext, name }; // 浏览器不支持渲染，由 UI 提示
    }
    // srt 转 vtt，vtt 直接用
    let blob: Blob;
    if (ext === "srt") {
      const text = file instanceof File ? await file.text() : await readTextFile(file.path);
      const vtt = convertSrtToVtt(text);
      blob = new Blob([vtt], { type: "text/vtt" });
    } else {
      const text = file instanceof File ? await file.text() : await readTextFile(file.path);
      blob = new Blob([text], { type: "text/vtt" });
    }
    const track = document.createElement("track");
    track.kind = "subtitles";
    track.label = "字幕";
    track.srclang = "zh";
    track.default = true;
    track.src = URL.createObjectURL(blob);
    this.video.appendChild(track);
    this.track = track;
    actions.setSubtitle(name);
    track.addEventListener("load", () => {
      if (this.video.textTracks[0]) this.video.textTracks[0].mode = "showing";
      actions.setTracks([{ id: 0, kind: "subtitle", label: name, language: "zh", selected: true }]);
    }, { once: true });
    return { format: ext, name };
  }

  async setSubtitleEncoding(encoding: SubtitleEncoding): Promise<void> {
    // <video> 的 <track> 由浏览器解码，编码切换对浏览器已加载字幕无效。
    // 这里只记录状态，保留接口。真实编码切换由 mpv adapter 负责。
    actions.setEncoding(encoding);
  }

  async setSubtitlePreferences(preferences: SubtitlePreferences): Promise<void> {
    this.video.dataset.subtitleStyle = preferences.stylePreset;
    this.video.dataset.subtitleSize = preferences.size;
    for (const track of [...this.video.textTracks]) track.mode = preferences.enabled ? "showing" : "disabled";
  }

  async selectSubtitleTrack(id: number | string | null): Promise<void> {
    for (let index = 0; index < this.video.textTracks.length; index += 1) {
      this.video.textTracks[index].mode = id !== null && String(id) === String(index) ? "showing" : "disabled";
    }
    actions.setTracks(playbackStore.get().tracks.map((track) => ({ ...track, selected: id !== null && String(track.id) === String(id) })));
  }

  async selectAudioTrack(): Promise<void> {
    // WebView2 does not expose a stable cross-browser AudioTrack API.
  }

  async toggleFullscreen(): Promise<void> {
    if (isTauri()) {
      const appWindow = getCurrentWindow();
      await appWindow.setFullscreen(!await appWindow.isFullscreen());
      return;
    }
    if (document.fullscreenElement) await document.exitFullscreen?.();
    else await document.documentElement.requestFullscreen?.();
  }

  onStateChange(listener: (s: PlaybackState) => void): () => void {
    return playbackStore.subscribe(listener);
  }

  async destroy(): Promise<void> {
    const v = this.video;
    v.removeEventListener("loadedmetadata", this.onMeta);
    v.removeEventListener("timeupdate", this.onTime);
    v.removeEventListener("play", this.onPlay);
    v.removeEventListener("pause", this.onPause);
    v.removeEventListener("ended", this.onEnded);
    v.removeEventListener("volumechange", this.onVol);
    v.removeEventListener("ratechange", this.onRate);
    v.removeEventListener("error", this.onError);
    v.removeEventListener("waiting", this.onWaiting);
    v.removeEventListener("canplay", this.onCanPlay);
    v.pause();
    this.gainNode = null;
    this.audioSource = null;
    this.audioContext = null;
    if (this.objectUrl) { URL.revokeObjectURL(this.objectUrl); this.objectUrl = null; }
    v.removeAttribute("src");
    v.load();
  }
}

/** 尝试在同目录找同名字幕（浏览器模式拿不到目录，返回 null；Tauri 模式由 Rust 侧扫描） */
export function guessSiblingSubtitle(videoName: string, candidates: string[]): string | null {
  const base = videoName.replace(/\.[^.]+$/, "").toLowerCase();
  const ranked = candidates
    .filter((n) => isSubtitleFile(n))
    .map((n) => {
      const lower = n.toLowerCase();
      const stem = lower.replace(/\.[^.]+$/, "");
      let score = -1;
      if (stem === base) score = 100;
      else if (stem.startsWith(base + ".")) {
        const suffix = stem.slice(base.length + 1);
        if (["zh", "chs", "sc", "zh-cn", "zh-hans"].includes(suffix)) score = 80;
        else score = 40;
      } else if (stem.includes(base)) score = 20;
      // ass > srt > ssa
      const ext = lower.slice(lower.lastIndexOf("."));
      score += ext === ".ass" ? 3 : ext === ".srt" ? 2 : 1;
      return { n, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.n ?? null;
}

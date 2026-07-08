import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { LocalFileSource, SubtitleFormat } from "../filesystem/fileSystemTypes";
import { subtitleFormatOf } from "../filesystem/fileSystemTypes";
import { actions, playbackStore } from "./playbackStore";
import type {
  MpvPresentationMode,
  MpvProcessState,
  PlaybackAdapter,
  PlaybackState,
  PlaybackTrack,
  SubtitleEncoding,
  VideoQualityProfile,
} from "./playbackTypes";
import { DEFAULT_SUBTITLE_PREFS, type SubtitlePreferences, type VideoFitMode } from "../storage/storageTypes";
import { MPV_CAPABILITIES } from "./engineCapabilities";
import { mapSubtitlePreferencesToMpvOptions, shouldPreserveAssStyle } from "../subtitles/subtitleService";
import { playerSessionStore } from "../playerSession/playerSessionStore";

type MpvEvent = {
  event?: string;
  name?: string;
  data?: unknown;
  error?: string;
  reason?: string;
};

type MpvProcessStateEvent = {
  state: MpvProcessState;
  message?: string | null;
};

type MpvDiagnosticProfile = "power-saving" | "balanced" | "high-quality" | "compatibility" | "test";
type PresentationRisk = "low" | "medium" | "high";

export interface MpvDiagnostics {
  engine: "mpv";
  profile: MpvDiagnosticProfile;
  presentationMode: MpvPresentationMode;
  mpvVersion: string | null;
  processState: MpvProcessState;
  voConfigured: boolean | null;
  vo: string | null;
  gpuContext: string | null;
  hwdecCurrent: string | null;
  videoCodec: string | null;
  videoParams: Record<string, unknown> | null;
  width: number | null;
  height: number | null;
  containerFps: number | null;
  estimatedVfFps: number | null;
  displayFps: number | null;
  frameDropCount: number;
  voDropFrameCount: number;
  decoderFrameDropCount: number;
  mistimedFrameCount: number;
  droppedFramesPerMinute: number;
  bitrate: number | null;
  refreshRateHint: number | null;
  presentationRisk: PresentationRisk;
  autoSafeReason: string | null;
  videoSync: string | null;
  interpolation: boolean | null;
  panscan: number | null;
  videoZoom: number | null;
  videoUnscaled: string | boolean | null;
  mediaPath: string | null;
  trackList: unknown[];
  updatedAt: string | null;
  embedded: boolean;
}

const diagnostics: MpvDiagnostics = {
  engine: "mpv",
  profile: "balanced",
  presentationMode: "balanced",
  mpvVersion: null,
  processState: "idle",
  voConfigured: null,
  vo: null,
  gpuContext: null,
  hwdecCurrent: null,
  videoCodec: null,
  videoParams: null,
  width: null,
  height: null,
  containerFps: null,
  estimatedVfFps: null,
  displayFps: null,
  frameDropCount: 0,
  voDropFrameCount: 0,
  decoderFrameDropCount: 0,
  mistimedFrameCount: 0,
  droppedFramesPerMinute: 0,
  bitrate: null,
  refreshRateHint: null,
  presentationRisk: "low",
  autoSafeReason: null,
  videoSync: null,
  interpolation: null,
  panscan: null,
  videoZoom: null,
  videoUnscaled: null,
  mediaPath: null,
  trackList: [],
  updatedAt: null,
  embedded: false,
};

export function getMpvDiagnostics(): MpvDiagnostics {
  return {
    ...diagnostics,
    videoParams: diagnostics.videoParams ? { ...diagnostics.videoParams } : null,
    trackList: [...diagnostics.trackList],
  };
}

function nativePath(file: LocalFileSource): string | null {
  return file instanceof File ? null : file.path;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function diagnosticProfile(profile: string): MpvDiagnosticProfile {
  if (profile === "power-saving" || profile === "balanced") return profile;
  if (profile === "quality") return "high-quality";
  if (profile === "compatibility") return "compatibility";
  return "test";
}

function initialPresentationMode(profile: VideoQualityProfile): MpvPresentationMode {
  if (profile === "power-saving") return "safe";
  return profile === "quality" ? "quality" : "balanced";
}

export class MpvProcessAdapter implements PlaybackAdapter {
  private unlisteners: UnlistenFn[] = [];
  private ready: Promise<void>;
  private profile: VideoQualityProfile;
  private lastPositionUpdate = 0;
  private dropSamples: Array<{ at: number; count: number }> = [];
  private diagnosticTimer: number | null = null;
  private fileLoadedAt = 0;
  private safeTransitionPending = false;
  private safeApplied: boolean;
  private subtitlePreferences: SubtitlePreferences = { ...DEFAULT_SUBTITLE_PREFS };
  private activeSubtitleFormat: "ass" | "ssa" | "text" | null = null;

  constructor(profile: VideoQualityProfile, private readonly videoHostHwnd: number | null = null) {
    this.profile = profile;
    this.safeApplied = profile === "power-saving";
    diagnostics.profile = diagnosticProfile(profile);
    diagnostics.presentationMode = initialPresentationMode(profile);
    diagnostics.embedded = videoHostHwnd !== null;
    this.ready = Promise.all([
      listen<MpvEvent>("mpv-event", ({ payload }) => this.handleEvent(payload)),
      listen<MpvProcessStateEvent>("mpv-process-state", ({ payload }) => this.handleProcessState(payload)),
      listen<string>("mpv-profile", ({ payload }) => {
        diagnostics.profile = diagnosticProfile(payload);
        diagnostics.updatedAt = new Date().toISOString();
      }),
      listen<string>("mpv-window-error", ({ payload }) => actions.setError(payload)),
    ]).then((unlisteners) => { this.unlisteners = unlisteners; });
  }

  static async available(): Promise<boolean> {
    if (!("__TAURI_INTERNALS__" in window)) return false;
    try {
      return await invoke<boolean>("mpv_available");
    } catch {
      return false;
    }
  }

  private async command(command: unknown[]) {
    await this.ready;
    await invoke("mpv_command", { command });
  }

  private handleProcessState(event: MpvProcessStateEvent) {
    diagnostics.processState = event.state;
    diagnostics.updatedAt = new Date().toISOString();
    actions.setMpvProcessState(event.state);
    if (["starting", "connecting", "ready", "loading"].includes(event.state)) actions.setPhase("loading");
    else if (event.state === "playing") {
      actions.setPhase("playing");
      actions.setPlaying(true);
    } else if (event.state === "paused") actions.setPlaying(false);
    else if (event.state === "stopping" || event.state === "exited") actions.setPlaying(false);
    else if (event.state === "error") actions.setError(event.message || "兼容播放遇到问题，请重新打开文件。");
  }

  private updateDiagnostic(name: string, data: unknown) {
    const number = finite(data);
    if (name === "vo-configured" && typeof data === "boolean") diagnostics.voConfigured = data;
    else if (name === "current-vo") diagnostics.vo = typeof data === "string" ? data : null;
    else if (name === "current-gpu-context") diagnostics.gpuContext = typeof data === "string" ? data : null;
    else if (name === "mpv-version") diagnostics.mpvVersion = typeof data === "string" ? data : null;
    else if (name === "hwdec-current") diagnostics.hwdecCurrent = typeof data === "string" ? data : null;
    else if (name === "video-codec") diagnostics.videoCodec = typeof data === "string" ? data : null;
    else if (name === "video-params") {
      diagnostics.videoParams = data && typeof data === "object" ? data as Record<string, unknown> : null;
      diagnostics.width = finite(diagnostics.videoParams?.w ?? diagnostics.videoParams?.dw);
      diagnostics.height = finite(diagnostics.videoParams?.h ?? diagnostics.videoParams?.dh);
    }
    else if (name === "path") diagnostics.mediaPath = typeof data === "string" ? data : null;
    else if (name === "track-list") {
      diagnostics.trackList = Array.isArray(data) ? data : [];
      actions.setTracks(this.normalizeTracks(diagnostics.trackList));
      const selected = diagnostics.trackList.find((item) => item && typeof item === "object" && (item as Record<string, unknown>).type === "sub" && (item as Record<string, unknown>).selected === true) as Record<string, unknown> | undefined;
      const codec = String(selected?.codec ?? "").toLowerCase();
      this.activeSubtitleFormat = codec.includes("ass") ? "ass" : codec.includes("ssa") ? "ssa" : selected ? "text" : null;
      void this.applySubtitlePreferences().catch(() => undefined);
    }
    else if (name === "container-fps") diagnostics.containerFps = number;
    else if (name === "estimated-vf-fps") diagnostics.estimatedVfFps = number;
    else if (name === "display-fps") {
      diagnostics.displayFps = number;
      diagnostics.refreshRateHint = number;
    }
    else if (name === "frame-drop-count" && number !== null) diagnostics.frameDropCount = number;
    else if (name === "vo-drop-frame-count" && number !== null) diagnostics.voDropFrameCount = number;
    else if (name === "decoder-frame-drop-count" && number !== null) diagnostics.decoderFrameDropCount = number;
    else if (name === "mistimed-frame-count" && number !== null) diagnostics.mistimedFrameCount = number;
    else if (name === "video-bitrate") diagnostics.bitrate = number;
    else if (name === "video-sync") diagnostics.videoSync = typeof data === "string" ? data : null;
    else if (name === "interpolation" && typeof data === "boolean") diagnostics.interpolation = data;
    else if (name === "panscan") diagnostics.panscan = number;
    else if (name === "video-zoom") diagnostics.videoZoom = number;
    else if (name === "video-unscaled") diagnostics.videoUnscaled = typeof data === "string" || typeof data === "boolean" ? data : null;
    diagnostics.updatedAt = new Date().toISOString();
  }

  private resetDropWindow() {
    this.dropSamples = [{ at: performance.now(), count: diagnostics.frameDropCount }];
    diagnostics.droppedFramesPerMinute = 0;
  }

  private sampleDropRate() {
    const now = performance.now();
    this.dropSamples.push({ at: now, count: diagnostics.frameDropCount });
    const cutoff = now - 30_000;
    while (this.dropSamples.length > 2 && this.dropSamples[1].at <= cutoff) this.dropSamples.shift();
    const first = this.dropSamples[0];
    const last = this.dropSamples[this.dropSamples.length - 1];
    const elapsedSeconds = (last.at - first.at) / 1000;
    diagnostics.droppedFramesPerMinute = elapsedSeconds > 0
      ? Math.max(0, ((last.count - first.count) / elapsedSeconds) * 60)
      : 0;
    diagnostics.updatedAt = new Date().toISOString();
    void this.evaluatePresentationRisk();
  }

  private startDiagnosticSampling() {
    if (this.diagnosticTimer !== null) window.clearInterval(this.diagnosticTimer);
    this.fileLoadedAt = performance.now();
    this.resetDropWindow();
    this.diagnosticTimer = window.setInterval(() => this.sampleDropRate(), 10_000);
    void this.evaluatePresentationRisk();
  }

  private async evaluatePresentationRisk() {
    const displayFps = diagnostics.displayFps ?? 0;
    const videoFps = diagnostics.estimatedVfFps ?? diagnostics.containerFps ?? 0;
    const elapsed = (performance.now() - this.fileLoadedAt) / 1000;
    let reason: string | null = null;
    if ((diagnostics.height ?? 0) >= 2160 && displayFps >= 120) reason = "4k-high-refresh";
    else if (videoFps >= 50 && displayFps >= 120) reason = "high-frame-rate-high-refresh";
    else if (elapsed >= 20 && diagnostics.droppedFramesPerMinute > 3) reason = "vo-drop-rate";

    if (this.profile === "power-saving") {
      diagnostics.presentationMode = "safe";
      playerSessionStore.setPresentationMode("safe");
      diagnostics.presentationRisk = "low";
      diagnostics.autoSafeReason = "user-selected-power-saving";
      return;
    }
    if (this.safeApplied) {
      diagnostics.presentationMode = "safe";
      playerSessionStore.setPresentationMode("safe");
      diagnostics.presentationRisk = "low";
      return;
    }
    if (!reason) {
      diagnostics.presentationRisk = displayFps >= 120 || videoFps >= 50 ? "medium" : "low";
      return;
    }
    diagnostics.presentationRisk = "high";
    if (this.profile === "quality" || this.safeTransitionPending) return;

    this.safeTransitionPending = true;
    try {
      await invoke("set_mpv_presentation_mode", { mode: "safe" });
      this.safeApplied = true;
      diagnostics.presentationMode = "safe";
      playerSessionStore.setPresentationMode("safe");
      diagnostics.presentationRisk = "low";
      diagnostics.autoSafeReason = reason;
      this.resetDropWindow();
      window.dispatchEvent(new CustomEvent("lumi:mpv-auto-safe", { detail: { reason } }));
    } catch {
      diagnostics.presentationRisk = "high";
      diagnostics.autoSafeReason = `${reason}:apply-failed`;
    } finally {
      this.safeTransitionPending = false;
      diagnostics.updatedAt = new Date().toISOString();
    }
  }

  private handleProperty(name: string, data: unknown) {
    this.updateDiagnostic(name, data);
    const number = finite(data);
    if (name === "time-pos" && number !== null) {
      const now = performance.now();
      if (now - this.lastPositionUpdate >= 250) {
        this.lastPositionUpdate = now;
        actions.setPosition(number);
      }
    }
    else if (name === "duration" && number !== null) actions.setDuration(number);
    else if (name === "pause" && typeof data === "boolean") actions.setPlaying(!data);
    else if (name === "volume" && number !== null) actions.setVolume(Math.round(number));
    else if (name === "mute" && typeof data === "boolean") actions.setMuted(data);
    else if (name === "speed" && number !== null) actions.setSpeed(number);
    else if (name === "media-title" && typeof data === "string") actions.setTitle(data);
    else if (name === "video-params") playbackStore.set({ hasVideo: Boolean(data) });
    else if (name === "audio-params") playbackStore.set({ hasAudio: Boolean(data) });
    else if (name === "fullscreen" && typeof data === "boolean") actions.setFullscreen(data);

    if (["video-params", "display-fps", "container-fps", "estimated-vf-fps"].includes(name)) {
      void this.evaluatePresentationRisk();
    }
  }

  private handleEvent(event: MpvEvent) {
    if (event.event === "property-change" && event.name) this.handleProperty(event.name, event.data);
    else if (event.event === "start-file") actions.setPhase("loading");
    else if (event.event === "file-loaded") {
      actions.setPhase("playing");
      this.startDiagnosticSampling();
    }
    else if (event.event === "end-file" && event.reason === "error") actions.setError("这个视频没有成功打开，请检查文件是否完整。");
    else if (event.event === "end-file") {
      const duration = playbackStore.get().duration;
      actions.setPlaying(false);
      if (duration > 0) actions.setPosition(duration);
    }
  }

  private normalizeTracks(rawTracks: unknown[]): PlaybackTrack[] {
    const counts = { audio: 0, subtitle: 0 };
    return rawTracks.flatMap((candidate) => {
      if (!candidate || typeof candidate !== "object") return [];
      const track = candidate as Record<string, unknown>;
      const kind = track.type === "audio" ? "audio" : track.type === "sub" ? "subtitle" : null;
      if (!kind || (typeof track.id !== "number" && typeof track.id !== "string")) return [];
      counts[kind] += 1;
      const language = typeof track.lang === "string" ? track.lang : null;
      const title = typeof track.title === "string" && track.title.trim() ? track.title.trim() : null;
      return [{
        id: track.id,
        kind,
        label: title ?? language?.toUpperCase() ?? `${kind === "audio" ? "音轨" : "字幕"} ${counts[kind]}`,
        language,
        selected: track.selected === true,
      }];
    });
  }

  async loadFile(file: LocalFileSource): Promise<void> {
    const path = nativePath(file);
    if (!path) {
      actions.setError("此视频需要在 Windows 安装版中打开。");
      return;
    }
    await this.ready;
    this.safeApplied = this.profile === "power-saving";
    this.safeTransitionPending = false;
    Object.assign(diagnostics, {
      engine: "mpv",
      profile: diagnosticProfile(this.profile),
      presentationMode: initialPresentationMode(this.profile),
      processState: "starting",
      voConfigured: null,
      vo: null,
      gpuContext: null,
      hwdecCurrent: null,
      videoCodec: null,
      videoParams: null,
      width: null,
      height: null,
      containerFps: null,
      estimatedVfFps: null,
      displayFps: null,
      frameDropCount: 0,
      voDropFrameCount: 0,
      decoderFrameDropCount: 0,
      mistimedFrameCount: 0,
      droppedFramesPerMinute: 0,
      bitrate: null,
      refreshRateHint: null,
      presentationRisk: "low",
      autoSafeReason: this.profile === "power-saving" ? "user-selected-power-saving" : null,
      videoSync: null,
      interpolation: null,
      panscan: null,
      videoZoom: null,
      videoUnscaled: null,
      mediaPath: null,
      trackList: [],
      updatedAt: new Date().toISOString(),
      embedded: this.videoHostHwnd !== null,
    });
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
      filePath: path,
      engine: "mpv",
      mpvProcessState: "starting",
    });
    try {
      await invoke("start_mpv", {
        filePath: path,
        qualityProfile: this.profile,
        videoHostHwnd: this.videoHostHwnd,
      });
      await this.applySubtitlePreferences();
    } catch (error) {
      actions.setError(typeof error === "string" ? error : "无法启动兼容播放。");
    }
  }

  async play() { await this.command(["set_property", "pause", false]); }
  async pause() { await this.command(["set_property", "pause", true]); }
  async togglePlay() { await (playbackStore.get().isPlaying ? this.pause() : this.play()); }
  async seek(seconds: number) { await this.command(["seek", seconds, "relative"]); }
  async seekTo(position: number) { await this.command(["seek", Math.max(0, position), "absolute"]); }
  async setVolume(volume: number) { await this.command(["set_property", "volume", Math.max(0, Math.min(130, volume))]); }
  async setMuted(muted: boolean) { await this.command(["set_property", "mute", muted]); }
  async setSpeed(speed: number) { await this.command(["set_property", "speed", Math.max(0.5, Math.min(5, speed))]); }
  async setVideoFitMode(mode: VideoFitMode) {
    await this.command(["set_property", "video-zoom", 0]);
    await this.command(["set_property", "panscan", mode === "fill" ? 1 : 0]);
    await this.command(["set_property", "video-unscaled", mode === "original" ? "yes" : "no"]);
  }
  async toggleFullscreen() {
    if (this.videoHostHwnd !== null) {
      const appWindow = getCurrentWindow();
      await appWindow.setFullscreen(!await appWindow.isFullscreen());
      return;
    }
    await this.command(["cycle", "fullscreen"]);
  }

  async loadSubtitle(file: LocalFileSource): Promise<{ format: SubtitleFormat; name: string } | null> {
    const path = nativePath(file);
    const format = subtitleFormatOf(file.name);
    if (!path || !format) return null;
    await this.command(["sub-add", path, "select"]);
    this.activeSubtitleFormat = format === "ass" || format === "ssa" ? format : "text";
    await this.applySubtitlePreferences();
    actions.setSubtitle(path);
    return { format, name: file.name };
  }

  async setSubtitleEncoding(encoding: SubtitleEncoding) {
    const codepage = encoding === "gbk" ? "cp936" : encoding === "big5" ? "big5" : encoding;
    await this.command(["set_property", "sub-codepage", codepage]);
    actions.setEncoding(encoding);
  }

  async setSubtitlePreferences(preferences: SubtitlePreferences) {
    this.subtitlePreferences = { ...preferences };
    if (!["ready", "loading", "playing", "paused"].includes(diagnostics.processState)) return;
    await this.applySubtitlePreferences();
  }

  private async applySubtitlePreferences() {
    const prefs = this.subtitlePreferences;
    await this.command(["set_property", "sub-visibility", prefs.enabled]);
    await this.command(["set_property", "sub-ass-override", prefs.overrideAssStyle ? "force" : "no"]);
    if (shouldPreserveAssStyle(this.activeSubtitleFormat, prefs)) return;
    for (const [property, value] of mapSubtitlePreferencesToMpvOptions(prefs, MPV_CAPABILITIES)) {
      await this.command(["set_property", property, value]);
    }
  }

  async selectSubtitleTrack(id: number | string | null) {
    await this.command(["set_property", "sid", id === null ? "no" : Number(id)]);
  }

  async selectAudioTrack(id: number | string) {
    await this.command(["set_property", "aid", Number(id)]);
  }

  onStateChange(listener: (state: PlaybackState) => void) { return playbackStore.subscribe(listener); }

  async destroy() {
    if (this.diagnosticTimer !== null) window.clearInterval(this.diagnosticTimer);
    this.diagnosticTimer = null;
    if ("__TAURI_INTERNALS__" in window) {
      try { await invoke("stop_mpv"); } catch { /* process may already be gone */ }
    }
    this.unlisteners.forEach((unlisten) => unlisten());
    this.unlisteners = [];
  }
}

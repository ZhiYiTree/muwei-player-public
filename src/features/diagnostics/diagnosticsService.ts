import { invoke, isTauri } from "@tauri-apps/api/core";
import { getFilePickerDiagnostics } from "../filesystem/tauriFileSystemAdapter";
import { playerSessionStore } from "../playerSession/playerSessionStore";
import { getMpvDiagnostics } from "../playback/mpvProcessAdapter";
import { storage } from "../storage/localStorageAdapter";
import { getSubtitleFallbackMode, getSubtitleStylePreset } from "../subtitles/subtitleService";
import type { SubtitleFormat } from "../filesystem/fileSystemTypes";

function fileName(path: string | null): string | null {
  if (!path) return null;
  return path.split(/[\\/]/).pop() || null;
}

function sanitizedTracks(tracks: unknown[]) {
  return tracks.map((candidate) => {
    if (!candidate || typeof candidate !== "object") return candidate;
    const track = candidate as Record<string, unknown>;
    return {
      id: track.id,
      type: track.type,
      title: track.title,
      lang: track.lang,
      codec: track.codec,
      selected: track.selected,
      external: track.external,
    };
  });
}

export class DiagnosticsService {
  async collect() {
    let appVersion = "browser-preview";
    if (isTauri()) {
      try {
        const { getVersion } = await import("@tauri-apps/api/app");
        appVersion = await getVersion();
      } catch {
        appVersion = "unavailable";
      }
    }

    const video = document.createElement("video");
    const session = playerSessionStore.get();
    const playerMounted = Boolean(document.querySelector(".player-screen"));
    const preferences = await storage.getPlayerPreferences();
    const subtitlePreferences = await storage.getSubtitlePreferences();
    const mpv = getMpvDiagnostics();
    const selectedSubtitle = mpv.trackList.find((candidate) => {
      if (!candidate || typeof candidate !== "object") return false;
      const track = candidate as Record<string, unknown>;
      return track.type === "sub" && track.selected === true;
    }) as Record<string, unknown> | undefined;
    const subtitleCodec = String(selectedSubtitle?.codec ?? "").toLowerCase();
    const subtitleType = subtitleCodec.includes("ass")
      ? "ass"
      : subtitleCodec.includes("ssa")
        ? "ssa"
        : subtitleCodec || (session.subtitleTracks.length ? "text" : null);
    const subtitleFormat: SubtitleFormat | null = subtitleType === "ass" || subtitleType === "ssa"
      ? subtitleType
      : subtitleType === "webvtt"
        ? "vtt"
        : subtitleType
          ? "srt"
          : null;
    const subtitleFallbackMode = subtitleFormat
      ? getSubtitleFallbackMode(subtitleFormat, session.capabilities, subtitlePreferences)
      : null;

    let videoHostState: "absent" | "hidden" | "visible" = "absent";
    let videoHostRect: { x: number; y: number; width: number; height: number } | null = null;
    let dpiScale = window.devicePixelRatio;
    let displayInfo: { monitorCount: number; current: { width: number; height: number; scaleFactor: number } | null } | null = null;
    if (isTauri()) {
      try {
        const host = await invoke<{ visible: boolean; bounds: { x: number; y: number; width: number; height: number } } | null>("video_host_info");
        videoHostState = host ? (host.visible ? "visible" : "hidden") : "absent";
        videoHostRect = host?.bounds ?? null;
      } catch {
        videoHostState = "absent";
      }
      try {
        const { availableMonitors, currentMonitor, getCurrentWindow } = await import("@tauri-apps/api/window");
        const [monitors, monitor, scaleFactor] = await Promise.all([
          availableMonitors(),
          currentMonitor(),
          getCurrentWindow().scaleFactor(),
        ]);
        dpiScale = scaleFactor;
        displayInfo = {
          monitorCount: monitors.length,
          current: monitor ? { width: monitor.size.width, height: monitor.size.height, scaleFactor: monitor.scaleFactor } : null,
        };
      } catch {
        displayInfo = null;
      }
    }

    let storageAvailable = false;
    try {
      const key = "lumi:diagnostics";
      localStorage.setItem(key, "1");
      localStorage.removeItem(key);
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }

    return {
      appVersion,
      engine: playerMounted ? session.engine : "idle",
      playbackMode: preferences.playbackEngine,
      capabilities: playerMounted ? session.capabilities : null,
      presentationMode: playerMounted ? (session.presentationMode ?? mpv.presentationMode) : null,
      videoHostState,
      videoHostRect,
      dpiScale,
      displayInfo,
      refreshRateHint: mpv.refreshRateHint,
      mpvProcessState: mpv.processState,
      mpvVersion: mpv.mpvVersion,
      vo: mpv.vo,
      gpuContext: mpv.gpuContext,
      hwdecCurrent: mpv.hwdecCurrent,
      videoCodec: mpv.videoCodec,
      width: mpv.width,
      height: mpv.height,
      containerFps: mpv.containerFps,
      displayFps: mpv.displayFps,
      frameDropCount: mpv.frameDropCount,
      decoderFrameDropCount: mpv.decoderFrameDropCount,
      droppedFramesPerMinute: mpv.droppedFramesPerMinute,
      autoSafeReason: mpv.autoSafeReason,
      subtitleType: playerMounted ? subtitleType : null,
      subtitleTrackCount: session.subtitleTracks.length,
      audioTrackCount: session.audioTracks.length,
      currentSubtitleStyle: subtitlePreferences.stylePreset,
      effectiveSubtitleStyle: subtitleFallbackMode === "native-authored" ? "authored" : getSubtitleStylePreset(subtitlePreferences, session.capabilities),
      subtitleFallbackMode,
      currentSubtitlePosition: subtitlePreferences.position,
      currentSubtitleSize: subtitlePreferences.size,
      mediaName: playerMounted ? (session.source?.name ?? fileName(mpv.mediaPath)) : null,
      filePicker: getFilePickerDiagnostics(),
      userAgent: navigator.userAgent,
      pictureInPicture: document.pictureInPictureEnabled && "requestPictureInPicture" in HTMLVideoElement.prototype,
      codecs: {
        h264: video.canPlayType('video/mp4; codecs="avc1.42E01E"'),
        hevc: video.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0"'),
        vp9: video.canPlayType('video/webm; codecs="vp9"'),
      },
      localStorage: storageAvailable,
      indexedDb: typeof indexedDB !== "undefined",
      mpv: { ...mpv, mediaPath: fileName(mpv.mediaPath), trackList: sanitizedTracks(mpv.trackList) },
    };
  }
}

export const diagnosticsService = new DiagnosticsService();

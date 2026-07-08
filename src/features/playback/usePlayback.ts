import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { LocalFileSource } from "../filesystem/fileSystemTypes";
import { getFileExtension } from "../filesystem/fileSystemTypes";
import { HtmlVideoAdapter } from "./htmlVideoAdapter";
import { MpvProcessAdapter } from "./mpvProcessAdapter";
import { choosePlaybackEngine } from "./playbackEngine";
import { createSeekController } from "./seekController";
import { createPlaybackCommandService } from "./playbackCommandService";
import { actions as storeActions, playbackStore } from "./playbackStore";
import { playerSessionStore } from "../playerSession/playerSessionStore";
import type {
  PlaybackAdapter,
  PlaybackEngine,
  PlaybackEnginePreference,
  PlaybackState,
  SubtitleEncoding,
  PlaybackTrack,
  VideoQualityProfile,
} from "./playbackTypes";
import type { VideoFitMode } from "../storage/storageTypes";

type PlaybackOptions = {
  enginePreference: PlaybackEnginePreference;
  qualityProfile: VideoQualityProfile;
  videoHostHwnd?: number | null;
  videoFitMode: VideoFitMode;
};

export function usePlayback(videoRef: React.RefObject<HTMLVideoElement | null>, options: PlaybackOptions) {
  const adapter = useRef<PlaybackAdapter | null>(null);
  const engine = useRef<PlaybackEngine>("html5");
  const activeProfile = useRef<VideoQualityProfile | null>(null);
  const activeVideoHostHwnd = useRef<number | null>(null);
  const currentFile = useRef<LocalFileSource | null>(null);
  const htmlDecodeFallbackSource = useRef<string | null>(null);
  const optionsRef = useRef(options);
  const [mpvAvailable, setMpvAvailable] = useState(false);
  const seekController = useRef<ReturnType<typeof createSeekController> | null>(null);
  const commandService = useRef<ReturnType<typeof createPlaybackCommandService> | null>(null);
  optionsRef.current = options;
  if (!seekController.current) {
    seekController.current = createSeekController({
      getPosition: () => playbackStore.get().position,
      getDuration: () => playbackStore.get().duration,
      optimisticUpdate: storeActions.setPosition,
      commit: (position) => adapter.current?.seekTo(position),
    });
  }
  if (!commandService.current) {
    commandService.current = createPlaybackCommandService({
      getState: () => playbackStore.get(),
      togglePlay: () => adapter.current?.togglePlay(),
      seekController: seekController.current,
      setSpeed: (speed) => adapter.current?.setSpeed(speed),
    });
  }

  useEffect(() => {
    void MpvProcessAdapter.available().then(setMpvAvailable);
  }, []);

  useEffect(() => {
    if (!videoRef.current) return;
    const instance = new HtmlVideoAdapter(videoRef.current);
    adapter.current = instance;
    engine.current = "html5";
    activeProfile.current = null;
    return () => {
      seekController.current?.cancel();
      const active = adapter.current;
      adapter.current = null;
      void active?.destroy();
    };
  }, [videoRef]);

  const switchAdapter = useCallback(async (target: PlaybackEngine, profile: VideoQualityProfile) => {
    const videoHostHwnd = optionsRef.current.videoHostHwnd ?? null;
    if (adapter.current && engine.current === target && (target !== "mpv" || (activeProfile.current === profile && activeVideoHostHwnd.current === videoHostHwnd))) return adapter.current;
    seekController.current?.cancel();
    await adapter.current?.destroy();
    if (target === "mpv") {
      adapter.current = new MpvProcessAdapter(profile, videoHostHwnd);
    } else {
      if (!videoRef.current) throw new Error("视频元素尚未就绪");
      adapter.current = new HtmlVideoAdapter(videoRef.current);
    }
    engine.current = target;
    activeProfile.current = target === "mpv" ? profile : null;
    activeVideoHostHwnd.current = target === "mpv" ? videoHostHwnd : null;
    storeActions.setEngine(target);
    if (target === "html5") storeActions.setMpvProcessState("idle");
    return adapter.current;
  }, [videoRef]);

  useEffect(() => {
    let disposed = false;
    const unsubscribe = playbackStore.subscribe((state) => {
      if (state.phase !== "error" || !state.error?.includes("兼容播放")) return;
      const file = currentFile.current;
      if (!file || file instanceof File) return;
      if (engine.current !== "html5" || optionsRef.current.enginePreference !== "auto") return;
      if (htmlDecodeFallbackSource.current === file.path) return;
      htmlDecodeFallbackSource.current = file.path;

      void (async () => {
        const canUseMpv = mpvAvailable || await MpvProcessAdapter.available();
        if (disposed || !canUseMpv || currentFile.current !== file) return;
        if (!mpvAvailable) setMpvAvailable(true);
        playbackStore.set({ phase: "loading", error: null, engine: "mpv" });
        const instance = await switchAdapter("mpv", optionsRef.current.qualityProfile);
        if (disposed || currentFile.current !== file) return;
        await instance.loadFile(file);
        await instance.setVolume(state.volume);
        await instance.setMuted(state.muted);
        await instance.setSpeed(state.speed);
        await instance.setVideoFitMode(optionsRef.current.videoFitMode);
        if (state.position > 0) await instance.seekTo(state.position);
      })().catch(() => undefined);
    });
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [mpvAvailable, switchAdapter]);

  const loadFile = useCallback(async (
    file: LocalFileSource,
    preference = optionsRef.current.enginePreference,
    profile = optionsRef.current.qualityProfile,
  ) => {
    if (!videoRef.current) return;
    seekController.current?.cancel();
    currentFile.current = file;
    htmlDecodeFallbackSource.current = null;
    playerSessionStore.setSource(file);
    playerSessionStore.setPresentationMode(profile === "power-saving" ? "safe" : profile === "quality" ? "quality" : "balanced");
    let target = choosePlaybackEngine(file, preference, videoRef.current);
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
      engine: target,
    });
    let canUseMpv = mpvAvailable;
    if (target === "mpv" && !canUseMpv) {
      canUseMpv = await MpvProcessAdapter.available();
      if (canUseMpv) setMpvAvailable(true);
    }
    if (target === "mpv" && !canUseMpv) {
      if (preference === "compatibility") {
        storeActions.setError("此视频需要兼容播放，请使用完整安装版 Lumi Player。");
        return;
      }
      target = "html5";
    }
    const instance = await switchAdapter(target, profile);
    await instance.loadFile(file);
    const state = playbackStore.get();
    await instance.setVolume(state.volume);
    await instance.setMuted(state.muted);
    await instance.setSpeed(state.speed);
    await instance.setVideoFitMode(optionsRef.current.videoFitMode);
  }, [mpvAvailable, switchAdapter, videoRef]);

  const switchEngine = useCallback(async (target: PlaybackEngine, file: LocalFileSource, position: number) => {
    const snapshot = playbackStore.get();
    try {
      const instance = await switchAdapter(target, optionsRef.current.qualityProfile);
      await instance.loadFile(file);
      await instance.setVolume(snapshot.volume);
      await instance.setMuted(snapshot.muted);
      await instance.setSpeed(snapshot.speed);
      await instance.setVideoFitMode(optionsRef.current.videoFitMode);
      if (position > 0) await instance.seekTo(position);
      return playbackStore.get().phase !== "error";
    } catch {
      return false;
    }
  }, [switchAdapter]);

  const loadSubtitle = useCallback(async (file: LocalFileSource) => {
    const wantsMpv = [".ass", ".ssa"].includes(getFileExtension(file.name));
    if (wantsMpv && engine.current === "html5" && optionsRef.current.enginePreference === "auto" && mpvAvailable && currentFile.current) {
      const position = playbackStore.get().position;
      const instance = await switchAdapter("mpv", optionsRef.current.qualityProfile);
      await instance.loadFile(currentFile.current);
      if (position > 0) await instance.seekTo(position);
    }
    return adapter.current?.loadSubtitle(file);
  }, [mpvAvailable, switchAdapter]);

  const boundActions = useMemo(() => ({
    loadFile,
    play: () => adapter.current?.play(),
    pause: () => adapter.current?.pause(),
    togglePlay: () => commandService.current?.playPause(),
    seek: (seconds: number) => commandService.current?.seekBy(seconds),
    seekTo: (seconds: number) => commandService.current?.seekTo(seconds),
    setVolume: (volume: number) => adapter.current?.setVolume(volume),
    setMuted: (muted: boolean) => adapter.current?.setMuted(muted),
    setSpeed: (speed: number) => adapter.current?.setSpeed(speed),
    setVideoFitMode: (mode: VideoFitMode) => adapter.current?.setVideoFitMode(mode),
    switchEngine,
    loadSubtitle,
    setEncoding: (encoding: SubtitleEncoding) => adapter.current?.setSubtitleEncoding(encoding),
    setSubtitlePreferences: (preferences: import("../storage/storageTypes").SubtitlePreferences) => adapter.current?.setSubtitlePreferences(preferences),
    selectSubtitleTrack: (id: PlaybackTrack["id"] | null) => adapter.current?.selectSubtitleTrack(id),
    selectAudioTrack: (id: PlaybackTrack["id"]) => adapter.current?.selectAudioTrack(id),
    toggleFullscreen: () => adapter.current?.toggleFullscreen(),
  }), [loadFile, loadSubtitle, switchEngine]);

  return { adapter, actions: boundActions, commandService: commandService.current, mpvAvailable };
}

const subscribe = (notify: () => void) => playbackStore.subscribe(() => notify());

export function usePlaybackSelector<T>(selector: (state: PlaybackState) => T): T {
  const getSnapshot = useCallback(() => selector(playbackStore.get()), [selector]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

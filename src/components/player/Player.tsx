import { ArrowLeft, Captions, Info, PictureInPicture2, SlidersHorizontal, Volume2, VolumeX, Maximize2, Minimize2, ChevronLeft, ChevronRight, ListVideo } from "lucide-react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import type { PlaybackCommandService } from "../../features/playback/playbackCommandService";
import { useAdaptiveGlass } from "../../features/glass/useAdaptiveGlass";
import { usePictureInPicture } from "../../features/playback/usePictureInPicture";
import { formatTime, isSubtitleFile, isVideoFile, type PlaybackEnginePreference, type VideoQualityProfile } from "../../features/playback/playbackTypes";
import { usePlayback } from "../../features/playback/usePlayback";
import { useTemporarySpeedBoost } from "../../features/playback/useTemporarySpeedBoost";
import { usePlaybackShortcuts } from "../../features/playback/usePlaybackShortcuts";
import { useTrackpadGestures } from "../../features/playback/useTrackpadGestures";
import { usePlayerSessionSelector } from "../../features/playerSession/usePlayerSession";
import { playerSessionStore } from "../../features/playerSession/playerSessionStore";
import { playbackStore } from "../../features/playback/playbackStore";
import { assetStorage } from "../../features/assets/indexedDbAssetStorage";
import { SidePanel, type PanelKind } from "../panels/SidePanel";
import { IconButton } from "../ui/IconButton";
import { LumiLineIcon } from "../ui/LumiLineIcon";
import { LumiGlassButton, LumiGlassSurface, LumiLiquidGlassGroup } from "../glass";
import { FloatingControls } from "./FloatingControls";
import { PlayerControlCenter } from "./PlayerControlCenter";
import { PlayerChrome } from "./PlayerChrome";
import { VideoSurface } from "./VideoSurface";
import { toast } from "../ui/Toast";
import { createSourceIdentity, type LocalFileSource } from "../../features/filesystem/fileSystemTypes";
import { fs } from "../../features/filesystem/fileSystemAdapter";
import { mediaHistory } from "../../features/storage/mediaHistoryStore";
import { storage } from "../../features/storage/localStorageAdapter";
import { useSubtitlePreferences, usePlayerPreferences } from "../../features/storage/usePersistentSettings";
import { POS_CN, POS_CN_REV, SIZE_CN, SIZE_CN_REV, type PlayerPreferences, type VideoFitMode } from "../../features/storage/storageTypes";
import { useVideoHost } from "../../features/videoHost/useVideoHost";
import { getSubtitleSafeArea } from "../../features/subtitles/subtitleService";

type Props = {
  pendingFile: LocalFileSource | null;
  pendingSubtitle: LocalFileSource | null;
  resumeHint: { expectedId: string; expectedPosition: number } | null;
  onOpenFile: (file: LocalFileSource) => void;
  onBack: () => void;
};

function getGestureIcon(kind: string | null, text: string) {
  if (kind === "seek") {
    if (text.includes("后退")) return <ChevronLeft size={15} />;
    return <ChevronRight size={15} />;
  }
  if (kind === "volume") {
    if (text.includes("0%") || text.includes("静音")) return <VolumeX size={15} />;
    return <Volume2 size={15} />;
  }
  if (kind === "fullscreen") {
    if (text.includes("进入")) return <Maximize2 size={15} />;
    return <Minimize2 size={15} />;
  }
  return null;
}

const SAVE_INTERVAL_MS = 5000;
export function Player({ pendingFile, pendingSubtitle, resumeHint, onOpenFile, onBack }: Props) {
  const playerRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoHostRef = useRef<HTMLDivElement | null>(null);
  const { prefs: subPrefs, update: updateSubPrefs } = useSubtitlePreferences();
  const { prefs: playerPrefs, update: updatePlayerPrefs, loaded: prefsLoaded } = usePlayerPreferences();
  const playbackEngine = usePlayerSessionSelector((state) => state.engine);
  const capabilities = usePlayerSessionSelector((state) => state.capabilities);
  const videoHost = useVideoHost(videoHostRef, capabilities.supportsVideoHost);
  const { actions, commandService, mpvAvailable } = usePlayback(videoRef, {
    enginePreference: playerPrefs.playbackEngine,
    qualityProfile: playerPrefs.videoQuality,
    videoHostHwnd: videoHost.hwnd,
    videoFitMode: playerPrefs.videoFitMode,
  });

  const showControlsRef = useRef<() => void>(() => {});
  const showGestureFeedbackRef = useRef<(feedback: { text: string; kind?: string | null }) => void>(() => {});

  const commandServiceWrapper = useMemo<PlaybackCommandService>(() => {
    return {
      ...commandService,
      seekBy(seconds) {
        commandService.seekBy(seconds);
        showControlsRef.current?.();
        showGestureFeedbackRef.current?.({ kind: "seek", text: `${seconds > 0 ? "前进" : "后退"} ${Math.abs(seconds)} 秒` });
      }
    };
  }, [commandService]);
  const phase = usePlayerSessionSelector((state) => state.status);
  const title = usePlayerSessionSelector((state) => state.title);
  const duration = usePlayerSessionSelector((state) => state.duration);
  const position = usePlayerSessionSelector((state) => state.position);
  const isPlaying = usePlayerSessionSelector((state) => state.isPlaying);
  const isPaused = usePlayerSessionSelector((state) => state.isPaused);
  const volume = usePlayerSessionSelector((state) => state.volume);
  const muted = usePlayerSessionSelector((state) => state.muted);
  const speed = usePlayerSessionSelector((state) => state.speed);
  const error = usePlayerSessionSelector((state) => state.error);
  const subtitleTracks = usePlayerSessionSelector((state) => state.subtitleTracks);
  const audioTracks = usePlayerSessionSelector((state) => state.audioTracks);
  const [panel, setPanel] = useState<PanelKind | "controls" | null>(null);
  const [activePanelKind, setActivePanelKind] = useState<PanelKind>("subtitles");

  const pendingPanelRef = useRef<PanelKind | "controls" | null>(null);
  const panelTransitionTimeoutRef = useRef<number | undefined>(undefined);

  const changePanel = useCallback((nextPanel: PanelKind | "controls" | null) => {
    if (panelTransitionTimeoutRef.current) {
      window.clearTimeout(panelTransitionTimeoutRef.current);
      panelTransitionTimeoutRef.current = undefined;
    }

    if (panel && nextPanel && panel !== nextPanel) {
      // Swapping panels: close the active one first, wait for exit animation (290ms), then open new one
      pendingPanelRef.current = nextPanel;
      setPanel(null);

      panelTransitionTimeoutRef.current = window.setTimeout(() => {
        setPanel(pendingPanelRef.current);
        pendingPanelRef.current = null;
        panelTransitionTimeoutRef.current = undefined;
      }, 290);
    } else {
      pendingPanelRef.current = null;
      setPanel(nextPanel);
    }
  }, [panel]);

  useEffect(() => {
    return () => {
      if (panelTransitionTimeoutRef.current) {
        window.clearTimeout(panelTransitionTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (panel === "subtitles" || panel === "info" || panel === "playlist") {
      setActivePanelKind(panel);
    }
  }, [panel]);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [autoLoad, setAutoLoad] = useState(true);
  const [delay, setDelay] = useState(0);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState(0);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);
  const [gestureHud, setGestureHud] = useState<{ text: string; kind: string | null } | null>(null);
  const [gestureHudVisible, setGestureHudVisible] = useState(false);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const gestureTimer = useRef<number | undefined>(undefined);
  const loadedMediaId = useRef<string | null>(null);
  const autoAdvancedMediaId = useRef<string | null>(null);
  const checkedSubtitleMediaId = useRef<string | null>(null);
  const capturedPosterMediaIds = useRef(new Set<string>());
  const pausePosterMediaIds = useRef(new Set<string>());
  const returnToMpvAfterPip = useRef(false);
  const pipPosition = useRef(0);
  const restoredRef = useRef(false);
  const pictureInPicture = usePictureInPicture(videoRef);
  const temporaryBoost = useTemporarySpeedBoost({ commands: commandServiceWrapper });

  const subtitleSize = SIZE_CN[subPrefs.size];
  const subtitlePosition = POS_CN[subPrefs.position];
  const encoding = subPrefs.encoding;
  const fitMode = playerPrefs.videoFitMode;
  const sleepTimerLabel = sleepTimerEndsAt ? `剩余 ${Math.max(1, Math.ceil((sleepTimerEndsAt - Date.now()) / 60000))} 分钟` : null;
  const volumeMax = playerPrefs.volumeBoostConsent && capabilities.supportsVolumeBoost ? 130 : 100;
  useEffect(() => playerSessionStore.setSubtitlePreferences(subPrefs), [subPrefs]);
  useEffect(() => playerSessionStore.setVideoFitMode(fitMode), [fitMode]);
  const adaptiveGlass = useAdaptiveGlass(videoRef, {
    controlsVisible,
    playing: isPlaying,
    panelOpen: Boolean(panel),
    fullscreen,
    intensity: playerPrefs.glassIntensity,
    mediaKey: loadedMediaId.current ?? undefined,
    enabled: capabilities.supportsFrameTintSampling,
  });
  const ambientSample = adaptiveGlass.samples.bottom;
  const subtitleReadability = ambientSample.complexity > 0.56 ? "complex" : ambientSample.luminance > 0.66 ? "bright" : "calm";
  const ambientRgb = ambientSample.averageRgb ?? [52, 58, 70];
  const brightTint = ambientRgb.map((value) => Math.round(value + (255 - value) * 0.45)).join(" ");
  const playerStyle = {
    "--frame-tint": ambientRgb.join(" "),
    "--frame-tint-bright": brightTint,
    "--ambient-luminance": ambientSample.luminance,
  } as CSSProperties;
  const chromeLowCost = adaptiveGlass.lowCost || capabilities.supportsVideoHost;

  const captureNativePoster = useCallback(async (mediaId: string, force = false) => {
    if (!force && capturedPosterMediaIds.current.has(mediaId)) return;
    if (playbackEngine !== "mpv") return;
    if (!force) capturedPosterMediaIds.current.add(mediaId);
    const { captureMpvPoster } = await import("../../features/assets/mpvPosterCapture");
    const result = await captureMpvPoster(mediaId, { force });
    if (!result) {
      if (!force) capturedPosterMediaIds.current.delete(mediaId);
      return;
    }
    const existing = await mediaHistory.getAll();
    const prev = existing.find((item) => item.id === mediaId);
    if (!prev) return;
    await mediaHistory.upsert({ ...prev, posterKey: result.posterKey, posterTint: result.tint });
  }, [playbackEngine]);

  // 应用播放器偏好
  useEffect(() => {
    if (!prefsLoaded || !videoRef.current) return;
    void actions.setVolume(Math.min(volumeMax, playerPrefs.volume));
    void actions.setMuted(playerPrefs.muted);
    void actions.setSpeed(playerPrefs.speed);
    if (playerPrefs.lastPanel) setPanel(playerPrefs.lastPanel as PanelKind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // 加载文件
  useEffect(() => {
    if (!pendingFile || !prefsLoaded || !videoHost.ready) return;
    const mediaId = createSourceIdentity(pendingFile).id;
    if (loadedMediaId.current === mediaId) return;
    restoredRef.current = false;
    autoAdvancedMediaId.current = null;
    checkedSubtitleMediaId.current = null;
    loadedMediaId.current = mediaId;
    setSubtitleName(null);
    void actions.loadFile(pendingFile);
  }, [pendingFile, prefsLoaded, videoHost.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // 元数据就绪：恢复进度 + 写最近播放 + 生成缩略图
  useEffect(() => {
    const currentPlayback = playbackStore.get();
    if (currentPlayback.duration !== duration || currentPlayback.title !== title) return;
    if (!duration || !pendingFile || title !== pendingFile.name || !loadedMediaId.current || restoredRef.current) return;
    const mediaId = loadedMediaId.current;
    restoredRef.current = true;
    void (async () => {
      // 优先用 App 传来的 resumeHint（重选匹配成功）
      if (resumeHint && resumeHint.expectedId === mediaId) {
        await actions.seekTo(resumeHint.expectedPosition);
        restoredRef.current = true;
      } else {
        const saved = await storage.getPlaybackState(mediaId);
        if (saved && saved.progress < 95 && saved.position > 1) {
          await actions.seekTo(saved.position);
          toast(`已从 ${formatTime(saved.position)} 继续播放`);
        }
      }
      const savedPosRaw = resumeHint?.expectedId === mediaId
        ? resumeHint.expectedPosition
        : (await storage.getPlaybackState(mediaId))?.position ?? 0;
      const savedPos = Math.max(0, Math.min(duration, savedPosRaw));
      const progress = duration > 0 ? Math.min(100, (savedPos / duration) * 100) : 0;
      // 先查是否已有 posterKey/tint
      const existing = await mediaHistory.getAll();
      const prev = existing.find((x) => x.id === mediaId);
      const hasPosterAsset = prev?.posterKey ? Boolean(await assetStorage.getPoster(mediaId)) : false;
      await mediaHistory.upsert({
        id: mediaId,
        title,
        fileName: pendingFile?.name || title,
        filePath: pendingFile instanceof File ? undefined : pendingFile.path,
        fileSize: pendingFile instanceof File ? pendingFile.size : pendingFile?.size,
        duration,
        lastPosition: savedPos,
        progress,
        lastPlayedAt: Date.now(),
        addedAt: prev?.addedAt ?? Date.now(),
        posterKey: hasPosterAsset ? prev?.posterKey : undefined,
        posterTint: prev?.posterTint,
      });
      // 缩略图生成：安装版兼容播放优先等真实播放帧；轻量播放仍用 hidden-video 截帧。
      if (!hasPosterAsset && !(isTauri() && playbackEngine === "mpv")) {
        const { generatePoster } = await import("../../features/assets/thumbnailGenerator");
        const result = await generatePoster(pendingFile, mediaId);
        if (result) {
          await mediaHistory.upsert({
            id: mediaId,
            title,
            fileName: pendingFile?.name || title,
            fileSize: pendingFile instanceof File ? pendingFile.size : pendingFile?.size,
            duration,
            lastPosition: savedPos,
            progress,
            lastPlayedAt: Date.now(),
            addedAt: prev?.addedAt ?? Date.now(),
            posterKey: result.posterKey,
            posterTint: result.tint,
          });
        }
      }
    })();
  }, [duration, title]); // eslint-disable-line react-hooks/exhaustive-deps

  // 自动加载同名字幕 / App 传来的字幕
  useEffect(() => {
    if (!pendingFile || !duration) return;
    void (async () => {
      if (pendingSubtitle) {
        if (checkedSubtitleMediaId.current === loadedMediaId.current) return;
        checkedSubtitleMediaId.current = loadedMediaId.current;
        await loadSubtitleFile(pendingSubtitle);
        return;
      }
      // 查历史字幕绑定
      const mediaId = loadedMediaId.current;
      if (!mediaId || checkedSubtitleMediaId.current === mediaId) return;
      checkedSubtitleMediaId.current = mediaId;
      const binding = await storage.getSubtitleBinding(mediaId);
      if (binding) {
        toast(`上次使用字幕：${binding.subtitleName}。由于浏览器安全限制，请重新选择字幕文件。`);
      }
    })();
  }, [duration, pendingSubtitle]); // eslint-disable-line react-hooks/exhaustive-deps

  // mpv 路径不额外解码视频，播放稳定后顺手截当前帧作为首页封面。
  useEffect(() => {
    const mediaId = loadedMediaId.current;
    if (!isTauri() || playbackEngine !== "mpv" || !mediaId || !duration || !isPlaying) return;
    const firstTimer = window.setTimeout(() => {
      void captureNativePoster(mediaId);
    }, 1600);
    const retryTimer = window.setTimeout(() => {
      void captureNativePoster(mediaId);
    }, 5200);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearTimeout(retryTimer);
    };
  }, [captureNativePoster, duration, isPlaying, playbackEngine]);

  // 用户暂停的位置通常更有代表性，用它覆盖 4 秒默认封面的机会留给同一套缓存逻辑。
  useEffect(() => {
    const mediaId = loadedMediaId.current;
    if (!isTauri() || playbackEngine !== "mpv" || !mediaId || !isPaused || position < 2) return;
    if (pausePosterMediaIds.current.has(mediaId)) return;
    pausePosterMediaIds.current.add(mediaId);
    void captureNativePoster(mediaId, true);
  }, [captureNativePoster, isPaused, playbackEngine, position]);

  // 进度自动保存
  const saveProgress = useCallback(async () => {
    const mediaId = loadedMediaId.current;
    const playback = playbackStore.get();
    if (!mediaId || !playback.duration) return;
    const progress = (playback.position / playback.duration) * 100;
    const completed = progress >= 95 || (!playback.isPlaying && playback.position >= playback.duration - 1);
    await mediaHistory.savePlayback({
      mediaId,
      duration: playback.duration,
      position: playback.position,
      progress,
      lastPlayedAt: Date.now(),
      completed,
    });
  }, []);

  const handleOpenFile = useCallback(async () => {
    await saveProgress();
    const picked = await fs.pickVideoFile();
    if (!picked) return;
    onOpenFile(picked.file);
  }, [onOpenFile, saveProgress]);

  const handlePictureInPicture = useCallback(async () => {
    if (!pictureInPicture.supported) {
      toast("当前环境暂不支持系统画中画");
      return;
    }
    if (playbackEngine === "mpv") {
      if (!pendingFile) return;
      const position = playbackStore.get().position;
      pipPosition.current = position;
      const switched = await actions.switchEngine("html5", pendingFile, position);
      if (!switched || !await pictureInPicture.enter()) {
        await actions.switchEngine("mpv", pendingFile, position);
        toast("当前视频无法进入系统画中画");
        return;
      }
      returnToMpvAfterPip.current = true;
      toast("已切换到系统画中画");
      return;
    }
    if (!await pictureInPicture.toggle()) toast("系统画中画操作失败，请稍后重试");
  }, [actions, pendingFile, pictureInPicture, playbackEngine]);

  useEffect(() => {
    if (pictureInPicture.active || !returnToMpvAfterPip.current || !pendingFile) return;
    returnToMpvAfterPip.current = false;
    const videoPosition = videoRef.current?.currentTime ?? 0;
    const position = Math.max(videoPosition, playbackStore.get().position, pipPosition.current);
    pipPosition.current = position;
    void actions.switchEngine("mpv", pendingFile, position);
  }, [actions, pendingFile, pictureInPicture.active]);

  const setFitMode = useCallback((mode: VideoFitMode) => {
    updatePlayerPrefs({ videoFitMode: mode });
    void actions.setVideoFitMode(mode);
  }, [actions, updatePlayerPrefs]);

  useEffect(() => {
    if (!isPlaying || !duration) return;
    const id = window.setInterval(() => void saveProgress(), SAVE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [isPlaying, duration, saveProgress]);

  useEffect(() => {
    if (!duration || !loadedMediaId.current) return;
    if (isPaused || (!isPlaying && playbackStore.get().position >= duration - 1)) {
      void saveProgress();
    }
  }, [isPaused, isPlaying, duration, saveProgress]);

  useEffect(() => {
    const onUnload = () => { void saveProgress(); };
    window.addEventListener("beforeunload", onUnload);
    return () => { window.removeEventListener("beforeunload", onUnload); void saveProgress(); };
  }, [saveProgress]);

  useEffect(() => {
    if (!prefsLoaded || !isTauri()) return;
    void getCurrentWindow().setAlwaysOnTop(playerPrefs.alwaysOnTop).catch(() => undefined);
  }, [playerPrefs.alwaysOnTop, prefsLoaded]);

  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    const id = window.setTimeout(() => {
      void actions.pause();
      setSleepTimerMinutes(0);
      setSleepTimerEndsAt(null);
      toast("睡眠定时器已暂停播放");
    }, Math.max(0, sleepTimerEndsAt - Date.now()));
    return () => window.clearTimeout(id);
  }, [actions, sleepTimerEndsAt]);

  useEffect(() => {
    if (!playerPrefs.continuousPlayback || !duration || isPlaying || position < duration - 0.75) return;
    const mediaId = loadedMediaId.current;
    if (!mediaId || autoAdvancedMediaId.current === mediaId) return;
    autoAdvancedMediaId.current = mediaId;
    void (async () => {
      await saveProgress();
      const recent = await mediaHistory.getRecent();
      const currentIndex = recent.findIndex((item) => item.id === mediaId);
      const candidates = currentIndex >= 0 ? recent.slice(currentIndex + 1) : recent;
      for (const item of candidates) {
        if (!item.filePath || !fs.openVideoPath) continue;
        const picked = await fs.openVideoPath(item.filePath);
        if (!picked) continue;
        toast(`继续播放：${item.title}`);
        onOpenFile(picked.file);
        return;
      }
      toast("最近播放列表没有可连续播放的下一个文件");
    })();
  }, [duration, isPlaying, onOpenFile, playerPrefs.continuousPlayback, position, saveProgress]);

  // 偏好持久化
  useEffect(() => { if (prefsLoaded) updatePlayerPrefs({ volume }); }, [volume]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (prefsLoaded) updatePlayerPrefs({ muted }); }, [muted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (prefsLoaded && !temporaryBoost.active) updatePlayerPrefs({ speed }); }, [speed, temporaryBoost.active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (prefsLoaded) updatePlayerPrefs({ lastPanel: panel === "subtitles" || panel === "info" ? panel : null }); }, [panel]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!prefsLoaded || !videoHost.error || playerPrefs.compatibilityNoticeSeen) return;
    toast("此视频已使用兼容播放。");
    updatePlayerPrefs({ compatibilityNoticeSeen: true });
  }, [playerPrefs.compatibilityNoticeSeen, prefsLoaded, updatePlayerPrefs, videoHost.error]);

  useEffect(() => {
    const onAutoSafe = () => {
      if (playerPrefs.autoSafeNoticeSeen) return;
      toast("已为高刷新率视频启用稳定呈现");
      updatePlayerPrefs({ autoSafeNoticeSeen: true });
    };
    window.addEventListener("lumi:mpv-auto-safe", onAutoSafe);
    return () => window.removeEventListener("lumi:mpv-auto-safe", onAutoSafe);
  }, [playerPrefs.autoSafeNoticeSeen, updatePlayerPrefs]);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    window.clearTimeout(timer.current);
    if (playerPrefs.controlsAutoHide && isPlaying && !panel) {
      timer.current = window.setTimeout(() => setControlsVisible(false), fullscreen ? 1700 : 2300);
    }
  }, [fullscreen, isPlaying, panel, playerPrefs.controlsAutoHide]);

  const hideControlsSoon = useCallback(() => {
    window.clearTimeout(timer.current);
    if (playerPrefs.controlsAutoHide && isPlaying && !panel) {
      timer.current = window.setTimeout(() => setControlsVisible(false), fullscreen ? 260 : 720);
    }
  }, [fullscreen, isPlaying, panel, playerPrefs.controlsAutoHide]);

  const toggleFullscreen = useCallback(async () => {
    await actions.toggleFullscreen();
    if (isTauri()) setFullscreen(await getCurrentWindow().isFullscreen());
  }, [actions]);

  const changeAlwaysOnTop = useCallback((enabled: boolean) => {
    updatePlayerPrefs({ alwaysOnTop: enabled });
    if (!isTauri()) return;
    void getCurrentWindow().setAlwaysOnTop(enabled).then(() => {
      toast(enabled ? "窗口已置顶" : "窗口置顶已关闭");
    }).catch(() => toast("窗口置顶操作失败"));
  }, [updatePlayerPrefs]);

  const changeSleepTimer = useCallback((minutes: number) => {
    setSleepTimerMinutes(minutes);
    if (minutes <= 0) {
      setSleepTimerEndsAt(null);
      toast("睡眠定时器已关闭");
      return;
    }
    setSleepTimerEndsAt(Date.now() + minutes * 60_000);
    toast(`${minutes} 分钟后停止播放`);
  }, []);

  const changeVolumeBoostConsent = useCallback((enabled: boolean) => {
    if (enabled) {
      if (!capabilities.supportsVolumeBoost) {
        toast("当前播放方式暂不支持音量增强");
        return;
      }
      const confirmed = window.confirm("音量增强会把音量提高到 130%，可能导致响度突变或轻微失真。是否启用？");
      if (!confirmed) return;
      updatePlayerPrefs({ volumeBoostConsent: true });
      toast("音量增强已启用");
      return;
    }
    updatePlayerPrefs({ volumeBoostConsent: false });
    if (volume > 100) void actions.setVolume(100);
    toast("音量增强已关闭");
  }, [actions, capabilities.supportsVolumeBoost, updatePlayerPrefs, volume]);

  const showGestureFeedback = useCallback((feedback: { text: string; kind?: string | null }) => {
    let deducedKind: string | null = feedback.kind ?? null;
    if (!deducedKind) {
      if (feedback.text.includes("秒")) deducedKind = "seek";
      else if (feedback.text.includes("音量")) deducedKind = "volume";
      else if (feedback.text.includes("全屏")) deducedKind = "fullscreen";
    }
    setGestureHud({ text: feedback.text, kind: deducedKind });
    setGestureHudVisible(true);
    window.clearTimeout(gestureTimer.current);
    gestureTimer.current = window.setTimeout(() => {
      setGestureHudVisible(false);
    }, 760);
  }, []);

  const handleSeekRelative = useCallback((seconds: number) => {
    commandService.seekBy(seconds);
    showControls();
    showGestureFeedback({ kind: "seek", text: `${seconds > 0 ? "前进" : "后退"} ${Math.abs(seconds)} 秒` });
  }, [commandService, showControls, showGestureFeedback]);

  useTrackpadGestures(playerRef, commandService, () => void toggleFullscreen(), {
    volume,
    volumeMax,
    fullscreen,
    setVolume: (value) => {
      void actions.setVolume(value);
      if (muted && value > 0) void actions.setMuted(false);
    },
    onFeedback: showGestureFeedback,
  });

  useEffect(() => {
    if (!isTauri()) {
      const sync = () => setFullscreen(Boolean(document.fullscreenElement));
      document.addEventListener("fullscreenchange", sync);
      return () => document.removeEventListener("fullscreenchange", sync);
    }
    const appWindow = getCurrentWindow();
    let unlisten: (() => void) | undefined;
    const sync = () => void appWindow.isFullscreen().then(setFullscreen);
    sync();
    void appWindow.onResized(sync).then((stop) => { unlisten = stop; });
    return () => unlisten?.();
  }, []);

  showControlsRef.current = showControls;
  showGestureFeedbackRef.current = showGestureFeedback;

  usePlaybackShortcuts({
    commands: commandServiceWrapper,
    temporaryBoost,
    volume,
    volumeMax,
    muted,
    speed,
    fullscreen,
    panel,
    openFile: () => void handleOpenFile(),
    toggleFullscreen: () => void toggleFullscreen(),
    setVolume: (value) => void actions.setVolume(value),
    setMuted: (value) => void actions.setMuted(value),
    togglePanel: (kind) => setPanel((current) => current === kind ? null : kind),
    closePanel: () => setPanel(null),
  });

  useEffect(() => {
    temporaryBoost.cancel(true);
  }, [pendingFile, playbackEngine]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    showControls();
  }, [showControls]);

  useEffect(() => {
    return () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(gestureTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    void actions.setSubtitlePreferences(subPrefs);
  }, [actions, playbackEngine, prefsLoaded, subPrefs]);

  // HTML video subtitles: apply the existing preference to real WebVTT cues.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !subtitleName) return;
    const line = getSubtitleSafeArea(subPrefs.position, controlsVisible || Boolean(panel));
    const applyPosition = () => {
      for (const track of [...video.textTracks]) {
        for (const cue of [...(track.cues ?? [])]) {
          if (cue instanceof VTTCue) {
            cue.snapToLines = false;
            cue.line = line;
          }
        }
        if (track.mode === "showing") {
          track.mode = "hidden";
          track.mode = "showing";
        }
      }
    };
    applyPosition();
    const id = window.setTimeout(applyPosition, 100);
    return () => window.clearTimeout(id);
  }, [controlsVisible, panel, subtitleName, subPrefs.position]);

  // 字幕加载：支持 srt/vtt，ass/ssa 提示
  const loadSubtitleFile = useCallback(async (file: LocalFileSource) => {
    const result = await actions.loadSubtitle(file);
    if (!result) return;
    setSubtitleName(result.name);
    if ((result.format === "ass" || result.format === "ssa") && !capabilities.supportsAss) {
      toast("当前播放环境不渲染 ASS 特效字幕，请使用兼容优先");
    } else {
      toast(`已加载字幕：${result.name}`);
    }
    // 持久化绑定
    const mediaId = loadedMediaId.current;
    if (mediaId) {
      const id = createSourceIdentity(file).id;
      await storage.saveSubtitleBinding({ mediaId, subtitleName: file.name, subtitleIdentityId: id, format: result.format, addedAt: Date.now() });
    }
  }, [actions]);

  const handleAddSubtitle = useCallback(async () => {
    const picked = await fs.pickSubtitleFile();
    if (!picked) return;
    await loadSubtitleFile(picked.file);
  }, [loadSubtitleFile]);

  const handleRemoveSubtitle = useCallback(async () => {
    if (subtitleName) {
      await actions.selectSubtitleTrack(null);
      setSubtitleName(null);
      const mediaId = loadedMediaId.current;
      if (mediaId) await storage.removeSubtitleBinding(mediaId);
      toast("已移除字幕");
    }
  }, [actions, subtitleName]);

  const onSize = (v: string) => updateSubPrefs({ size: SIZE_CN_REV[v] ?? "standard" });
  const onPosition = (v: string) => updateSubPrefs({ position: POS_CN_REV[v] ?? "low" });
  const onEncoding = (v: string) => {
    const enc = (v === "自动检测（推荐）" || v === "auto" ? "auto" : v.toLowerCase()) as typeof encoding;
    updateSubPrefs({ encoding: enc });
    void actions.setEncoding(enc);
  };
  const changePlaybackEngine = async (value: PlaybackEnginePreference) => {
    temporaryBoost.cancel(true);
    updatePlayerPrefs({ playbackEngine: value });
    if (!pendingFile) return;
    await saveProgress();
    await actions.loadFile(pendingFile, value, playerPrefs.videoQuality);
  };
  const changeVideoQuality = async (value: VideoQualityProfile) => {
    temporaryBoost.cancel(true);
    updatePlayerPrefs({ videoQuality: value });
    if (!capabilities.supportsVideoHost || !pendingFile) return;
    await saveProgress();
    await actions.loadFile(pendingFile, "compatibility", value);
  };
  const effectiveFullscreen = fullscreen;
  const pipSupported = pictureInPicture.supported && (capabilities.supportsPip || playbackEngine === "mpv");

  return (
    <main
      ref={playerRef}
      className={`player-screen ${isPlaying ? "is-playing" : ""} ${controlsVisible ? "controls-visible" : "controls-hidden"} ${capabilities.supportsVideoHost && videoHost.hwnd ? "is-native-compat" : ""} ${panel ? "has-open-panel" : ""}`}
      data-glass-cost={adaptiveGlass.lowCost ? "low" : "full"}
      style={playerStyle}
      onMouseMove={showControls}
      onMouseLeave={hideControlsSoon}
      onClick={showControls}
      onPointerDown={showControls}
      onContextMenu={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("textarea, select, [contenteditable='true'], input:not([type]), input[type='text'], input[type='search'], input[type='number'], input[type='password'], input[type='email'], input[type='url'], input[type='tel']")) return;
        event.preventDefault();
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = [...(e.dataTransfer.files ?? [])];
        const video = files.find((f) => isVideoFile(f.name));
        const sub = files.find((f) => isSubtitleFile(f.name));
        if (video) return;
        e.stopPropagation();
        if (sub) void loadSubtitleFile(sub);
      }}
    >
      <VideoSurface videoRef={videoRef} videoHostRef={videoHostRef} phase={phase} error={error} nativeVideo={capabilities.supportsVideoHost} fitMode={fitMode} subtitleSize={subPrefs.size} subtitleStyle={subPrefs.stylePreset} subtitleReadability={subtitleReadability} />
      <PlayerChrome boostActive={temporaryBoost.active}>
      <LumiGlassSurface className={`gesture-hud ${gestureHudVisible ? "is-visible" : ""}`} preset="chrome" sample={adaptiveGlass.samples.bottom} lowCost={chromeLowCost} playing={isPlaying}>
        <div className="gesture-hud-content">
          {gestureHud && getGestureIcon(gestureHud.kind, gestureHud.text)}
          <span>{gestureHud?.text}</span>
        </div>
      </LumiGlassSurface>
      <header className="top-overlay">
        <LumiGlassSurface className="title-cluster" preset="chrome" sample={adaptiveGlass.samples["top-left"]} lowCost={chromeLowCost} playing={isPlaying}>
          <IconButton label="返回首页" onClick={() => { temporaryBoost.cancel(true); onBack(); }}><ArrowLeft size={27} /></IconButton>
          <strong>{title || "未选择视频"}</strong>
        </LumiGlassSurface>
        <div className="top-actions">
            <LumiLiquidGlassGroup className="top-tools" preset="chrome" sample={adaptiveGlass.samples["top-right"]} lowCost={chromeLowCost} playing={isPlaying}>
            <LumiGlassButton data-liquid-cell aria-label="设置" title="播放器控制中心" aria-pressed={panel === "controls"} active={panel === "controls"} onClick={() => changePanel(panel === "controls" ? null : "controls")}><SlidersHorizontal size={20} /><span>设置</span></LumiGlassButton>
            <LumiGlassButton data-liquid-cell aria-label="列表" title="文件与历史列表" aria-pressed={panel === "playlist"} active={panel === "playlist"} onClick={() => changePanel(panel === "playlist" ? null : "playlist")}><ListVideo size={20} /><span>列表</span></LumiGlassButton>
            <LumiGlassButton data-liquid-cell aria-label="字幕" title="字幕" aria-pressed={panel === "subtitles"} active={panel === "subtitles"} onClick={() => changePanel(panel === "subtitles" ? null : "subtitles")}><Captions size={20} /><span>字幕</span></LumiGlassButton>
            <LumiGlassButton data-liquid-cell aria-label="信息" title="信息" aria-pressed={panel === "info"} active={panel === "info"} onClick={() => changePanel(panel === "info" ? null : "info")}><Info size={20} /><span>信息</span></LumiGlassButton>
          </LumiLiquidGlassGroup>
            <LumiGlassSurface className="top-tool-satellite" preset="chrome" sample={adaptiveGlass.samples["top-right"]} lowCost={chromeLowCost} interactive playing={isPlaying}>
            <LumiGlassButton aria-label="画中画" title={pipSupported ? "画中画" : "当前播放模式暂不支持系统画中画"} aria-disabled={!pipSupported} aria-pressed={pictureInPicture.active} className={`pip-button ${!pipSupported ? "pip-button--unsupported" : `pip-button--${pictureInPicture.state}`}`} active={pictureInPicture.active} onClick={() => void handlePictureInPicture()}><PictureInPicture2 size={23} /></LumiGlassButton>
          </LumiGlassSurface>
        </div>
      </header>

      <SidePanel
        open={panel === "subtitles" || panel === "info" || panel === "playlist"}
        kind={activePanelKind}
        onClose={() => changePanel(null)}
        size={subtitleSize}
        position={subtitlePosition}
        autoLoad={autoLoad}
        delay={delay}
        encoding={encoding}
        subtitleName={subtitleName}
        enabled={subPrefs.enabled}
        stylePreset={subPrefs.stylePreset}
        overrideAssStyle={subPrefs.overrideAssStyle}
        subtitleTracks={subtitleTracks}
        onAddSubtitle={() => void handleAddSubtitle()}
        onRemoveSubtitle={() => void handleRemoveSubtitle()}
        onSize={onSize}
        onPosition={onPosition}
        onAutoLoad={setAutoLoad}
        onDelay={setDelay}
        onEncoding={onEncoding}
        onEnabled={(enabled) => updateSubPrefs({ enabled })}
        onStylePreset={(stylePreset) => updateSubPrefs({ stylePreset })}
        onOverrideAssStyle={(overrideAssStyle) => updateSubPrefs({ overrideAssStyle })}
        onSubtitleTrack={(id) => void actions.selectSubtitleTrack(id)}
        glassSample={adaptiveGlass.samples.panel}
        glassIntensity={adaptiveGlass.intensity}
        playing={isPlaying}
        lowCost={chromeLowCost}
        supportsAss={capabilities.supportsAss}
        pendingFile={pendingFile}
        onOpenFile={onOpenFile}
      />

      <PlayerControlCenter
        open={panel === "controls"}
        speed={speed}
        fitMode={fitMode}
        glassIntensity={adaptiveGlass.intensity}
        glassSample={adaptiveGlass.samples.panel}
        playing={isPlaying}
        lowCost={chromeLowCost}
        playbackEngine={playerPrefs.playbackEngine}
        videoQuality={playerPrefs.videoQuality}
        mpvAvailable={mpvAvailable}
        audioTracks={audioTracks}
        alwaysOnTop={playerPrefs.alwaysOnTop}
        continuousPlayback={playerPrefs.continuousPlayback}
        volumeBoostConsent={playerPrefs.volumeBoostConsent}
        supportsVolumeBoost={capabilities.supportsVolumeBoost}
        sleepTimerMinutes={sleepTimerMinutes}
        sleepTimerLabel={sleepTimerLabel}
        onClose={() => changePanel(null)}
        onOpenFile={() => void handleOpenFile()}
        onSpeed={temporaryBoost.setUserSpeed}
        onFitMode={setFitMode}
        onGlassIntensity={(value) => updatePlayerPrefs({ glassIntensity: value })}
        onPlaybackEngine={(value) => void changePlaybackEngine(value)}
        onVideoQuality={(value) => void changeVideoQuality(value)}
        onAudioTrack={(id) => void actions.selectAudioTrack(id)}
        onAlwaysOnTop={changeAlwaysOnTop}
        onContinuousPlayback={(enabled) => updatePlayerPrefs({ continuousPlayback: enabled })}
        onVolumeBoostConsent={changeVolumeBoostConsent}
        onSleepTimer={changeSleepTimer}
      />

      <FloatingControls
        fullscreen={effectiveFullscreen}
        onPlay={commandService.playPause}
        onSeekRelative={handleSeekRelative}
        onSeekTo={commandService.seekTo}
        onVolume={(v) => void actions.setVolume(v)}
        onMute={() => void actions.setMuted(!muted)}
        onFullscreen={() => void toggleFullscreen()}
        volumeMax={volumeMax}
        glassSample={adaptiveGlass.samples.bottom}
        glassIntensity={adaptiveGlass.intensity}
        playing={isPlaying}
        lowCost={chromeLowCost}
      />
      </PlayerChrome>
    </main>
  );
}

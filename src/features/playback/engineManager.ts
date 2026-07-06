import type { MediaSourceInfo, PlaybackEngineKind, PlaybackMode } from "./playbackEngineTypes";

export class EngineManager {
  chooseEngine(source: MediaSourceInfo, userMode: PlaybackMode): PlaybackEngineKind {
    if (!source.desktopApp || !source.hasNativePath) return "html5";
    if (userMode === "compatibility") return "mpv";
    const extension = source.name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? "";
    return [".mp4", ".m4v", ".mov", ".webm"].includes(extension) ? "html5" : "mpv";
  }
}

export const engineManager = new EngineManager();

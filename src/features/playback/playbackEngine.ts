import { isTauri } from "@tauri-apps/api/core";
import type { LocalFileSource } from "../filesystem/fileSystemTypes";
import type { PlaybackEngine, PlaybackEnginePreference } from "./playbackTypes";
import { engineManager } from "./engineManager";

export function choosePlaybackEngine(
  file: LocalFileSource,
  preference: PlaybackEnginePreference,
  _video: HTMLVideoElement,
): PlaybackEngine {
  return engineManager.chooseEngine({
    name: file.name,
    hasNativePath: !(file instanceof File),
    desktopApp: isTauri(),
  }, preference);
}

import { useEffect } from "react";
import type { PlaybackCommandService } from "./playbackCommandService";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 5];

type TemporaryBoostControls = {
  onKeyDown: (event: KeyboardEvent) => boolean;
  onKeyUp: (event: KeyboardEvent) => boolean;
  setUserSpeed: (speed: number) => void;
};

type Options = {
  commands: PlaybackCommandService;
  temporaryBoost: TemporaryBoostControls;
  volume: number;
  volumeMax: number;
  muted: boolean;
  speed: number;
  fullscreen: boolean;
  panel: string | null;
  openFile: () => void;
  toggleFullscreen: () => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  togglePanel: (panel: "subtitles" | "info") => void;
  closePanel: () => void;
};

export function usePlaybackShortcuts(options: Options): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "o") {
        event.preventDefault();
        options.openFile();
        return;
      }
      const target = event.target as HTMLElement;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName) || target.isContentEditable) return;
      if (options.temporaryBoost.onKeyDown(event)) {
        event.preventDefault();
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        if (!event.repeat) options.commands.playPause();
      }
      if (event.key === "ArrowLeft") { event.preventDefault(); options.commands.seekBy(-(event.shiftKey ? 30 : 10)); }
      if (event.key === "ArrowUp") { event.preventDefault(); options.setVolume(Math.min(options.volumeMax, options.volume + 5)); }
      if (event.key === "ArrowDown") { event.preventDefault(); options.setVolume(Math.max(0, options.volume - 5)); }
      if (event.key.toLowerCase() === "m") { event.preventDefault(); options.setMuted(!options.muted); }
      if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        if (!event.repeat) options.toggleFullscreen();
      }
      if (event.key.toLowerCase() === "s") options.togglePanel("subtitles");
      if (event.key.toLowerCase() === "i") options.togglePanel("info");
      if (event.key === "[") options.temporaryBoost.setUserSpeed(SPEEDS[Math.max(0, SPEEDS.findIndex((value) => value >= options.speed) - 1)] ?? 0.75);
      if (event.key === "]") options.temporaryBoost.setUserSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.findIndex((value) => value > options.speed))] ?? 2);
      if (event.key.toLowerCase() === "r") options.temporaryBoost.setUserSpeed(1);
      if (event.key === "Escape" && options.panel) options.closePanel();
      else if (event.key === "Escape" && options.fullscreen) options.toggleFullscreen();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (options.temporaryBoost.onKeyUp(event)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [options]);
}

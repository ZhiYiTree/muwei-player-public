import type { PlaybackState } from "./playbackTypes";
import type { SeekController } from "./seekController";

export interface PlaybackCommandService {
  playPause(): void;
  seekBy(seconds: number): void;
  seekTo(seconds: number): void;
  beginTemporarySpeedBoost(trigger: string): boolean;
  endTemporarySpeedBoost(trigger: string): void;
  cancelTemporarySpeedBoost(restore?: boolean): void;
  setUserSpeed(speed: number): void;
}

type Options = {
  getState: () => PlaybackState;
  togglePlay: () => Promise<void> | void;
  seekController: SeekController;
  setSpeed: (speed: number) => Promise<void> | void;
};

export function createPlaybackCommandService(options: Options): PlaybackCommandService {
  let boost: { trigger: string; originalSpeed: number } | null = null;
  const run = (operation: Promise<void> | void) => void Promise.resolve(operation).catch(() => undefined);

  return {
    playPause: () => run(options.togglePlay()),
    seekBy: (seconds) => options.seekController.seekRelative(seconds),
    seekTo: (seconds) => options.seekController.seekAbsolute(seconds),
    beginTemporarySpeedBoost(trigger) {
      const state = options.getState();
      if (!state.isPlaying || boost) return false;
      boost = { trigger, originalSpeed: state.speed };
      run(options.setSpeed(3));
      return true;
    },
    endTemporarySpeedBoost(trigger) {
      if (!boost || boost.trigger !== trigger) return;
      const originalSpeed = boost.originalSpeed;
      boost = null;
      run(options.setSpeed(originalSpeed));
    },
    cancelTemporarySpeedBoost(restore = true) {
      if (!boost) return;
      const originalSpeed = boost.originalSpeed;
      boost = null;
      if (restore) run(options.setSpeed(originalSpeed));
    },
    setUserSpeed(speed) {
      boost = null;
      run(options.setSpeed(speed));
    },
  };
}

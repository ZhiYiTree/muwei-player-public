export interface SeekController {
  seekRelative(seconds: number): void;
  seekAbsolute(seconds: number): void;
  flush(): void;
  cancel(): void;
}

type SeekControllerOptions = {
  getPosition: () => number;
  getDuration: () => number;
  optimisticUpdate: (position: number) => void;
  commit: (position: number) => Promise<void> | void;
  delay?: number;
};

export function createSeekController(options: SeekControllerOptions): SeekController {
  let pending: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clamp = (position: number) => Math.max(0, Math.min(options.getDuration() || position, position));

  const flush = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (pending === null) return;
    const target = pending;
    pending = null;
    void Promise.resolve(options.commit(target)).catch(() => undefined);
  };

  const schedule = (position: number) => {
    pending = clamp(position);
    options.optimisticUpdate(pending);
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, options.delay ?? 60);
  };

  return {
    seekRelative(seconds) {
      schedule((pending ?? options.getPosition()) + seconds);
    },
    seekAbsolute(position) {
      schedule(position);
    },
    flush,
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}

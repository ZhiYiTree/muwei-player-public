import { useEffect, useRef, type RefObject } from "react";
import type { PlaybackCommandService } from "./playbackCommandService";

type GestureFeedback = {
  kind: "seek" | "volume" | "fullscreen";
  text: string;
};

type Options = {
  volume: number;
  volumeMax: number;
  fullscreen: boolean;
  setVolume: (volume: number) => void;
  onFeedback?: (feedback: GestureFeedback) => void;
};

export function useTrackpadGestures(
  target: RefObject<HTMLElement | null>,
  commands: PlaybackCommandService,
  toggleFullscreen: () => void,
  options: Options,
) {
  const seekTotal = useRef(0);
  const volumeTotal = useRef(0);
  const pinchTotal = useRef(0);
  const lastSeekDirection = useRef<1 | -1>(1);
  const resetTimer = useRef<number | undefined>(undefined);
  const pinchLockTimer = useRef<number | undefined>(undefined);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const resetWheelState = () => {
      seekTotal.current = 0;
      volumeTotal.current = 0;
      pinchTotal.current = 0;
    };
    const ignoredTarget = (node: HTMLElement) => node.closest("button, input, textarea, select, [contenteditable='true'], .side-panel, .control-center, .timeline-shell, .volume-range");
    const feedback = (item: GestureFeedback) => optionsRef.current.onFeedback?.(item);
    const onWheel = (event: WheelEvent) => {
      const node = event.target as HTMLElement;
      if (ignoredTarget(node)) return;
      if (event.ctrlKey) {
        event.preventDefault();
        pinchTotal.current += event.deltaY;
        if (Math.abs(pinchTotal.current) < 90 || pinchLockTimer.current) return;
        const wantsFullscreen = pinchTotal.current < 0;
        pinchTotal.current = 0;
        if (wantsFullscreen !== optionsRef.current.fullscreen) {
          toggleFullscreen();
          feedback({ kind: "fullscreen", text: wantsFullscreen ? "进入全屏" : "退出全屏" });
          pinchLockTimer.current = window.setTimeout(() => { pinchLockTimer.current = undefined; }, 700);
        }
        return;
      }
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.18 && Math.abs(event.deltaX) >= 2.5;
      const vertical = Math.abs(event.deltaY) > Math.abs(event.deltaX) * 1.2 && Math.abs(event.deltaY) >= 2.5;
      if (!horizontal && !vertical) return;
      event.preventDefault();
      if (horizontal) {
        const direction = event.deltaX > 0 ? -1 : 1;
        if (direction !== lastSeekDirection.current) seekTotal.current = 0;
        lastSeekDirection.current = direction;
        seekTotal.current += event.deltaX;
        const threshold = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 4 : 66;
        if (Math.abs(seekTotal.current) >= threshold) {
          const magnitude = Math.abs(seekTotal.current);
          const seconds = magnitude > threshold * 3.2 ? 15 : magnitude > threshold * 1.8 ? 10 : 5;
          commands.seekBy(direction * seconds);
          feedback({ kind: "seek", text: `${direction > 0 ? "前进" : "后退"} ${seconds} 秒` });
          seekTotal.current = 0;
        }
      } else if (vertical) {
        volumeTotal.current += event.deltaY;
        const threshold = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 3 : 34;
        if (Math.abs(volumeTotal.current) >= threshold) {
          const direction = volumeTotal.current < 0 ? -1 : 1;
          const next = Math.max(0, Math.min(optionsRef.current.volumeMax, optionsRef.current.volume + direction * 3));
          optionsRef.current.setVolume(next);
          feedback({ kind: "volume", text: `音量 ${next}%` });
          volumeTotal.current = 0;
        }
      }
      window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(resetWheelState, 180);
    };
    const onDoubleClick = (event: MouseEvent) => {
      const node = event.target as HTMLElement;
      if (ignoredTarget(node)) return;
      toggleFullscreen();
      feedback({ kind: "fullscreen", text: optionsRef.current.fullscreen ? "退出全屏" : "进入全屏" });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("dblclick", onDoubleClick);
    return () => {
      window.clearTimeout(resetTimer.current);
      window.clearTimeout(pinchLockTimer.current);
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("dblclick", onDoubleClick);
    };
  }, [commands, target, toggleFullscreen]);
}

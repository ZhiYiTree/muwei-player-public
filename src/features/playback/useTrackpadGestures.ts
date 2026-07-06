import { useEffect, useRef, type RefObject } from "react";
import type { PlaybackCommandService } from "./playbackCommandService";

export function useTrackpadGestures(
  target: RefObject<HTMLElement | null>,
  commands: PlaybackCommandService,
  toggleFullscreen: () => void,
) {
  const wheelTotal = useRef(0);
  const resetTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const node = event.target as HTMLElement;
      if (node.closest("input, select, .side-panel, .control-center")) return;
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || Math.abs(event.deltaX) < 3) return;
      event.preventDefault();
      wheelTotal.current += event.deltaX;
      if (Math.abs(wheelTotal.current) >= 72) {
        commands.seekBy(wheelTotal.current > 0 ? 5 : -5);
        wheelTotal.current = 0;
      }
      window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => { wheelTotal.current = 0; }, 180);
    };
    const onDoubleClick = (event: MouseEvent) => {
      const node = event.target as HTMLElement;
      if (node.closest("button, input, select, .side-panel, .control-center")) return;
      toggleFullscreen();
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("dblclick", onDoubleClick);
    return () => {
      window.clearTimeout(resetTimer.current);
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("dblclick", onDoubleClick);
    };
  }, [commands, target, toggleFullscreen]);
}


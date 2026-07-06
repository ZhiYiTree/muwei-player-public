import { useCallback, useEffect, useRef, useState } from "react";
import type { PlaybackCommandService } from "./playbackCommandService";

type Options = {
  commands: PlaybackCommandService;
};

export function useTemporarySpeedBoost({ commands }: Options) {
  const [active, setActive] = useState(false);
  const activeRef = useRef(false);
  const pressed = useRef(false);
  const suppressUntilKeyUp = useRef(false);
  const shiftKey = useRef(false);
  const timer = useRef<number | null>(null);
  const commandsRef = useRef(commands);
  commandsRef.current = commands;

  const clearTimer = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const cancel = useCallback((restore = true) => {
    clearTimer();
    pressed.current = false;
    suppressUntilKeyUp.current = false;
    if (!activeRef.current) {
      commandsRef.current.cancelTemporarySpeedBoost(restore);
      return;
    }
    activeRef.current = false;
    setActive(false);
    commandsRef.current.cancelTemporarySpeedBoost(restore);
  }, [clearTimer]);

  const onKeyDown = useCallback((event: KeyboardEvent): boolean => {
    if (event.code !== "ArrowRight") return false;
    if (suppressUntilKeyUp.current || pressed.current) return true;
    pressed.current = true;
    shiftKey.current = event.shiftKey;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (!pressed.current || !commandsRef.current.beginTemporarySpeedBoost("ArrowRight")) return;
      activeRef.current = true;
      setActive(true);
    }, 320);
    return true;
  }, []);

  const onKeyUp = useCallback((event: KeyboardEvent): boolean => {
    if (event.code !== "ArrowRight") return false;
    const wasPressed = pressed.current;
    const wasActive = activeRef.current;
    clearTimer();
    pressed.current = false;
    suppressUntilKeyUp.current = false;
    if (wasActive) {
      activeRef.current = false;
      setActive(false);
      commandsRef.current.endTemporarySpeedBoost("ArrowRight");
    } else if (wasPressed) {
      commandsRef.current.seekBy(shiftKey.current ? 30 : 5);
    }
    return true;
  }, [clearTimer]);

  const setUserSpeed = useCallback((value: number) => {
    clearTimer();
    suppressUntilKeyUp.current = pressed.current;
    pressed.current = false;
    activeRef.current = false;
    setActive(false);
    commandsRef.current.setUserSpeed(value);
  }, [clearTimer]);

  useEffect(() => {
    const restore = () => cancel(true);
    const onVisibility = () => { if (document.hidden) restore(); };
    window.addEventListener("blur", restore);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", restore);
      document.removeEventListener("visibilitychange", onVisibility);
      restore();
    };
  }, [cancel]);

  return { active, onKeyDown, onKeyUp, cancel, setUserSpeed };
}

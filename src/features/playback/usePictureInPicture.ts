import { useCallback, useEffect, useState, type RefObject } from "react";

export type PictureInPictureState = "unsupported" | "available" | "active";

export interface PictureInPictureController {
  state: PictureInPictureState;
  supported: boolean;
  active: boolean;
  enter: () => Promise<boolean>;
  exit: () => Promise<boolean>;
  toggle: () => Promise<boolean>;
}

export function usePictureInPicture(videoRef: RefObject<HTMLVideoElement | null>): PictureInPictureController {
  const supported = typeof document !== "undefined"
    && document.pictureInPictureEnabled
    && "requestPictureInPicture" in HTMLVideoElement.prototype;
  const [active, setActive] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !supported) return;
    const onEnter = () => setActive(true);
    const onLeave = () => setActive(false);
    video.addEventListener("enterpictureinpicture", onEnter);
    video.addEventListener("leavepictureinpicture", onLeave);
    setActive(document.pictureInPictureElement === video);
    return () => {
      video.removeEventListener("enterpictureinpicture", onEnter);
      video.removeEventListener("leavepictureinpicture", onLeave);
    };
  }, [supported, videoRef]);

  const enter = useCallback(async () => {
    const video = videoRef.current;
    if (!supported || !video) return false;
    try {
      await video.requestPictureInPicture();
      return true;
    } catch {
      return false;
    }
  }, [supported, videoRef]);

  const exit = useCallback(async () => {
    if (!supported || !document.pictureInPictureElement) return false;
    try {
      await document.exitPictureInPicture();
      return true;
    } catch {
      return false;
    }
  }, [supported]);

  const toggle = useCallback(
    () => document.pictureInPictureElement ? exit() : enter(),
    [enter, exit],
  );

  return { state: supported ? (active ? "active" : "available") : "unsupported", supported, active, enter, exit, toggle };
}

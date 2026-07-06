import { useEffect, useMemo, useState, type RefObject } from "react";
import { analyzeVideoRegion, createAnalysisCanvas } from "./frameAnalyzer";
import { DEFAULT_FRAME_SAMPLE, type FrameReadabilitySample, type GlassIntensity, type GlassRegion } from "./glassTypes";

const REGIONS: GlassRegion[] = ["top-left", "top-right", "bottom", "panel"];
const VISIBLE_SAMPLE_MS = 2000;
const HIDDEN_SAMPLE_MS = 5000;

type Samples = Record<GlassRegion, FrameReadabilitySample>;

const DEFAULT_SAMPLES: Samples = {
  "top-left": DEFAULT_FRAME_SAMPLE,
  "top-right": DEFAULT_FRAME_SAMPLE,
  bottom: DEFAULT_FRAME_SAMPLE,
  panel: DEFAULT_FRAME_SAMPLE,
  toast: DEFAULT_FRAME_SAMPLE,
};

export function useAdaptiveGlass(
  videoRef: RefObject<HTMLVideoElement | null>,
  options: {
    controlsVisible: boolean;
    playing: boolean;
    panelOpen: boolean;
    fullscreen: boolean;
    intensity: GlassIntensity;
    mediaKey?: string;
    enabled?: boolean;
  },
) {
  const [samples, setSamples] = useState<Samples>(DEFAULT_SAMPLES);
  const [is4k, setIs4k] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || options.enabled === false) return;
    let cancelled = false;
    let timer = 0;
    let idleHandle = 0;
    const canvas = createAnalysisCanvas();

    const sample = () => {
      if (cancelled) return;
      setIs4k(video.videoWidth >= 3840 || video.videoHeight >= 2160);
      setSamples((previous) => {
        const next = { ...previous };
        for (const region of REGIONS) {
          const value = analyzeVideoRegion(video, region, canvas);
          if (value) next[region] = value;
        }
        next.toast = next["top-right"];
        return next;
      });
    };

    const scheduleSample = () => {
      const idle = window.requestIdleCallback;
      if (idle) idleHandle = idle(sample, { timeout: 600 });
      else timer = window.setTimeout(sample, 80);
    };

    const loop = () => {
      scheduleSample();
      timer = window.setTimeout(loop, options.controlsVisible ? VISIBLE_SAMPLE_MS : HIDDEN_SAMPLE_MS);
    };

    const onLoaded = () => scheduleSample();
    video.addEventListener("loadeddata", onLoaded);
    scheduleSample();
    if (options.playing) timer = window.setTimeout(loop, options.controlsVisible ? VISIBLE_SAMPLE_MS : HIDDEN_SAMPLE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleHandle && window.cancelIdleCallback) window.cancelIdleCallback(idleHandle);
      video.removeEventListener("loadeddata", onLoaded);
    };
  }, [videoRef, options.controlsVisible, options.playing, options.mediaKey, options.enabled]);

  const lowCost = options.playing || is4k || options.fullscreen || !options.controlsVisible;
  return useMemo(() => ({ samples, intensity: options.intensity, lowCost }), [samples, options.intensity, lowCost]);
}

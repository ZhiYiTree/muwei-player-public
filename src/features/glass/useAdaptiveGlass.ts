import { useEffect, useMemo, useState, type RefObject } from "react";
import { analyzeVideoRegion, createAnalysisCanvas } from "./frameAnalyzer";
import { DEFAULT_FRAME_SAMPLE, type FrameReadabilitySample, type GlassIntensity, type GlassRegion } from "./glassTypes";

const REGIONS: GlassRegion[] = ["top-left", "top-right", "bottom", "panel"];
const VISIBLE_SAMPLE_MS = 2000;
const SAMPLE_BLEND = 0.32;

type Samples = Record<GlassRegion, FrameReadabilitySample>;

const DEFAULT_SAMPLES: Samples = {
  "top-left": DEFAULT_FRAME_SAMPLE,
  "top-right": DEFAULT_FRAME_SAMPLE,
  bottom: DEFAULT_FRAME_SAMPLE,
  panel: DEFAULT_FRAME_SAMPLE,
  toast: DEFAULT_FRAME_SAMPLE,
};

function blendSample(previous: FrameReadabilitySample, next: FrameReadabilitySample) {
  const blend = (from: number, to: number) => from + (to - from) * SAMPLE_BLEND;
  const averageRgb = previous.averageRgb.map((value, index) => Math.round(blend(value, next.averageRgb[index]))) as [number, number, number];
  const blended = {
    ...next,
    averageRgb,
    luminance: blend(previous.luminance, next.luminance),
    saturation: blend(previous.saturation, next.saturation),
    complexity: blend(previous.complexity, next.complexity),
  };
  const changed = Math.abs(blended.luminance - previous.luminance) > 0.008
    || Math.abs(blended.saturation - previous.saturation) > 0.012
    || Math.abs(blended.complexity - previous.complexity) > 0.012
    || averageRgb.some((value, index) => Math.abs(value - previous.averageRgb[index]) > 2);
  return changed ? blended : previous;
}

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
    if (!video || options.enabled === false || !options.controlsVisible) return;
    let cancelled = false;
    let timer = 0;
    let idleHandle = 0;
    const canvas = createAnalysisCanvas();

    const sample = () => {
      if (cancelled) return;
      setIs4k(video.videoWidth >= 3840 || video.videoHeight >= 2160);
      setSamples((previous) => {
        const next = { ...previous };
        let changed = false;
        for (const region of REGIONS) {
          const value = analyzeVideoRegion(video, region, canvas);
          if (!value) continue;
          const blended = blendSample(previous[region], value);
          next[region] = blended;
          changed ||= blended !== previous[region];
        }
        next.toast = next["top-right"];
        return changed ? next : previous;
      });
    };

    const scheduleSample = () => {
      const idle = window.requestIdleCallback;
      if (idle) idleHandle = idle(sample, { timeout: 600 });
      else timer = window.setTimeout(sample, 80);
    };

    const loop = () => {
      scheduleSample();
      timer = window.setTimeout(loop, VISIBLE_SAMPLE_MS);
    };

    const onLoaded = () => scheduleSample();
    video.addEventListener("loadeddata", onLoaded);
    scheduleSample();

    // Only run sampling loop if the video is actively playing
    if (options.playing) {
      timer = window.setTimeout(loop, VISIBLE_SAMPLE_MS);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleHandle && window.cancelIdleCallback) window.cancelIdleCallback(idleHandle);
      video.removeEventListener("loadeddata", onLoaded);
    };
  }, [videoRef, options.controlsVisible, options.playing, options.mediaKey, options.enabled]);

  // Keep normal playback optically rich, but drop the expensive displacement
  // pass when it has the least visual value or the highest frame-time risk.
  const lowCost = !options.controlsVisible || options.fullscreen || is4k;
  return useMemo(() => ({ samples, intensity: options.intensity, lowCost }), [samples, options.intensity, lowCost]);
}

/**
 * Readability compensation for glass panels overlaid on video.
 *
 * The glass body is always dark translucent (macOS 26 Control Center style);
 * text is always white. This function only boosts the shield overlay and text
 * shadow on bright / saturated frames, plus provides the panel-item color
 * variables consumed by the global CSS (hover, selected, borders).
 *
 * The component (LumiLiquidGlass) computes --lumi-glass-base-rgb and
 * --lumi-glass-base-alpha itself; this function intentionally does NOT set
 * them so the component's adaptive values are preserved.
 */
export function getHarmonyTextColorVars(sample: FrameReadabilitySample | undefined): React.CSSProperties {
  if (!sample) return {};

  const lum = sample.luminance;
  const sat = sample.saturation;
  const cplx = sample.complexity;

  // ── Smart Legibility Inversion ──
  const inversionFactor = Math.min(1, Math.max(0, (lum - 0.55) / 0.25));
  const textVal = Math.round(255 - inversionFactor * (255 - 20));

  // Shield: extra darkening on bright / saturated / complex frames
  const shieldNeed = Math.min(1, lum * 0.75 + sat * 0.15 + cplx * 0.1);
  const shieldAlpha = 0.08 + Math.max(0, shieldNeed - 0.35) * 0.32;

  // Instead of static white, we map states dynamically
  return {
    "--text-primary": `rgba(${textVal}, ${textVal}, ${textVal}, 1)`,
    "--text-secondary": `rgba(${textVal}, ${textVal}, ${textVal}, 0.72)`,
    "--text-tertiary": `rgba(${textVal}, ${textVal}, ${textVal}, 0.52)`,
    "--glass-item-hover": `rgba(${textVal}, ${textVal}, ${textVal}, 0.08)`,
    "--glass-item-selected": `rgba(${textVal}, ${textVal}, ${textVal}, 0.16)`,
    "--glass-item-border": `rgba(${textVal}, ${textVal}, ${textVal}, 0.32)`,
    "--glass-panel-border": `rgba(${textVal}, ${textVal}, ${textVal}, 0.18)`,
    "--lumi-glass-shield-alpha": shieldAlpha,
  } as React.CSSProperties;
}

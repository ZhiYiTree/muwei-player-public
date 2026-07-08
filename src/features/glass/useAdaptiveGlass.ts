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

/**
 * Adaptive Shield readability compensation.
 * Works WITH the existing glass material system (data-glass-material="shield")
 * by boosting the shield backing intensity and text shadow for bright backgrounds.
 * Text always stays white — readability comes from the dark backing, not color inversion.
 */
export function getHarmonyTextColorVars(sample: FrameReadabilitySample | undefined): React.CSSProperties {
  if (!sample) return {};

  const lum = sample.luminance;
  const sat = sample.saturation;
  const cplx = sample.complexity;

  // Adaptivity weights:
  // lum >= 0.50 -> darkGlassWeight = 1 (glass turns dark/black, text stays white)
  // lum <= 0.28 -> darkGlassWeight = 0 (glass turns light/white, text turns dark)
  const darkGlassWeight = Math.max(0, Math.min(1, (lum - 0.28) / 0.22));

  // Interpolated text colors
  const textPrimary = darkGlassWeight > 0.5 ? "#ffffff" : "#16181d";
  const textSecondary = darkGlassWeight > 0.5 ? "rgba(255, 255, 255, 0.72)" : "rgba(22, 24, 29, 0.72)";
  const textTertiary = darkGlassWeight > 0.5 ? "rgba(255, 255, 255, 0.52)" : "rgba(22, 24, 29, 0.52)";

  // Interpolated base glass background colors — lowered alphas for premium transparency
  const baseR = Math.round(darkGlassWeight * 6 + (1 - darkGlassWeight) * 245);
  const baseG = Math.round(darkGlassWeight * 8 + (1 - darkGlassWeight) * 246);
  const baseB = Math.round(darkGlassWeight * 14 + (1 - darkGlassWeight) * 248);
  const baseAlpha = darkGlassWeight * 0.18 + (1 - darkGlassWeight) * 0.32; // Lowered: 0.18 for dark glass, 0.32 for light glass

  // Interactive element variables
  const itemHover = darkGlassWeight > 0.5 ? "rgba(255, 255, 255, 0.08)" : "rgba(22, 24, 29, 0.08)";
  const itemSelected = darkGlassWeight > 0.5 ? "rgba(255, 255, 255, 0.16)" : "rgba(22, 24, 29, 0.14)";
  const itemBorder = darkGlassWeight > 0.5 ? "rgba(255, 255, 255, 0.32)" : "rgba(22, 24, 29, 0.18)";
  const panelBorder = darkGlassWeight > 0.5 ? "rgba(255, 255, 255, 0.18)" : "rgba(22, 24, 29, 0.12)";

  // For dark glass on bright backgrounds, use a moderate dark shield overlay to keep it transparent yet readable
  const shieldNeed = Math.min(1, lum * 0.75 + sat * 0.15 + cplx * 0.1);
  const shieldAlpha = darkGlassWeight > 0.5
    ? 0.22 + (shieldNeed - 0.4) * 0.32 // Lowered range: 0.22 -> 0.44 max
    : 0.02;

  // Soft text shadows for legibility halo
  const shadowStrength = darkGlassWeight * (0.35 + lum * 0.55);
  const shadowBlur = 3 + lum * 8;
  const contentShadow = darkGlassWeight > 0.5
    ? `0 1px ${shadowBlur.toFixed(1)}px rgba(0,0,0,${shadowStrength.toFixed(2)}), 0 0 1px rgba(0,0,0,${(shadowStrength * 0.6).toFixed(2)})`
    : "none";

  return {
    "--text-primary": textPrimary,
    "--text-secondary": textSecondary,
    "--text-tertiary": textTertiary,
    "--lumi-glass-base-rgb": `${baseR} ${baseG} ${baseB}`,
    "--lumi-glass-base-alpha": baseAlpha,
    "--glass-item-hover": itemHover,
    "--glass-item-selected": itemSelected,
    "--glass-item-border": itemBorder,
    "--glass-panel-border": panelBorder,
    "--lumi-glass-content-shadow": contentShadow,
    "--lumi-glass-shield-alpha": shieldAlpha,
  } as React.CSSProperties;
}

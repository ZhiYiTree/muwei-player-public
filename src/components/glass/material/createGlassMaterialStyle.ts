import type { CSSProperties } from "react";
import type { FrameReadabilitySample } from "../../../features/glass/glassTypes";
import type { LumiGlassPreset } from "../glassPresets";

export type GlassMaterialStyle = CSSProperties & Record<string, string | number>;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * clamp(amount);
}

export function createGlassMaterialStyle(
  config: LumiGlassPreset,
  sample: FrameReadabilitySample,
  surface: "compact" | "broad",
  overrides?: CSSProperties,
): GlassMaterialStyle {
  const { luminance, saturation, complexity } = sample;
  const readability = clamp(luminance * 0.54 + saturation * 0.24 + complexity * 0.22);
  const highSaturationCompression = clamp((saturation - 0.42) * 0.45, 0, 0.16);
  const baseAlpha = clamp(config.opacity + luminance * 0.012 + complexity * 0.006, 0.018, surface === "broad" ? 0.055 : 0.075);
  const shieldAlpha = clamp(luminance * 0.018 + saturation * 0.006, 0, 0.028);
  const textShadowAlpha = clamp(lerp(0.18, 0.52, luminance) * lerp(1, 1.25, saturation), 0.12, 0.58);
  const textShadowBlur = lerp(2, 8, luminance * clamp(complexity + saturation * 0.3));
  const sheenAlpha = clamp((0.10 + config.highlight * 0.07) * (1 - complexity * 0.38), 0.07, 0.18);
  const edgeAlpha = clamp(0.13 + readability * 0.07, 0.12, 0.24);
  const shadowAlpha = clamp(0.11 * lerp(0.38, 0.82, luminance), 0.04, 0.12);

  return {
    "--lumi-radius": `${config.radius}px`,
    "--lumi-glass-base-rgb": "255 255 255",
    "--lumi-glass-base-alpha": baseAlpha,
    "--lumi-glass-shield-alpha": shieldAlpha,
    "--lumi-blur": `${config.blur}px`,
    "--lumi-saturation": Math.max(1, config.saturation - highSaturationCompression),
    "--lumi-sheen-alpha": sheenAlpha,
    "--lumi-edge-alpha": edgeAlpha,
    "--lumi-optic-band": `${config.edgeThickness}px`,
    "--lumi-shadow-alpha": shadowAlpha,
    "--lumi-shadow-y": `${surface === "broad" ? 12 : 8}px`,
    "--lumi-shadow-blur": `${surface === "broad" ? 36 : 24}px`,
    "--lumi-text-shadow": textShadowAlpha.toFixed(3),
    "--lumi-text-shadow-blur": `${textShadowBlur.toFixed(2)}px`,
    "--lumi-scale-x": 1,
    "--lumi-scale-y": 1,
    "--lumi-pointer-x": "50%",
    "--lumi-pointer-y": "0%",
    "--lumi-merge-x": "0px",
    "--lumi-merge-y": "0px",
    "--lumi-merge-w": "0px",
    "--lumi-merge-h": "0px",
    "--lumi-merge-opacity": 0,
    "--lumi-rim-angle": "128deg",
    "--lumi-refraction-strength": 0,
    "--lumi-press-glow": 0,
    "--lumi-refract-filter": "blur(0px)",
    ...overrides,
  };
}

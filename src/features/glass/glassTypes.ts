export type GlassIntensity = "low" | "balanced" | "strong";
export type GlassRegion = "top-left" | "top-right" | "bottom" | "panel" | "toast";
export type GlassTone = "light" | "dark";
export type GlassDensity = "clear" | "balanced" | "dense";

export interface FrameReadabilitySample {
  averageRgb: [number, number, number];
  luminance: number;
  saturation: number;
  complexity: number;
  recommendedTone: GlassTone;
  recommendedDensity: GlassDensity;
}

export interface GlassPreset {
  blur: number;
  saturation: number;
  maskAlpha: number;
  edgeAlpha: number;
  refraction: number;
  aberration: number;
}

export interface GlassRuntimeValues extends GlassPreset {
  tint: string;
  tone: GlassTone;
  lowCost: boolean;
}

export const DEFAULT_FRAME_SAMPLE: FrameReadabilitySample = {
  averageRgb: [52, 58, 70],
  luminance: 0.22,
  saturation: 0.18,
  complexity: 0.2,
  recommendedTone: "light",
  recommendedDensity: "clear",
};

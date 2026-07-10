export type LumiGlassPresetName = "chrome" | "island" | "popover" | "tile" | "hud" | "hero";

export type LumiGlassPreset = {
  /** Backdrop blur in px. */
  blur: number;
  /** Backdrop saturation multiplier (1 = normal, 1.35 = 135%). */
  saturation: number;
  /** SVG feDisplacementMap scale — controls edge refraction strength. */
  displacement: number;
  /** Physical rounded-edge optical band in CSS pixels. */
  edgeThickness: number;
  /** Chromatic aberration intensity (0 = none, 3 = strong rainbow edges). */
  aberration: number;
  /** Specular highlight intensity (0 = none, 1.0 = strong). */
  highlight: number;
  /** Glass body opacity / thickness (0 = invisible, 0.16 = solid panel). */
  opacity: number;
  /** Elastic pointer response strength (0 = off). */
  elasticity: number;
  /** Border radius in px. */
  radius: number;
};

export const LUMI_GLASS_PRESETS: Record<LumiGlassPresetName, LumiGlassPreset> = {
  chrome:  { blur: 0,   saturation: 1.24, displacement: 36, edgeThickness: 8,  aberration: 0.42, highlight: 0.82, opacity: 0.010, elasticity: 0.11, radius: 22 },
  island:  { blur: 0,   saturation: 1.26, displacement: 42, edgeThickness: 11, aberration: 0.52, highlight: 0.92, opacity: 0.012, elasticity: 0.16, radius: 28 },
  popover: { blur: 0,   saturation: 1.18, displacement: 28, edgeThickness: 12, aberration: 0.38, highlight: 0.92, opacity: 0.020, elasticity: 0.08, radius: 24 },
  tile:    { blur: 0,   saturation: 1.18, displacement: 28, edgeThickness: 8,  aberration: 0.34, highlight: 0.70, opacity: 0.010, elasticity: 0.09, radius: 16 },
  hud:     { blur: 0,   saturation: 1.14, displacement: 30, edgeThickness: 8,  aberration: 0.30, highlight: 0.58, opacity: 0.012, elasticity: 0.06, radius: 999 },
  hero:    { blur: 0,   saturation: 1.22, displacement: 34, edgeThickness: 14, aberration: 0.46, highlight: 1.00, opacity: 0.018, elasticity: 0.10, radius: 30 },
};

export type LumiGlassPresetName = "chrome" | "island" | "popover" | "tile" | "hud" | "hero";

export type LumiGlassPreset = {
  /** Backdrop blur in px (applied alongside refraction filter). */
  blur: number;
  /** Backdrop saturation multiplier (1 = normal, 1.35 = 135%). */
  saturation: number;
  /** Max displacement scale in px — controls refraction intensity. */
  displacement: number;
  /** Chromatic aberration strength (0 = none, 1.0 = strong prism). */
  aberration: number;
  /** SDF refraction band width as fraction of long side (0.06 = thin, 0.14 = wide). */
  refractionBand: number;
  /** Elastic pointer response strength (0 = off). */
  elasticity: number;
  /** Border radius in px. */
  radius: number;
  /** Base fill opacity — glass body visibility. */
  opacity: number;
};

export const LUMI_GLASS_PRESETS: Record<LumiGlassPresetName, LumiGlassPreset> = {
  chrome:  { blur: 18, saturation: 1.32, displacement: 28, aberration: 0.8,  refractionBand: 0.085, elasticity: 0.12, radius: 22, opacity: 0.032 },
  island:  { blur: 24, saturation: 1.38, displacement: 42, aberration: 1.15, refractionBand: 0.105, elasticity: 0.16, radius: 28, opacity: 0.038 },
  popover: { blur: 28, saturation: 1.26, displacement: 22, aberration: 0.7,  refractionBand: 0.075, elasticity: 0.08, radius: 24, opacity: 0.048 },
  tile:    { blur: 16, saturation: 1.28, displacement: 18, aberration: 0.55, refractionBand: 0.065, elasticity: 0.1,  radius: 16, opacity: 0.026 },
  hud:     { blur: 20, saturation: 1.20, displacement: 16, aberration: 0.45, refractionBand: 0.060, elasticity: 0.08, radius: 999, opacity: 0.034 },
  hero:    { blur: 30, saturation: 1.34, displacement: 34, aberration: 0.9,  refractionBand: 0.095, elasticity: 0.1,  radius: 30, opacity: 0.032 },
};

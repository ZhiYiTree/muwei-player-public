export type LumiGlassPresetName = "chrome" | "island" | "popover" | "tile" | "hud" | "hero";

export type LumiGlassPreset = {
  blur: number;
  saturation: number;
  displacement: number;
  aberration: number;
  elasticity: number;
  radius: number;
  opacity: number;
};

export const LUMI_GLASS_PRESETS: Record<LumiGlassPresetName, LumiGlassPreset> = {
  chrome: { blur: 18, saturation: 132, displacement: 28, aberration: 0.8, elasticity: 0.12, radius: 22, opacity: 0.032 },
  island: { blur: 24, saturation: 138, displacement: 42, aberration: 1.15, elasticity: 0.16, radius: 28, opacity: 0.038 },
  popover: { blur: 28, saturation: 126, displacement: 22, aberration: 0.7, elasticity: 0.08, radius: 24, opacity: 0.048 },
  tile: { blur: 16, saturation: 128, displacement: 18, aberration: 0.55, elasticity: 0.1, radius: 16, opacity: 0.026 },
  hud: { blur: 20, saturation: 120, displacement: 16, aberration: 0.45, elasticity: 0.08, radius: 999, opacity: 0.034 },
  hero: { blur: 30, saturation: 134, displacement: 34, aberration: 0.9, elasticity: 0.1, radius: 30, opacity: 0.032 },
};

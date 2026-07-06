export type LumiGlassPresetName = "chrome" | "island" | "popover" | "tile" | "hud" | "hero";

export type LumiGlassPreset = {
  blur: number;
  saturation: number;
  displacement: number;
  radius: number;
  opacity: number;
};

export const LUMI_GLASS_PRESETS: Record<LumiGlassPresetName, LumiGlassPreset> = {
  chrome: { blur: 3, saturation: 132, displacement: 9, radius: 22, opacity: 0.032 },
  island: { blur: 4, saturation: 136, displacement: 10, radius: 28, opacity: 0.04 },
  popover: { blur: 7, saturation: 128, displacement: 7, radius: 26, opacity: 0.045 },
  tile: { blur: 3, saturation: 132, displacement: 7, radius: 16, opacity: 0.028 },
  hud: { blur: 4, saturation: 132, displacement: 8, radius: 999, opacity: 0.035 },
  hero: { blur: 4, saturation: 132, displacement: 8, radius: 30, opacity: 0.032 },
};

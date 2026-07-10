import type { GlassGpuTier } from "../../../features/glass/useGpuTier";
import type { LumiGlassPresetName } from "../glassPresets";

export type GlassOpticsMode = "full" | "lite" | "edge" | "simulated" | "solid";

const BOUNDED_PRESETS = new Set<LumiGlassPresetName>(["chrome", "island", "hud"]);

export function supportsSvgBackdrop() {
  if (typeof CSS === "undefined" || typeof CSS.supports !== "function") return false;
  if (typeof navigator !== "undefined") {
    const userAgent = navigator.userAgent;
    const firefox = /Firefox\//i.test(userAgent);
    const safari = /Safari\//i.test(userAgent) && !/(Chrome|Chromium|Edg|OPR)\//i.test(userAgent);
    if (firefox || safari) return false;
  }
  return CSS.supports("backdrop-filter", "blur(1px)") && CSS.supports("filter", "url(#lumi-test)");
}

export function resolveGlassOpticsMode({
  preset,
  gpuTier,
  lowCost,
  playing,
}: {
  preset: LumiGlassPresetName;
  gpuTier: GlassGpuTier;
  lowCost: boolean;
  playing: boolean;
}): GlassOpticsMode {
  if (gpuTier === "solid") return "solid";
  if (lowCost || !supportsSvgBackdrop()) return "simulated";
  if (!BOUNDED_PRESETS.has(preset)) return "edge";
  if (playing || gpuTier === "translucent") return "lite";
  return "full";
}

export function modeUsesBackdropRefraction(mode: GlassOpticsMode) {
  return mode === "full" || mode === "lite";
}

import { useEffect, useState } from "react";

export type GlassGpuTier = "blur" | "translucent" | "solid";

let cachedTier: GlassGpuTier | null = null;

function detectGpuTier(): GlassGpuTier {
  if (cachedTier) return cachedTier;
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("glass-optics") === "full") {
    cachedTier = "blur";
    return cachedTier;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) {
      cachedTier = "solid";
      return cachedTier;
    }
    const context = gl as WebGLRenderingContext;
    const debug = context.getExtension("WEBGL_debug_renderer_info");
    const renderer = debug ? String(context.getParameter(debug.UNMASKED_RENDERER_WEBGL)).toLowerCase() : "";
    const cores = navigator.hardwareConcurrency || 4;
    const memory = "deviceMemory" in navigator ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory) : 4;
    if (renderer.includes("swiftshader") || renderer.includes("basic render") || cores <= 2 || memory <= 2) cachedTier = "solid";
    else if (renderer.includes("intel") || cores <= 4 || memory <= 4) cachedTier = "translucent";
    else cachedTier = "blur";
    return cachedTier;
  } catch {
    cachedTier = "translucent";
    return cachedTier;
  }
}

export function useGpuTier() {
  const [tier, setTier] = useState<GlassGpuTier>(() => cachedTier ?? "translucent");
  useEffect(() => {
    setTier(detectGpuTier());
  }, []);
  return tier;
}

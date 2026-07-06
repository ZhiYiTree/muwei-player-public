import type { FrameReadabilitySample, GlassRegion } from "./glassTypes";

const SAMPLE_WIDTH = 24;
const SAMPLE_HEIGHT = 16;

const REGIONS: Record<GlassRegion, [number, number, number, number]> = {
  "top-left": [0, 0, 0.38, 0.24],
  "top-right": [0.62, 0, 0.38, 0.24],
  bottom: [0.08, 0.74, 0.84, 0.26],
  panel: [0.64, 0.08, 0.36, 0.72],
  toast: [0.3, 0, 0.4, 0.22],
};

function luminance(r: number, g: number, b: number) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function analyzeVideoRegion(
  video: HTMLVideoElement,
  region: GlassRegion,
  canvas: HTMLCanvasElement,
): FrameReadabilitySample | null {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return null;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;

  const [nx, ny, nw, nh] = REGIONS[region];
  const sx = Math.round(video.videoWidth * nx);
  const sy = Math.round(video.videoHeight * ny);
  const sw = Math.max(1, Math.round(video.videoWidth * nw));
  const sh = Math.max(1, Math.round(video.videoHeight * nh));

  try {
    context.drawImage(video, sx, sy, sw, sh, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    const pixels = context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data;
    let red = 0;
    let green = 0;
    let blue = 0;
    let saturation = 0;
    let luminanceTotal = 0;
    let luminanceSquared = 0;
    let count = 0;

    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] < 8) continue;
      const r = pixels[index];
      const g = pixels[index + 1];
      const b = pixels[index + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const luma = luminance(r, g, b);
      red += r;
      green += g;
      blue += b;
      saturation += max ? (max - min) / max : 0;
      luminanceTotal += luma;
      luminanceSquared += luma * luma;
      count += 1;
    }

    if (!count) return null;
    const averageLuminance = luminanceTotal / count;
    const variance = Math.max(0, luminanceSquared / count - averageLuminance ** 2);
    const averageSaturation = saturation / count;
    const complexity = Math.min(1, Math.sqrt(variance) * 3.5);
    const recommendedDensity = averageLuminance > 0.72 || averageSaturation > 0.55 || complexity > 0.45
      ? "dense"
      : averageLuminance < 0.24 && complexity < 0.35 ? "clear" : "balanced";
    return {
      averageRgb: [Math.round(red / count), Math.round(green / count), Math.round(blue / count)],
      luminance: averageLuminance,
      saturation: averageSaturation,
      complexity,
      recommendedTone: averageLuminance > 0.55 ? "dark" : "light",
      recommendedDensity,
    };
  } catch {
    return null;
  }
}

export function createAnalysisCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  return canvas;
}

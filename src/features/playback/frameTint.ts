import { useEffect, useRef, useState } from "react";

const SAMPLE_SIZE = 24;
const ACTIVE_SAMPLE_MS = 5000;
const HIDDEN_SAMPLE_MS = 4500;
const FALLBACK = { tint: "60 45 30", bright: "130 115 95" };

type RGB = [number, number, number];
type Tint = { tint: string; bright: string; rgb: RGB };

function lighten([r, g, b]: RGB): RGB {
  return [Math.round(r + (255 - r) * 0.48), Math.round(g + (255 - g) * 0.48), Math.round(b + (255 - b) * 0.48)];
}

function toVar([r, g, b]: RGB): string {
  return `${r} ${g} ${b}`;
}

function colorDistance(a: RGB, b: RGB): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

export function useFrameTint(
  mediaEl: HTMLImageElement | HTMLVideoElement | null,
  options: { active: boolean; playing: boolean },
) {
  const [colors, setColors] = useState(FALLBACK);
  const previous = useRef<RGB>([60, 45, 30]);

  useEffect(() => {
    if (!mediaEl) return;
    let cancelled = false;
    let timer = 0;
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const context = canvas.getContext("2d", { willReadFrequently: true });

    const sample = (): Tint | null => {
      if (!context) return null;
      if (mediaEl instanceof HTMLVideoElement && mediaEl.readyState < 2) return null;
      if (mediaEl instanceof HTMLImageElement && (!mediaEl.complete || mediaEl.naturalWidth === 0)) return null;
      try {
        context.drawImage(mediaEl, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const data = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] < 8) continue;
          r += data[index]; g += data[index + 1]; b += data[index + 2]; count += 1;
        }
        if (!count) return null;
        const rgb: RGB = [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
        return { tint: toVar(rgb), bright: toVar(lighten(rgb)), rgb };
      } catch {
        return null;
      }
    };

    const commit = () => {
      const next = sample();
      if (!next || cancelled || colorDistance(previous.current, next.rgb) < 12) return;
      previous.current = next.rgb;
      setColors({ tint: next.tint, bright: next.bright });
    };

    const loop = () => {
      commit();
      timer = window.setTimeout(loop, options.active ? ACTIVE_SAMPLE_MS : HIDDEN_SAMPLE_MS);
    };

    mediaEl.addEventListener(mediaEl instanceof HTMLVideoElement ? "loadeddata" : "load", commit);
    if (mediaEl instanceof HTMLVideoElement && options.playing) {
      timer = window.setTimeout(loop, options.active ? ACTIVE_SAMPLE_MS : HIDDEN_SAMPLE_MS);
    }
    else commit();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      mediaEl.removeEventListener(mediaEl instanceof HTMLVideoElement ? "loadeddata" : "load", commit);
    };
  }, [mediaEl, options.active, options.playing]);

  return colors;
}

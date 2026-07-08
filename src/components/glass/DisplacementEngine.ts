export type DisplacementMode = "standard" | "polar" | "prominent";

type MapOptions = {
  width: number;
  height: number;
  radius: number;
  mode: DisplacementMode;
};

const MAX_MAP_SIZE = 256;
const cachedMaps = new Map<string, string>();

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const x = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return x * x * (3 - 2 * x);
}

function superellipseDistance(x: number, y: number, width: number, height: number, radius: number) {
  const qx = Math.abs(x - width / 2) - (width / 2 - radius);
  const qy = Math.abs(y - height / 2) - (height / 2 - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

function edgeStrength(distanceInside: number, edgeWidth: number, mode: DisplacementMode, x: number, y: number, width: number, height: number) {
  const edge = 1 - smoothstep(0, edgeWidth, distanceInside);
  if (mode === "prominent") return edge ** 0.58;
  if (mode === "polar") {
    const dx = x - width / 2;
    const dy = y - height / 2;
    const radial = clamp(Math.hypot(dx, dy) / Math.hypot(width / 2, height / 2), 0, 1);
    return edge * (0.55 + radial * 0.45);
  }
  return edge;
}

export function createDisplacementMap({ width, height, radius, mode }: MapOptions) {
  const sourceWidth = Math.max(1, Math.round(width));
  const sourceHeight = Math.max(1, Math.round(height));
  const renderScale = Math.min(1, MAX_MAP_SIZE / sourceWidth, MAX_MAP_SIZE / sourceHeight);
  const w = Math.max(1, Math.round(sourceWidth * renderScale));
  const h = Math.max(1, Math.round(sourceHeight * renderScale));
  const r = Math.min(radius * renderScale, w / 2, h / 2);
  const cacheKey = `${mode}:${w}x${h}:${Math.round(r)}`;
  const cached = cachedMaps.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return "";

  const image = context.createImageData(w, h);
  const edgeWidth = Math.max(2, Math.min(16 * renderScale, Math.min(w, h) * 0.22));

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      const sdf = superellipseDistance(px, py, w, h, r);
      const insideDistance = Math.max(0, -sdf);
      let strength = 0;
      let nx = 0;
      let ny = 0;

      if (sdf <= 0 && insideDistance <= edgeWidth) {
        strength = edgeStrength(insideDistance, edgeWidth, mode, px, py, w, h);
        const gx = superellipseDistance(px + 1, py, w, h, r) - superellipseDistance(px - 1, py, w, h, r);
        const gy = superellipseDistance(px, py + 1, w, h, r) - superellipseDistance(px, py - 1, w, h, r);
        const magnitude = Math.hypot(gx, gy) || 1;
        nx = gx / magnitude;
        ny = gy / magnitude;
      }

      const index = (y * w + x) * 4;
      image.data[index] = Math.round(128 + nx * strength * 116);
      image.data[index + 1] = Math.round(128 + ny * strength * 116);
      image.data[index + 2] = Math.round(128 + strength * 82);
      image.data[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  const dataUrl = canvas.toDataURL("image/png");
  cachedMaps.set(cacheKey, dataUrl);
  return dataUrl;
}

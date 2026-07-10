export type DisplacementQuality = "full" | "lite";

export type DisplacementMapRequest = {
  width: number;
  height: number;
  radius: number;
  edgeThickness: number;
  displacement: number;
  quality: DisplacementQuality;
};

export type DisplacementMapResult = {
  url: string;
  scale: number;
  pad: number;
};

const MAX_CACHE_SIZE = 18;
const cache = new Map<string, DisplacementMapResult>();

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function smoothStep(edge0: number, edge1: number, value: number) {
  const x = clamp((value - edge0) / (edge1 - edge0));
  return x * x * (3 - 2 * x);
}

function roundedRectSdf(x: number, y: number, halfWidth: number, halfHeight: number, radius: number) {
  const qx = Math.abs(x) - halfWidth + radius;
  const qy = Math.abs(y) - halfHeight + radius;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
}

function remember(key: string, value: DisplacementMapResult) {
  cache.set(key, value);
  if (cache.size <= MAX_CACHE_SIZE) return value;
  const oldest = cache.keys().next().value;
  if (oldest) cache.delete(oldest);
  return value;
}

export function createDisplacementMap(request: DisplacementMapRequest): DisplacementMapResult | null {
  const { width, height, radius, edgeThickness, displacement, quality } = request;
  if (width < 8 || height < 8) return null;

  const dpr = Math.min(quality === "lite" ? 1.25 : 2, Math.max(1, window.devicePixelRatio || 1));
  const canvasWidth = Math.max(1, Math.round(width * dpr));
  const canvasHeight = Math.max(1, Math.round(height * dpr));
  const key = [quality, canvasWidth, canvasHeight, Math.round(radius * dpr), edgeThickness.toFixed(1), displacement.toFixed(1)].join(":");
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }

  const canvas = document.createElement("canvas");
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;

  const image = context.createImageData(canvasWidth, canvasHeight);
  const data = image.data;
  const longSide = Math.max(width, height);
  const halfWidth = width / longSide / 2;
  const halfHeight = height / longSide / 2;
  const normalizedRadius = Math.max(0, Math.min(radius / longSide, Math.min(halfWidth, halfHeight) - 0.001));
  const band = Math.max(1, Math.min(edgeThickness, Math.min(width, height) * 0.42)) / longSide;
  const vectorStrength = Math.min(displacement * 0.5, edgeThickness * 2.2, longSide * 0.03);
  const vectors = new Float32Array(canvasWidth * canvasHeight * 2);
  let maxVector = 0;
  let vectorIndex = 0;
  const epsilon = 0.001;

  for (let y = 0; y < canvasHeight; y += 1) {
    const v = (y / canvasHeight - 0.5) * (height / longSide);
    for (let x = 0; x < canvasWidth; x += 1) {
      const u = (x / canvasWidth - 0.5) * (width / longSide);
      const distance = roundedRectSdf(u, v, halfWidth, halfHeight, normalizedRadius);
      const innerRise = distance <= 0 ? smoothStep(-band, -band * 0.22, distance) : 0;
      const outerFall = distance <= 0 ? 1 - smoothStep(-band * 0.14, 0, distance) * 0.74 : 0;
      const profile = innerRise * outerFall;

      const gradientX = roundedRectSdf(u + epsilon, v, halfWidth, halfHeight, normalizedRadius)
        - roundedRectSdf(u - epsilon, v, halfWidth, halfHeight, normalizedRadius);
      const gradientY = roundedRectSdf(u, v + epsilon, halfWidth, halfHeight, normalizedRadius)
        - roundedRectSdf(u, v - epsilon, halfWidth, halfHeight, normalizedRadius);
      const length = Math.hypot(gradientX, gradientY) || 1;
      const dx = (gradientX / length) * profile * vectorStrength;
      const dy = (gradientY / length) * profile * vectorStrength;

      maxVector = Math.max(maxVector, Math.abs(dx), Math.abs(dy));
      vectors[vectorIndex++] = dx;
      vectors[vectorIndex++] = dy;
    }
  }

  maxVector = Math.max(maxVector, 1);
  vectorIndex = 0;
  for (let index = 0; index < data.length; index += 4) {
    data[index] = clamp(vectors[vectorIndex++] / maxVector / 2 + 0.5) * 255;
    data[index + 1] = clamp(vectors[vectorIndex++] / maxVector / 2 + 0.5) * 255;
    data[index + 2] = 128;
    data[index + 3] = 255;
  }

  context.putImageData(image, 0, 0);
  const scale = (maxVector * 2) / dpr * (quality === "lite" ? 0.72 : 1);
  const result = {
    url: canvas.toDataURL("image/png"),
    scale,
    pad: Math.ceil(scale * 0.65 + 4),
  };
  canvas.remove();
  return remember(key, result);
}

export function getDisplacementCacheSize() {
  return cache.size;
}

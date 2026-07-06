import { DEFAULT_TINT } from "./assetTypes";

/**
 * 从 canvas 提取主色（用于卡片 tint / poster fallback）。
 *
 * 策略：
 *  - 缩到 16×16 采样
 *  - 忽略太黑（<20）、太白（>235）、太灰（max-min<12）的像素
 *  - 求平均色
 *  - 降低饱和度到 0.7、亮度压到 0.6，避免卡片太刺眼
 *  - 失败返回 DEFAULT_TINT
 *
 * ponytail: 纯函数，无依赖。
 */
export function extractFrameTint(canvas: HTMLCanvasElement): string {
  try {
    const sample = document.createElement("canvas");
    sample.width = 16;
    sample.height = 16;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    if (!ctx) return DEFAULT_TINT;
    ctx.drawImage(canvas, 0, 0, 16, 16);
    const { data } = ctx.getImageData(0, 0, 16, 16);

    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const rr = data[i], gg = data[i + 1], bb = data[i + 2];
      const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
      // 跳过太黑、太白、太灰
      if (max < 20 || min > 235 || max - min < 12) continue;
      r += rr; g += gg; b += bb; n++;
    }
    if (n === 0) return DEFAULT_TINT;

    r = r / n; g = g / n; b = b / n;

    // 降低饱和度：朝灰靠拢
    const gray = (r + g + b) / 3;
    r = gray + (r - gray) * 0.7;
    g = gray + (g - gray) * 0.7;
    b = gray + (b - gray) * 0.7;

    // 压亮度到 0.6
    r = r * 0.6; g = g * 0.6; b = b * 0.6;

    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;
  } catch {
    return DEFAULT_TINT;
  }
}

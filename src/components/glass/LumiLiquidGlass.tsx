import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { DEFAULT_FRAME_SAMPLE, type FrameReadabilitySample } from "../../features/glass/glassTypes";
import { useGpuTier } from "../../features/glass/useGpuTier";
import { useLiquidButtonMotion } from "../../features/motion/useLiquidButtonMotion";
import { LUMI_GLASS_PRESETS, type LumiGlassPresetName } from "./glassPresets";

type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  children: ReactNode;
  preset?: LumiGlassPresetName;
  sample?: FrameReadabilitySample;
  lowCost?: boolean;
  interactive?: boolean;
  as?: "div" | "aside" | "section" | "header";
};

function clamp(v: number, lo = 0, hi = 1) {
  return Math.min(hi, Math.max(lo, v));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * clamp(t);
}

/* ──────────────────────────────────────────────
 * SDF displacement refraction system
 * Based on shuding/liquid-glass, liquid-glass-react,
 * and the SunAI true-refraction article.
 * ────────────────────────────────────────────── */

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/** Cache: key = "quality:WxH:radius" → { url, scale, revoke } */
const displacementCache = new Map<string, { url: string; scale: number; revoke: () => void }>();
let displacementId = 0;
let filterRoot: SVGSVGElement | null = null;

function supportsSvgBackdrop() {
  if (typeof CSS === "undefined" || typeof CSS.supports !== "function") return false;
  return CSS.supports("backdrop-filter", "url(#x)") || CSS.supports("-webkit-backdrop-filter", "url(#x)");
}

function smoothStep(edge0: number, edge1: number, value: number) {
  const x = clamp((value - edge0) / (edge1 - edge0));
  return x * x * (3 - 2 * x);
}

/** Inigo Quilez rounded-rectangle SDF. */
function roundedRectSdf(x: number, y: number, halfW: number, halfH: number, radius: number) {
  const qx = Math.abs(x) - halfW + radius;
  const qy = Math.abs(y) - halfH + radius;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
}

function ensureFilterRoot() {
  if (filterRoot && document.body.contains(filterRoot)) return filterRoot;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:fixed;inset:0;width:0;height:0;overflow:hidden;pointer-events:none;";
  svg.appendChild(document.createElementNS(SVG_NS, "defs"));
  document.body.appendChild(svg);
  filterRoot = svg;
  return svg;
}

/**
 * Build an SDF displacement map for feDisplacementMap.
 *
 * Improvements over the previous version:
 *  - Dynamic pad based on scale (small widgets aren't over-padded)
 *  - refractionBand from preset (thicker glass for popovers, thinner for tiles)
 *  - Edge-normal displacement via SDF central differences (physically accurate)
 */
function buildDisplacementMap(
  width: number,
  height: number,
  radiusPx: number,
  band: number,
  maxDisplacement: number,
  lowCost: boolean,
): { url: string; scale: number; revoke: () => void } {
  const dpr = Math.min(lowCost ? 1.25 : 2, Math.max(1, window.devicePixelRatio || 1));
  const canvasW = Math.max(1, Math.round(width * dpr));
  const canvasH = Math.max(1, Math.round(height * dpr));
  const cacheKey = `${lowCost ? "l" : "f"}:${canvasW}x${canvasH}:${Math.round(radiusPx * dpr)}:${band.toFixed(3)}`;
  const cached = displacementCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { url: "", scale: 0, revoke: () => {} };

  const image = ctx.createImageData(canvasW, canvasH);
  const data = image.data;
  const longSide = Math.max(width, height);
  const halfW = width / longSide / 2;
  const halfH = height / longSide / 2;
  const radius = Math.max(0, Math.min(radiusPx / longSide, Math.min(halfW, halfH) - 0.001));
  const strengthPx = Math.min(maxDisplacement, longSide * 0.06);
  const vectors = new Float32Array(canvasW * canvasH * 2);
  let maxScale = 0;
  let vi = 0;

  const eps = 0.001;
  for (let y = 0; y < canvasH; y += 1) {
    const v = (y / canvasH - 0.5) * (height / longSide);
    for (let x = 0; x < canvasW; x += 1) {
      const u = (x / canvasW - 0.5) * (width / longSide);
      const dist = roundedRectSdf(u, v, halfW, halfH, radius);
      // Only displace inside the element (dist <= 0), fade smoothly at the edge
      const t = dist <= 0 ? smoothStep(-band, 0, dist) : 0;

      // Compute edge normal via central differences of the SDF gradient
      const nx = roundedRectSdf(u + eps, v, halfW, halfH, radius) - roundedRectSdf(u - eps, v, halfW, halfH, radius);
      const ny = roundedRectSdf(u, v + eps, halfW, halfH, radius) - roundedRectSdf(u, v - eps, halfW, halfH, radius);
      const nLen = Math.hypot(nx, ny) || 1;

      // Project displacement along the edge normal for physically accurate refraction
      const dx = (nx / nLen) * t * strengthPx;
      const dy = (ny / nLen) * t * strengthPx;

      maxScale = Math.max(maxScale, Math.abs(dx), Math.abs(dy));
      vectors[vi++] = dx;
      vectors[vi++] = dy;
    }
  }

  if (maxScale <= 0.001) maxScale = 1;
  vi = 0;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = (vectors[vi++] / maxScale / 2 + 0.5) * 255;
    data[i + 1] = (vectors[vi++] / maxScale / 2 + 0.5) * 255;
    data[i + 2] = 0;
    data[i + 3] = 255;
  }

  ctx.putImageData(image, 0, 0);

  // TODO: Switch to toBlob + createObjectURL for ~60% less heap memory.
  // toBlob is async (callback-based) so it requires making update() async
  // and deferring feImage href assignment to the callback. For now toDataURL
  // is used synchronously which is simpler and the LRU cache caps memory.
  const result: { url: string; scale: number; revoke: () => void } = {
    url: canvas.toDataURL("image/png"),
    scale: (maxScale * 2) / dpr,
    revoke: () => {},
  };

  displacementCache.set(cacheKey, result);
  const oldest = displacementCache.keys().next().value;
  if (displacementCache.size > 48 && oldest) {
    const old = displacementCache.get(oldest);
    old?.revoke();
    displacementCache.delete(oldest);
  }
  return result;
}

/**
 * Hook: attaches an SVG feDisplacementMap filter to the element's backdrop.
 *
 * Full-quality mode uses R/G/B channel separation for chromatic aberration
 * (inspired by liquid-glass-react). Low-cost mode uses a single displacement
 * pass for performance during playback / fullscreen / 4K.
 */
function useEdgeDisplacement(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  lowCost: boolean,
  radius: number,
  band: number,
  displacement: number,
  aberration: number,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || !supportsSvgBackdrop() || typeof ResizeObserver === "undefined") return;

    const id = `lumi-refract-${++displacementId}`;
    let frame = 0;
    const svg = ensureFilterRoot();
    const defs = svg.querySelector("defs")!;

    const filter = document.createElementNS(SVG_NS, "filter");
    filter.setAttribute("id", id);
    filter.setAttribute("filterUnits", "userSpaceOnUse");
    filter.setAttribute("colorInterpolationFilters", "sRGB");

    const feImage = document.createElementNS(SVG_NS, "feImage");
    feImage.setAttribute("result", "map");
    feImage.setAttribute("preserveAspectRatio", "none");

    let feDisplacement: SVGElement | null = null;
    let feDisplaceR: SVGElement | null = null;
    let feDisplaceG: SVGElement | null = null;
    let feDisplaceB: SVGElement | null = null;

    if (lowCost) {
      // Single-pass displacement — no chromatic aberration
      feDisplacement = document.createElementNS(SVG_NS, "feDisplacementMap");
      feDisplacement.setAttribute("in", "SourceGraphic");
      feDisplacement.setAttribute("in2", "map");
      feDisplacement.setAttribute("xChannelSelector", "R");
      feDisplacement.setAttribute("yChannelSelector", "G");
      filter.append(feImage, feDisplacement);
    } else {
      // Triple-channel displacement for chromatic aberration (liquid-glass-react style)
      feDisplaceR = document.createElementNS(SVG_NS, "feDisplacementMap");
      feDisplaceR.setAttribute("in", "SourceGraphic");
      feDisplaceR.setAttribute("in2", "map");
      feDisplaceR.setAttribute("xChannelSelector", "R");
      feDisplaceR.setAttribute("yChannelSelector", "G");
      feDisplaceR.setAttribute("result", "dispR");

      const feMatrixR = document.createElementNS(SVG_NS, "feColorMatrix");
      feMatrixR.setAttribute("type", "matrix");
      feMatrixR.setAttribute("values", "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0");
      feMatrixR.setAttribute("result", "red");

      feDisplaceG = document.createElementNS(SVG_NS, "feDisplacementMap");
      feDisplaceG.setAttribute("in", "SourceGraphic");
      feDisplaceG.setAttribute("in2", "map");
      feDisplaceG.setAttribute("xChannelSelector", "R");
      feDisplaceG.setAttribute("yChannelSelector", "G");
      feDisplaceG.setAttribute("result", "dispG");

      const feMatrixG = document.createElementNS(SVG_NS, "feColorMatrix");
      feMatrixG.setAttribute("type", "matrix");
      feMatrixG.setAttribute("values", "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0");
      feMatrixG.setAttribute("result", "green");

      feDisplaceB = document.createElementNS(SVG_NS, "feDisplacementMap");
      feDisplaceB.setAttribute("in", "SourceGraphic");
      feDisplaceB.setAttribute("in2", "map");
      feDisplaceB.setAttribute("xChannelSelector", "R");
      feDisplaceB.setAttribute("yChannelSelector", "G");
      feDisplaceB.setAttribute("result", "dispB");

      const feMatrixB = document.createElementNS(SVG_NS, "feColorMatrix");
      feMatrixB.setAttribute("type", "matrix");
      feMatrixB.setAttribute("values", "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0");
      feMatrixB.setAttribute("result", "blue");

      const feBlendRG = document.createElementNS(SVG_NS, "feBlend");
      feBlendRG.setAttribute("in", "red");
      feBlendRG.setAttribute("in2", "green");
      feBlendRG.setAttribute("mode", "screen");
      feBlendRG.setAttribute("result", "rg");

      const feBlendFinal = document.createElementNS(SVG_NS, "feBlend");
      feBlendFinal.setAttribute("in", "rg");
      feBlendFinal.setAttribute("in2", "blue");
      feBlendFinal.setAttribute("mode", "screen");

      filter.append(
        feImage,
        feDisplaceR,
        feMatrixR,
        feDisplaceG,
        feMatrixG,
        feDisplaceB,
        feMatrixB,
        feBlendRG,
        feBlendFinal,
      );
    }
    defs.appendChild(filter);

    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        const width = Math.round(rect.width);
        const height = Math.round(rect.height);
        if (width < 8 || height < 8) return;

        const computedRadius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || radius;
        const map = buildDisplacementMap(width, height, computedRadius, band, displacement, lowCost);
        if (!map.url) return;

        // Dynamic pad: scale-aware instead of fixed 30px
        const pad = Math.ceil(map.scale * 1.5 + 4);
        filter.setAttribute("x", String(-pad));
        filter.setAttribute("y", String(-pad));
        filter.setAttribute("width", String(width + pad * 2));
        filter.setAttribute("height", String(height + pad * 2));

        feImage.setAttribute("x", "0");
        feImage.setAttribute("y", "0");
        feImage.setAttribute("width", String(width));
        feImage.setAttribute("height", String(height));
        feImage.setAttribute("href", map.url);
        feImage.setAttributeNS(XLINK_NS, "href", map.url);

        if (lowCost) {
          feDisplacement?.setAttribute("scale", map.scale.toFixed(2));
        } else {
          // Chromatic aberration: R channel displaced slightly more than G, B less
          const aberr = clamp(aberration, 0, 2);
          feDisplaceR?.setAttribute("scale", (map.scale * (1 + aberr * 0.08)).toFixed(2));
          feDisplaceG?.setAttribute("scale", (map.scale * (1 + aberr * 0.04)).toFixed(2));
          feDisplaceB?.setAttribute("scale", map.scale.toFixed(2));
        }
        el.style.setProperty("--lumi-refract-filter", `url(#${id})`);
        el.dataset.refract = lowCost ? "low" : "full";
      });
    };

    const observer = new ResizeObserver(update);
    observer.observe(el);
    update();
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      filter.remove();
      el.style.removeProperty("--lumi-refract-filter");
      delete el.dataset.refract;
    };
  }, [enabled, lowCost, radius, band, displacement, aberration, ref]);
}

/* ──────────────────────────────────────────────
 * LumiLiquidGlass component
 * ────────────────────────────────────────────── */

export const LumiLiquidGlass = forwardRef<HTMLElement, Props>(function LumiLiquidGlass({
  children,
  preset = "chrome",
  sample = DEFAULT_FRAME_SAMPLE,
  lowCost = false,
  interactive = false,
  as = "div",
  className = "",
  style,
  onPointerMove,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  ...props
}, ref) {
  const innerRef = useRef<HTMLElement | null>(null);
  useImperativeHandle(ref, () => innerRef.current as HTMLElement);
  useLiquidButtonMotion(innerRef, interactive);
  const gpuTier = useGpuTier();
  const config = LUMI_GLASS_PRESETS[preset];

  // Attach SDF displacement refraction (skipped on solid-GPU tier)
  const refractEnabled = gpuTier !== "solid";
  useEdgeDisplacement(
    innerRef,
    refractEnabled,
    lowCost,
    config.radius,
    config.refractionBand,
    config.displacement,
    config.aberration,
  );

  const { luminance, saturation, complexity } = sample;
  const readability = clamp(luminance * 0.54 + saturation * 0.24 + complexity * 0.22);
  const baseRgb = "255 255 255";
  const baseAlpha = clamp(config.opacity + luminance * 0.012 + complexity * 0.006, 0.018, 0.075);
  const shieldAlpha = clamp(luminance * 0.018 + saturation * 0.006, 0, 0.028);

  const textShadowAlpha = clamp(lerp(0.18, 0.52, luminance) * lerp(1, 1.25, saturation), 0.12, 0.58);
  const textShadowBlur = lerp(2, 8, luminance * clamp(complexity + saturation * 0.3));

  // Saturation is now a multiplier (1.32 = 132%)
  const saturationAmount = config.saturation;

  // Chromatic aberration influence on sheen — higher aberration presets get more edge sparkle
  const sheenAlpha = clamp(0.12 + config.aberration * 0.06, 0.08, 0.22) * clamp(1 - complexity * 0.38, 0.5, 1);
  const borderAlpha = clamp(0.14 + readability * 0.08, 0.12, 0.28);
  const shadowAlpha = clamp(0.11 * lerp(0.38, 0.82, luminance), 0.04, 0.12);
  const shadowY = preset === "popover" || preset === "hero" ? 12 : 8;
  const shadowBlur = preset === "popover" || preset === "hero" ? 36 : 24;

  const Element = as;
  const glassStyle: CSSProperties & Record<string, string | number> = {
    "--lumi-radius": `${config.radius}px`,
    "--lumi-glass-base-rgb": baseRgb,
    "--lumi-glass-base-alpha": baseAlpha,
    "--lumi-glass-shield-alpha": shieldAlpha,
    "--lumi-blur": `${config.blur}px`,
    "--lumi-saturation": saturationAmount,
    "--lumi-sheen-alpha": sheenAlpha,
    "--lumi-edge-alpha": borderAlpha,
    "--lumi-shadow-alpha": shadowAlpha,
    "--lumi-shadow-y": `${shadowY}px`,
    "--lumi-shadow-blur": `${shadowBlur}px`,
    "--lumi-text-shadow": `${textShadowAlpha.toFixed(3)}`,
    "--lumi-text-shadow-blur": `${textShadowBlur.toFixed(2)}px`,
    "--lumi-scale-x": 1,
    "--lumi-scale-y": 1,
    "--lumi-pointer-x": "50%",
    "--lumi-pointer-y": "0%",
    "--lumi-merge-x": "0px",
    "--lumi-merge-y": "0px",
    "--lumi-merge-w": "0px",
    "--lumi-merge-h": "0px",
    "--lumi-merge-opacity": 0,
    "--lumi-rim-angle": "128deg",
    "--lumi-refraction-strength": 0,
    "--lumi-press-glow": 0,
    ...style,
  };

  const handleMove = (event: PointerEvent<HTMLElement>) => {
    const el = innerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * 100;
    const py = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--lumi-pointer-x", `${px}%`);
    el.style.setProperty("--lumi-pointer-y", `${py}%`);

    const cx = clamp((px - 50) / 50, -1, 1);
    const cy = clamp((py - 50) / 50, -1, 1);
    el.style.setProperty("--lumi-rim-angle", `${128 + cx * 20 + cy * 7}deg`);
    el.style.setProperty("--lumi-refraction-strength", clamp(Math.max(Math.abs(cx), Math.abs(cy)) * 0.32 + 0.08, 0, 0.42).toFixed(3));

    if (interactive && !lowCost && config.elasticity > 0) {
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      const proximity = Math.max(0, 1 - dist / Math.max(180, Math.min(rect.width, rect.height) * 1.8));
      const nx = dist ? dx / dist : 0;
      const ny = dist ? dy / dist : 0;
      const f = Math.min(0.006, config.elasticity * proximity * 0.032);
      el.style.setProperty("--lumi-scale-x", String(1 + Math.abs(nx) * f - Math.abs(ny) * f * 0.45));
      el.style.setProperty("--lumi-scale-y", String(1 + Math.abs(ny) * f - Math.abs(nx) * f * 0.45));
    }
    onPointerMove?.(event);
  };

  const handleLeave = (event: PointerEvent<HTMLElement>) => {
    const el = innerRef.current;
    if (el) {
      el.style.setProperty("--lumi-pointer-x", "50%");
      el.style.setProperty("--lumi-pointer-y", "0%");
      el.style.setProperty("--lumi-scale-x", "1");
      el.style.setProperty("--lumi-scale-y", "1");
      el.style.setProperty("--lumi-rim-angle", "128deg");
      el.style.setProperty("--lumi-refraction-strength", "0");
      el.style.setProperty("--lumi-press-glow", "0");
    }
    onPointerLeave?.(event);
  };

  const handleDown = (event: PointerEvent<HTMLElement>) => {
    innerRef.current?.setAttribute("data-input", event.pointerType);
    innerRef.current?.style.setProperty("--lumi-press-glow", event.pointerType === "touch" ? "1" : "0.72");
    onPointerDown?.(event);
  };

  const handleUp = (event: PointerEvent<HTMLElement>) => {
    innerRef.current?.style.setProperty("--lumi-press-glow", "0");
    onPointerUp?.(event);
  };

  const handleCancel = (event: PointerEvent<HTMLElement>) => {
    innerRef.current?.style.setProperty("--lumi-press-glow", "0");
    onPointerCancel?.(event);
  };

  return (
    <Element
      ref={innerRef as never}
      className={`lumi-glass lumi-glass--${preset} ${interactive ? "is-interactive" : ""} ${className}`}
      data-cost={lowCost || gpuTier === "solid" ? "low" : "full"}
      data-gpu={gpuTier}
      style={glassStyle}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      {...props}
    >
      <span className="lumi-glass__backdrop" aria-hidden="true" />
      <span className="lumi-glass__shield" aria-hidden="true" />
      <span className="lumi-glass__edge" aria-hidden="true" />
      <span className="lumi-glass__merge" aria-hidden="true" />
      <div className="lumi-glass__content liquid-content">{children}</div>
    </Element>
  );
});

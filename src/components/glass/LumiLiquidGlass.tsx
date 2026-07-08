import { useId, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type PointerEvent, type ReactNode, type RefObject } from "react";
import { gsap } from "gsap";
import { DEFAULT_FRAME_SAMPLE, type FrameReadabilitySample } from "../../features/glass/glassTypes";
import { useGpuTier } from "../../features/glass/useGpuTier";
import { createDisplacementMap, type DisplacementMode } from "./DisplacementEngine";
import { GlassContainer } from "./GlassContainer";
import { LUMI_GLASS_PRESETS, type LumiGlassPresetName } from "./glassPresets";
import { useLiquidButtonMotion } from "../../features/motion/useLiquidButtonMotion";

type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  children: ReactNode;
  preset?: LumiGlassPresetName;
  sample?: FrameReadabilitySample;
  lowCost?: boolean;
  interactive?: boolean;
  as?: "div" | "aside" | "section" | "header";
};

type GlassStyle = CSSProperties & Record<`--lumi-${string}`, string | number>;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * clamp(amount);
}

export function LumiLiquidGlass({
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
}: Props) {
  const ref = useRef<HTMLElement | null>(null);
  const gpuTier = useGpuTier();
  const filterId = `lumi-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const config = LUMI_GLASS_PRESETS[preset];
  useLiquidButtonMotion(ref, interactive);
  const [width, height] = useElementSize(ref);

  // Debounce displacement map regeneration to avoid canvas/DataURL recreation during transitions
  const [debouncedWidth, setDebouncedWidth] = useState(width);
  const [debouncedHeight, setDebouncedHeight] = useState(height);

  useEffect(() => {
    if (width === 0 || height === 0) return;
    const handler = setTimeout(() => {
      setDebouncedWidth(width);
      setDebouncedHeight(height);
    }, 150); // 150ms debounce
    return () => clearTimeout(handler);
  }, [width, height]);

  const mode: DisplacementMode = preset === "hud" ? "polar" : preset === "island" || preset === "hero" ? "prominent" : "standard";
  const displacementMap = useMemo(() => createDisplacementMap({ width: debouncedWidth, height: debouncedHeight, radius: config.radius, mode }), [config.radius, debouncedHeight, mode, debouncedWidth]);

  // Dynamic physical refraction boost: spikes the edge refraction during sizes changes
  const [refractionBoost, setRefractionBoost] = useState(1);
  const prevSize = useRef<[number, number]>([0, 0]);

  useLayoutEffect(() => {
    if (prevSize.current[0] > 0 && prevSize.current[1] > 0) {
      const dw = Math.abs(width - prevSize.current[0]);
      const dh = Math.abs(height - prevSize.current[1]);
      if (dw > 3 || dh > 3) {
        const spike = Math.min(2.2, 1 + (dw + dh) * 0.006);
        setRefractionBoost(spike);
        gsap.to({ val: spike }, {
          val: 1,
          duration: 0.65,
          ease: "power2.out",
          overwrite: "auto",
          onUpdate: function() {
            setRefractionBoost(this.targets()[0].val);
          }
        });
      }
    }
    prevSize.current = [width, height];
  }, [width, height]);

  const rgb = sample.averageRgb ?? DEFAULT_FRAME_SAMPLE.averageRgb;
  const sampleUnavailable = sample === DEFAULT_FRAME_SAMPLE;
  const luminance = clamp(sample.luminance);
  const saturation = clamp(sample.saturation);
  const complexity = clamp(sample.complexity);
  const readability = clamp(luminance * 0.54 + saturation * 0.24 + complexity * 0.22);
  const needsShield = (lowCost && sampleUnavailable) || readability > 0.52;
  const gpuQuality = gpuTier === "blur" ? 1 : gpuTier === "translucent" ? 0.45 : 0;
  const popoverQuality = preset === "popover" && !lowCost ? 1 : gpuQuality;
  const costQuality = lowCost ? 0 : popoverQuality;
  const toneCompression = clamp(1 - saturation * 0.5 - complexity * 0.16, 0.54, 1);
  const effectiveSaturation = lowCost ? 1.08 : clamp((config.saturation / 100) * toneCompression, 0.6, 1.42);
  const contrastLift = clamp(luminance * 0.66 + saturation * 0.22 + complexity * 0.12);
  const baseAlpha = lowCost
    ? lerp(0.03, 0.17, contrastLift)
    : config.opacity + lerp(0, 0.12, contrastLift);
  const tintAlpha = lowCost ? lerp(0.004, 0.026, contrastLift) : lerp(0.004, 0.03, contrastLift);
  const edgeAlpha = lerp(0.38, 0.68, contrastLift);
  const shieldAlpha = lerp(0.02, 0.18, contrastLift);
  const shadowAlpha = clamp(lerp(0.14, 0.56, luminance) * lerp(1, 1.48, saturation), 0.12, 0.68);
  const shadowBlur = lerp(2, 12, luminance * clamp(complexity + saturation * 0.35));
  const shadowOffset = lerp(0.5, 1.8, luminance);
  const lightEdgeAlpha = lerp(0.32, 0.06, luminance) * lerp(1, 0.7, saturation);
  const displacementScale = costQuality >= 0.8 ? config.displacement * refractionBoost : 0;
  const blurAmount = lerp(1.5, config.blur, costQuality);
  const Element = as;
  const glassStyle: GlassStyle = {
    "--lumi-glass-rgb": rgb.join(" "),
    "--lumi-glass-blur": `${blurAmount}px`,
    "--lumi-glass-saturation": effectiveSaturation,
    "--lumi-glass-opacity": baseAlpha,
    "--lumi-glass-radius": `${config.radius}px`,
    "--lumi-glass-base-rgb": needsShield ? "10 13 18" : "255 255 255",
    "--lumi-glass-base-alpha": baseAlpha,
    "--lumi-glass-shadow-alpha": lerp(0.08, 0.24, contrastLift),
    "--lumi-glass-edge-alpha": edgeAlpha,
    "--lumi-glass-tint-alpha": tintAlpha,
    "--lumi-glass-content-shadow": `0 ${shadowOffset.toFixed(2)}px ${shadowBlur.toFixed(2)}px rgb(0 0 0 / ${shadowAlpha.toFixed(3)}), 0 0 1px rgb(255 255 255 / ${lightEdgeAlpha.toFixed(3)})`,
    "--lumi-glass-shield-alpha": shieldAlpha,
    "--lumi-glass-readability": readability,
    "--lumi-glass-aberration": config.aberration,
    "--lumi-glass-tone-map": toneCompression,
    "--lumi-glass-contrast-lift": contrastLift,
    "--lumi-elastic-scale-x": 1,
    "--lumi-elastic-scale-y": 1,
    "--lumi-pointer-x": "50%",
    "--lumi-pointer-y": "0%",
    ...style,
  };

  const move = (event: PointerEvent<HTMLElement>) => {
    if (interactive && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      ref.current.style.setProperty("--lumi-pointer-x", `${((event.clientX - rect.left) / rect.width) * 100}%`);
      ref.current.style.setProperty("--lumi-pointer-y", `${((event.clientY - rect.top) / rect.height) * 100}%`);
      if (!lowCost) {
        const dx = event.clientX - (rect.left + rect.width / 2);
        const dy = event.clientY - (rect.top + rect.height / 2);
        const distance = Math.hypot(dx, dy);
        const proximity = Math.max(0, 1 - distance / Math.max(180, Math.min(rect.width, rect.height) * 1.8));
        const nx = distance ? dx / distance : 0;
        const ny = distance ? dy / distance : 0;
        const factor = Math.min(0.006, config.elasticity * proximity * 0.036);
        ref.current.style.setProperty("--lumi-elastic-scale-x", `${1 + Math.abs(nx) * factor - Math.abs(ny) * factor * 0.45}`);
        ref.current.style.setProperty("--lumi-elastic-scale-y", `${1 + Math.abs(ny) * factor - Math.abs(nx) * factor * 0.45}`);
      }
    }
    onPointerMove?.(event);
  };

  const leave = (event: PointerEvent<HTMLElement>) => {
    ref.current?.style.setProperty("--lumi-pointer-x", "50%");
    ref.current?.style.setProperty("--lumi-pointer-y", "0%");
    ref.current?.style.setProperty("--lumi-elastic-scale-x", "1");
    ref.current?.style.setProperty("--lumi-elastic-scale-y", "1");
    onPointerLeave?.(event);
  };

  const press = (event: PointerEvent<HTMLElement>) => {
    ref.current?.setAttribute("data-input", event.pointerType);
    onPointerDown?.(event);
  };

  const release = (event: PointerEvent<HTMLElement>) => {
    onPointerUp?.(event);
  };

  const cancel = (event: PointerEvent<HTMLElement>) => {
    onPointerCancel?.(event);
  };

  return (
    <Element
      ref={ref as never}
      className={`lumi-glass lumi-glass--${preset} ${interactive ? "is-interactive" : ""} ${className}`}
      data-glass-cost={lowCost || costQuality < 0.8 ? "low" : "full"}
      data-glass-material={needsShield ? "shield" : "clear"}
      data-gpu-tier={gpuTier}
      style={glassStyle}
      onPointerMove={move}
      onPointerLeave={leave}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={cancel}
      {...props}
    >
      <GlassContainer
        filterId={filterId}
        displacementMap={displacementMap}
        width={width}
        height={height}
        displacementScale={displacementScale}
        aberration={config.aberration}
        mode={mode}
        lowCost={lowCost}
      >
        {children}
      </GlassContainer>
    </Element>
  );
}

function useElementSize(ref: RefObject<HTMLElement | null>) {
  const size = useRef<[number, number]>([0, 0]);
  const [, rerender] = ReactUseTick();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      const next: [number, number] = [Math.round(rect.width), Math.round(rect.height)];
      if (next[0] === size.current[0] && next[1] === size.current[1]) return;
      size.current = next;
      rerender();
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, rerender]);
  return size.current;
}

function ReactUseTick() {
  const [, setTick] = useState(0);
  return [0, () => setTick((value) => value + 1)] as const;
}

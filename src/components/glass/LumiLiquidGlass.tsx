import {
  forwardRef,
  useImperativeHandle,
  useRef,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { DEFAULT_FRAME_SAMPLE, type FrameReadabilitySample } from "../../features/glass/glassTypes";
import { useGpuTier } from "../../features/glass/useGpuTier";
import { useLiquidButtonMotion } from "../../features/motion/useLiquidButtonMotion";
import { createGlassMaterialStyle } from "./material/createGlassMaterialStyle";
import { useBackdropRefraction } from "./optics/useBackdropRefraction";
import { LUMI_GLASS_PRESETS, type LumiGlassPresetName } from "./glassPresets";
import { modeUsesBackdropRefraction, resolveGlassOpticsMode } from "./runtime/glassRuntime";

type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  children: ReactNode;
  preset?: LumiGlassPresetName;
  sample?: FrameReadabilitySample;
  lowCost?: boolean;
  playing?: boolean;
  interactive?: boolean;
  as?: "div" | "aside" | "section" | "header";
};

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export const LumiLiquidGlass = forwardRef<HTMLElement, Props>(function LumiLiquidGlass({
  children,
  preset = "chrome",
  sample = DEFAULT_FRAME_SAMPLE,
  lowCost = false,
  playing = false,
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
  const opticsMode = resolveGlassOpticsMode({ preset, gpuTier, lowCost, playing });
  const broadSurface = preset === "popover" || preset === "hero";
  const materialStyle = createGlassMaterialStyle(config, sample, broadSurface ? "broad" : "compact", style);

  useBackdropRefraction(innerRef, {
    enabled: modeUsesBackdropRefraction(opticsMode),
    quality: opticsMode === "lite" ? "lite" : "full",
    radius: config.radius,
    edgeThickness: config.edgeThickness,
    displacement: config.displacement,
  });

  const handleMove = (event: PointerEvent<HTMLElement>) => {
    const element = innerRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * 100;
    const py = ((event.clientY - rect.top) / rect.height) * 100;
    const cx = clamp((px - 50) / 50, -1, 1);
    const cy = clamp((py - 50) / 50, -1, 1);
    element.style.setProperty("--lumi-pointer-x", `${px}%`);
    element.style.setProperty("--lumi-pointer-y", `${py}%`);
    element.style.setProperty("--lumi-rim-angle", `${128 + cx * 20 + cy * 7}deg`);
    element.style.setProperty("--lumi-refraction-strength", clamp(Math.max(Math.abs(cx), Math.abs(cy)) * 0.32 + 0.08, 0, 0.42).toFixed(3));

    if (interactive && opticsMode === "full" && config.elasticity > 0) {
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy);
      const proximity = Math.max(0, 1 - distance / Math.max(180, Math.min(rect.width, rect.height) * 1.8));
      const nx = distance ? dx / distance : 0;
      const ny = distance ? dy / distance : 0;
      const force = Math.min(0.006, config.elasticity * proximity * 0.032);
      element.style.setProperty("--lumi-scale-x", String(1 + Math.abs(nx) * force - Math.abs(ny) * force * 0.45));
      element.style.setProperty("--lumi-scale-y", String(1 + Math.abs(ny) * force - Math.abs(nx) * force * 0.45));
    }
    onPointerMove?.(event);
  };

  const handleLeave = (event: PointerEvent<HTMLElement>) => {
    const element = innerRef.current;
    if (element) {
      element.style.setProperty("--lumi-pointer-x", "50%");
      element.style.setProperty("--lumi-pointer-y", "0%");
      element.style.setProperty("--lumi-scale-x", "1");
      element.style.setProperty("--lumi-scale-y", "1");
      element.style.setProperty("--lumi-rim-angle", "128deg");
      element.style.setProperty("--lumi-refraction-strength", "0");
      element.style.setProperty("--lumi-press-glow", "0");
    }
    onPointerLeave?.(event);
  };

  const handleDown = (event: PointerEvent<HTMLElement>) => {
    innerRef.current?.setAttribute("data-input", event.pointerType);
    innerRef.current?.style.setProperty("--lumi-press-glow", event.pointerType === "touch" ? "1" : "0.72");
    onPointerDown?.(event);
  };

  const clearPress = (event: PointerEvent<HTMLElement>) => {
    innerRef.current?.style.setProperty("--lumi-press-glow", "0");
    if (event.type === "pointercancel") onPointerCancel?.(event);
    else onPointerUp?.(event);
  };

  const Element = as;
  return (
    <Element
      ref={innerRef as never}
      className={`lumi-glass lumi-glass--${preset} ${interactive ? "is-interactive" : ""} ${className}`}
      data-cost={opticsMode === "simulated" || opticsMode === "solid" ? "low" : "full"}
      data-gpu={gpuTier}
      data-optics={opticsMode}
      data-optical-edge={config.edgeThickness}
      data-optical-displacement={config.displacement}
      style={materialStyle}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onPointerDown={handleDown}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      {...props}
    >
      <span className="lumi-glass__backdrop" aria-hidden="true" />
      <span className="lumi-glass__shield" aria-hidden="true" />
      <span className="lumi-glass__volume" aria-hidden="true" />
      <span className="lumi-glass__specular" aria-hidden="true" />
      <span className="lumi-glass__edge" aria-hidden="true" />
      <span className="lumi-glass__merge" aria-hidden="true" />
      <div className="lumi-glass__content liquid-content">{children}</div>
    </Element>
  );
});

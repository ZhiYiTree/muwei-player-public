import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type PointerEvent, type ReactNode, type RefObject } from "react";
import { DEFAULT_FRAME_SAMPLE, type FrameReadabilitySample } from "../../features/glass/glassTypes";
import { LUMI_GLASS_PRESETS, type LumiGlassPresetName } from "./glassPresets";

type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  children: ReactNode;
  preset?: LumiGlassPresetName;
  sample?: FrameReadabilitySample;
  lowCost?: boolean;
  interactive?: boolean;
  as?: "div" | "aside" | "section" | "header";
};

type GlassStyle = CSSProperties & Record<`--lumi-${string}`, string | number>;

function roundedRectDistance(x: number, y: number, width: number, height: number, radius: number) {
  const qx = Math.abs(x - width / 2) - (width / 2 - radius);
  const qy = Math.abs(y - height / 2) - (height / 2 - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

function createDisplacementMap(width: number, height: number, radius: number) {
  const sourceWidth = Math.max(1, width);
  const sourceHeight = Math.max(1, height);
  const renderScale = Math.min(1, 640 / sourceWidth, 320 / sourceHeight);
  const w = Math.max(1, Math.round(sourceWidth * renderScale));
  const h = Math.max(1, Math.round(sourceHeight * renderScale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d");
  if (!context) return "";

  const image = context.createImageData(w, h);
  const edgeWidth = Math.max(2, Math.min(12 * renderScale, Math.min(w, h) * 0.2));
  const r = Math.min(radius * renderScale, w / 2, h / 2);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sdf = roundedRectDistance(x + 0.5, y + 0.5, w, h, r);
      const insideDistance = Math.max(0, -sdf);
      let strength = 0;
      let nx = 0;
      let ny = 0;

      if (sdf <= 0 && insideDistance < edgeWidth) {
        const phase = insideDistance / edgeWidth;
        strength = Math.sin(Math.PI * phase);
        const gx = roundedRectDistance(x + 1.5, y + 0.5, w, h, r) - roundedRectDistance(x - 0.5, y + 0.5, w, h, r);
        const gy = roundedRectDistance(x + 0.5, y + 1.5, w, h, r) - roundedRectDistance(x + 0.5, y - 0.5, w, h, r);
        const magnitude = Math.hypot(gx, gy) || 1;
        nx = gx / magnitude;
        ny = gy / magnitude;
      }

      const index = (y * w + x) * 4;
      image.data[index] = Math.round(128 + nx * strength * 112);
      image.data[index + 1] = Math.round(128 + ny * strength * 112);
      image.data[index + 2] = 128;
      image.data[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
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
  ...props
}: Props) {
  const ref = useRef<HTMLElement | null>(null);
  const filterId = `lumi-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const config = LUMI_GLASS_PRESETS[preset];
  const [width, height] = useElementSize(ref);
  const displacementMap = useMemo(() => createDisplacementMap(width, height, config.radius), [config.radius, height, width]);
  const rgb = sample.averageRgb ?? DEFAULT_FRAME_SAMPLE.averageRgb;
  const Element = as;
  const glassStyle: GlassStyle = {
    "--lumi-glass-rgb": rgb.join(" "),
    "--lumi-glass-blur": `${lowCost ? Math.min(5, config.blur) : config.blur}px`,
    "--lumi-glass-saturation": lowCost ? 1.12 : config.saturation / 100,
    "--lumi-glass-opacity": lowCost ? Math.max(config.opacity, 0.1) : config.opacity,
    "--lumi-glass-radius": `${config.radius}px`,
    "--lumi-pointer-x": "50%",
    "--lumi-pointer-y": "0%",
    ...style,
  };

  const move = (event: PointerEvent<HTMLElement>) => {
    if (interactive && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      ref.current.style.setProperty("--lumi-pointer-x", `${((event.clientX - rect.left) / rect.width) * 100}%`);
      ref.current.style.setProperty("--lumi-pointer-y", `${((event.clientY - rect.top) / rect.height) * 100}%`);
    }
    onPointerMove?.(event);
  };

  const leave = (event: PointerEvent<HTMLElement>) => {
    ref.current?.style.setProperty("--lumi-pointer-x", "50%");
    ref.current?.style.setProperty("--lumi-pointer-y", "0%");
    onPointerLeave?.(event);
  };

  return (
    <Element
      ref={ref as never}
      className={`lumi-glass lumi-glass--${preset} ${interactive ? "is-interactive" : ""} ${className}`}
      data-glass-cost={lowCost ? "low" : "full"}
      style={glassStyle}
      onPointerMove={move}
      onPointerLeave={leave}
      {...props}
    >
      {!lowCost && width > 0 && height > 0 && (
        <svg className="lumi-glass__filter" width="0" height="0" aria-hidden="true">
          <defs>
            <filter id={filterId} x="-20%" y="-30%" width="140%" height="160%" colorInterpolationFilters="sRGB">
              <feImage href={displacementMap} width={width} height={height} result="map" preserveAspectRatio="none" />
              <feDisplacementMap in="SourceGraphic" in2="map" scale={config.displacement} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
        </svg>
      )}
      <span className="lumi-glass__warp" style={!lowCost ? { filter: `url(#${filterId})` } : undefined} aria-hidden="true" />
      <span className="lumi-glass__tint" aria-hidden="true" />
      <span className="lumi-glass__specular" aria-hidden="true" />
      <div className="lumi-glass__content liquid-content">{children}</div>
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

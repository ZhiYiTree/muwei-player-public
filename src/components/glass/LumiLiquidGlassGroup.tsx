import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { DEFAULT_FRAME_SAMPLE, type FrameReadabilitySample } from "../../features/glass/glassTypes";
import { LumiLiquidGlass } from "./LumiLiquidGlass";
import type { LumiGlassPresetName } from "./glassPresets";

type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
  children: ReactNode;
  preset?: LumiGlassPresetName;
  sample?: FrameReadabilitySample;
  lowCost?: boolean;
  playing?: boolean;
  interactive?: boolean;
  as?: "div" | "aside" | "section" | "header";
};

type MergeShape = { path: string; width: number; height: number } | null;

type LocalRect = { left: number; top: number; width: number; height: number };

function roundedBridgePath(first: LocalRect, second: LocalRect) {
  const [a, b] = first.left <= second.left ? [first, second] : [second, first];
  const aRight = a.left + a.width;
  const bRight = b.left + b.width;
  const top = Math.min(a.top, b.top);
  const bottom = Math.max(a.top + a.height, b.top + b.height);
  const height = bottom - top;
  const radiusA = Math.min(a.height / 2, a.width / 2);
  const radiusB = Math.min(b.height / 2, b.width / 2);
  const gap = Math.max(0, b.left - aRight);
  const neck = Math.max(5, Math.min(height * 0.34, height * 0.46 - gap * 0.16));
  const midX = (aRight + b.left) / 2;
  const bridgeTop = top + neck;
  const bridgeBottom = bottom - neck;

  // One continuous silhouette: the contact zone narrows into a liquid bridge
  // instead of stacking two rounded-rectangle borders on top of each other.
  return [
    `M ${a.left + radiusA} ${a.top}`,
    `H ${aRight - radiusA}`,
    `C ${aRight - radiusA * 0.18} ${a.top} ${aRight + gap * 0.2} ${bridgeTop} ${midX} ${bridgeTop}`,
    `C ${b.left - gap * 0.2} ${bridgeTop} ${b.left + radiusB * 0.18} ${b.top} ${b.left + radiusB} ${b.top}`,
    `H ${bRight - radiusB}`,
    `Q ${bRight} ${b.top} ${bRight} ${b.top + radiusB}`,
    `V ${b.top + b.height - radiusB}`,
    `Q ${bRight} ${b.top + b.height} ${bRight - radiusB} ${b.top + b.height}`,
    `H ${b.left + radiusB}`,
    `C ${b.left + radiusB * 0.18} ${b.top + b.height} ${b.left - gap * 0.2} ${bridgeBottom} ${midX} ${bridgeBottom}`,
    `C ${aRight + gap * 0.2} ${bridgeBottom} ${aRight - radiusA * 0.18} ${a.top + a.height} ${aRight - radiusA} ${a.top + a.height}`,
    `H ${a.left + radiusA}`,
    `Q ${a.left} ${a.top + a.height} ${a.left} ${a.top + a.height - radiusA}`,
    `V ${a.top + radiusA}`,
    `Q ${a.left} ${a.top} ${a.left + radiusA} ${a.top}`,
    "Z",
  ].join(" ");
}

export const LumiLiquidGlassGroup = forwardRef<HTMLElement, Props>(function LumiLiquidGlassGroup({
  children,
  preset = "chrome",
  sample = DEFAULT_FRAME_SAMPLE,
  lowCost = false,
  playing,
  interactive = true,
  className = "",
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  ...props
}, ref) {
  const glassRef = useRef<HTMLElement | null>(null);
  const releaseTimer = useRef<number | null>(null);
  const maskId = `lumi-liquid-mask-${useId().replace(/:/g, "")}`;
  const [shape, setShape] = useState<MergeShape>(null);
  useImperativeHandle(ref, () => glassRef.current as HTMLElement);

  const clearTimer = () => {
    if (releaseTimer.current !== null) window.clearTimeout(releaseTimer.current);
    releaseTimer.current = null;
  };

  const release = () => {
    const root = glassRef.current;
    if (!root) return;
    root.dataset.liquidMerge = "release";
    clearTimer();
    releaseTimer.current = window.setTimeout(() => {
      setShape(null);
      delete root.dataset.liquidMerge;
      releaseTimer.current = null;
    }, 230);
  };

  useEffect(() => () => clearTimer(), []);

  const activateMerge = (event: PointerEvent<HTMLElement>) => {
    // The bridge is a short-lived vector overlay, not another backdrop or
    // displacement pass, so it remains safe in the playback low-cost tier.
    if (!interactive || !(event.target instanceof Element)) return;
    const root = glassRef.current;
    const active = event.target.closest<HTMLElement>("[data-liquid-cell]");
    if (!root || !active || !root.contains(active)) return;

    const cells = Array.from(root.querySelectorAll<HTMLElement>("[data-liquid-cell]"));
    const activeRect = active.getBoundingClientRect();
    const partner = cells
      .filter((cell) => cell !== active)
      .map((cell) => ({ cell, rect: cell.getBoundingClientRect() }))
      .sort((left, right) => {
        const leftDistance = Math.abs(left.rect.left + left.rect.width / 2 - (activeRect.left + activeRect.width / 2));
        const rightDistance = Math.abs(right.rect.left + right.rect.width / 2 - (activeRect.left + activeRect.width / 2));
        return leftDistance - rightDistance;
      })[0];
    if (!partner) return;

    const rootRect = root.getBoundingClientRect();
    const first = { left: activeRect.left - rootRect.left, top: activeRect.top - rootRect.top, width: activeRect.width, height: activeRect.height };
    const second = { left: partner.rect.left - rootRect.left, top: partner.rect.top - rootRect.top, width: partner.rect.width, height: partner.rect.height };
    setShape({ path: roundedBridgePath(first, second), width: rootRect.width, height: rootRect.height });
    root.dataset.liquidMerge = "press";
    clearTimer();
  };

  return (
    <LumiLiquidGlass
      ref={glassRef}
      className={`lumi-glass-group ${className}`}
      preset={preset}
      sample={sample}
      lowCost={lowCost}
      playing={playing}
      interactive={false}
      data-liquid-group={interactive ? "interactive" : "static"}
      onPointerDown={(event) => { activateMerge(event); onPointerDown?.(event); }}
      onPointerUp={(event) => { release(); onPointerUp?.(event); }}
      onPointerCancel={(event) => { release(); onPointerCancel?.(event); }}
      onPointerLeave={(event) => { release(); onPointerLeave?.(event); }}
      {...props}
    >
      {shape && (
        <svg className="lumi-glass-group__merge-mask" viewBox={`0 0 ${shape.width} ${shape.height}`} aria-hidden="true">
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse">
              <path d={shape.path} fill="white" />
            </mask>
          </defs>
          <rect className="lumi-glass-group__merge-fill" width={shape.width} height={shape.height} mask={`url(#${maskId})`} />
          <path className="lumi-glass-group__merge-rim" d={shape.path} />
        </svg>
      )}
      <div className="lumi-glass-group__content">{children}</div>
    </LumiLiquidGlass>
  );
});

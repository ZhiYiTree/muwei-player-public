import type { ReactNode } from "react";
import { DisplacementFilter } from "./DisplacementFilter";
import type { DisplacementMode } from "./DisplacementEngine";

type Props = {
  children: ReactNode;
  filterId: string;
  displacementMap: string;
  width: number;
  height: number;
  displacementScale: number;
  aberration: number;
  mode: DisplacementMode;
  lowCost: boolean;
};

export function GlassContainer({ children, filterId, displacementMap, width, height, displacementScale, aberration, mode, lowCost }: Props) {
  return (
    <>
      {!lowCost && width > 0 && height > 0 && (
        <DisplacementFilter id={filterId} map={displacementMap} width={width} height={height} scale={displacementScale} aberration={aberration} mode={mode} />
      )}
      <span className="lumi-glass__warp" style={!lowCost ? { filter: `url(#${filterId})` } : undefined} aria-hidden="true" />
      <span className="lumi-glass__tint" aria-hidden="true" />
      <span className="lumi-glass__screen" aria-hidden="true" />
      <span className="lumi-glass__overlay" aria-hidden="true" />
      <span className="lumi-glass__merge-bridge" aria-hidden="true" />
      <span className="lumi-glass__specular" aria-hidden="true" />
      <div className="lumi-glass__content liquid-content">{children}</div>
    </>
  );
}

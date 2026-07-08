import type { DisplacementMode } from "./DisplacementEngine";

type Props = {
  id: string;
  map: string;
  width: number;
  height: number;
  scale: number;
  aberration: number;
  mode: DisplacementMode;
};

export function DisplacementFilter({ id, map, width, height, scale, aberration, mode }: Props) {
  const greenScale = scale * (1 - aberration * 0.05);
  const blueScale = scale * (1 - aberration * 0.1);
  const edgeAlpha = mode === "prominent" ? "0.9" : "0.74";

  return (
    <svg className="lumi-glass__filter" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id={id} x="-18%" y="-24%" width="136%" height="148%" colorInterpolationFilters="sRGB">
          <feImage href={map} width={width} height={height} result="map" preserveAspectRatio="none" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="G" result="glass-r" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={greenScale} xChannelSelector="R" yChannelSelector="G" result="glass-g" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={blueScale} xChannelSelector="R" yChannelSelector="G" result="glass-b" />
          <feColorMatrix in="glass-r" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feColorMatrix in="glass-g" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
          <feColorMatrix in="glass-b" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
          <feBlend in="red" in2="green" mode="screen" result="rg" />
          <feBlend in="rg" in2="blue" mode="screen" result="rgb" />
          <feGaussianBlur in="rgb" stdDeviation="0.18" result="soft-rgb" />
          <feColorMatrix in="map" type="matrix" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 ${edgeAlpha} 0 0`} result="edge-mask" />
          <feComposite in="soft-rgb" in2="edge-mask" operator="in" result="edge-rgb" />
          <feComposite in="SourceGraphic" in2="edge-mask" operator="out" result="center" />
          <feComposite in="edge-rgb" in2="center" operator="over" />
        </filter>
      </defs>
    </svg>
  );
}

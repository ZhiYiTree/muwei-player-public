import { useEffect, type RefObject } from "react";
import { createDisplacementMap, type DisplacementQuality } from "./displacementMap";
import { supportsSvgBackdrop } from "../runtime/glassRuntime";

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";
let filterSequence = 0;
let filterRoot: SVGSVGElement | null = null;

function ensureFilterRoot() {
  if (filterRoot && document.body.contains(filterRoot)) return filterRoot;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.dataset.lumiGlassFilters = "true";
  svg.style.cssText = "position:fixed;inset:0;width:0;height:0;overflow:hidden;pointer-events:none;";
  svg.appendChild(document.createElementNS(SVG_NS, "defs"));
  document.body.appendChild(svg);
  filterRoot = svg;
  return svg;
}

export function useBackdropRefraction(
  ref: RefObject<HTMLElement | null>,
  options: {
    enabled: boolean;
    quality: DisplacementQuality;
    radius: number;
    edgeThickness: number;
    displacement: number;
  },
) {
  const { enabled, quality, radius, edgeThickness, displacement } = options;

  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled || !supportsSvgBackdrop() || typeof ResizeObserver === "undefined") return;

    const filterId = `lumi-refract-${++filterSequence}`;
    const root = ensureFilterRoot();
    const defs = root.querySelector("defs")!;
    let frame = 0;

    const filter = document.createElementNS(SVG_NS, "filter");
    filter.setAttribute("id", filterId);
    filter.setAttribute("filterUnits", "userSpaceOnUse");
    filter.setAttribute("colorInterpolationFilters", "sRGB");

    const image = document.createElementNS(SVG_NS, "feImage");
    image.setAttribute("result", "map");
    image.setAttribute("preserveAspectRatio", "none");

    const displacementMap = document.createElementNS(SVG_NS, "feDisplacementMap");
    displacementMap.setAttribute("in", "SourceGraphic");
    displacementMap.setAttribute("in2", "map");
    displacementMap.setAttribute("xChannelSelector", "R");
    displacementMap.setAttribute("yChannelSelector", "G");
    filter.append(image, displacementMap);
    defs.appendChild(filter);

    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const rect = element.getBoundingClientRect();
        const width = Math.round(rect.width);
        const height = Math.round(rect.height);
        if (width < 8 || height < 8) return;
        const measuredRadius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || radius;
        const map = createDisplacementMap({ width, height, radius: measuredRadius, edgeThickness, displacement, quality });
        if (!map) return;

        filter.setAttribute("x", String(-map.pad));
        filter.setAttribute("y", String(-map.pad));
        filter.setAttribute("width", String(width + map.pad * 2));
        filter.setAttribute("height", String(height + map.pad * 2));
        image.setAttribute("x", "0");
        image.setAttribute("y", "0");
        image.setAttribute("width", String(width));
        image.setAttribute("height", String(height));
        image.setAttribute("href", map.url);
        image.setAttributeNS(XLINK_NS, "href", map.url);
        displacementMap.setAttribute("scale", map.scale.toFixed(2));
        element.style.setProperty("--lumi-refract-filter", `url(#${filterId})`);
        element.dataset.refract = quality;
      });
    };

    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      filter.remove();
      element.style.removeProperty("--lumi-refract-filter");
      delete element.dataset.refract;
    };
  }, [displacement, edgeThickness, enabled, quality, radius, ref]);
}

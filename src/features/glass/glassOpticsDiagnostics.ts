import { getDisplacementCacheSize } from "../../components/glass/optics/displacementMap";
import { supportsSvgBackdrop } from "../../components/glass/runtime/glassRuntime";

type GlassSurfaceDiagnostics = {
  className: string;
  optics: string;
  gpu: string;
  cost: string;
  refract: string;
  edgeThickness: string;
  displacement: string;
  backdropFilter: string;
};

export function getGlassOpticsDiagnostics() {
  const css = typeof CSS !== "undefined" && typeof CSS.supports === "function";
  const supportsBackdrop = css && CSS.supports("backdrop-filter", "blur(1px)");
  const supportsSvgReference = css && CSS.supports("filter", "url(#lumi-test)");
  const surfaces = Array.from(document.querySelectorAll<HTMLElement>(".lumi-glass")).map<GlassSurfaceDiagnostics>((surface) => {
    const backdrop = surface.querySelector<HTMLElement>(".lumi-glass__backdrop");
    return {
      className: surface.className,
      optics: surface.dataset.optics ?? "unknown",
      gpu: surface.dataset.gpu ?? "unknown",
      cost: surface.dataset.cost ?? "unknown",
      refract: surface.dataset.refract ?? "none",
      edgeThickness: surface.dataset.opticalEdge ?? "unknown",
      displacement: surface.dataset.opticalDisplacement ?? "unknown",
      backdropFilter: backdrop ? getComputedStyle(backdrop).backdropFilter : "none",
    };
  });

  return {
    support: {
      backdropFilter: supportsBackdrop,
      svgFilterReference: supportsSvgReference,
      svgBackdropCandidate: supportsSvgBackdrop(),
    },
    rendering: {
      htmlBackgroundSampleable: true,
      htmlVideoSampleable: true,
      nativeVideoHostSampleable: false,
      nativeVideoHostActive: Boolean(document.querySelector(".player-screen.is-native-compat")),
      reason: "The managed native VideoHost is a child HWND outside the WebView backdrop sampling chain.",
    },
    resources: {
      displacementMaps: getDisplacementCacheSize(),
      svgFilters: document.querySelectorAll("[data-lumi-glass-filters] filter").length,
    },
    surfaces,
  };
}

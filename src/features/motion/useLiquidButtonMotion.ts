import { useEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { springBouncy, springGentle } from "./springEasings";

const MOTION_SELECTOR = "button:not(:disabled):not([aria-disabled='true']), [data-liquid-cell='true']:not([aria-disabled='true'])";
const BUTTON_SELECTOR = "button:not(:disabled):not([aria-disabled='true'])";
const MERGE_DISTANCE = 34;

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function getGap(a: DOMRect, b: DOMRect) {
  const horizontalGap = b.left > a.right ? b.left - a.right : a.left > b.right ? a.left - b.right : 0;
  const verticalGap = b.top > a.bottom ? b.top - a.bottom : a.top > b.bottom ? a.top - b.bottom : 0;
  return Math.hypot(horizontalGap, verticalGap);
}

function setBridge(root: HTMLElement, target: HTMLElement, neighbor: HTMLElement | null) {
  const rootRect = root.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const rects = neighbor ? [targetRect, neighbor.getBoundingClientRect()] : [targetRect];
  const left = Math.min(...rects.map((rect) => rect.left)) - rootRect.left - 3;
  const top = Math.min(...rects.map((rect) => rect.top)) - rootRect.top - 3;
  const right = Math.max(...rects.map((rect) => rect.right)) - rootRect.left + 3;
  const bottom = Math.max(...rects.map((rect) => rect.bottom)) - rootRect.top + 3;
  const startX = targetRect.left - rootRect.left;
  const startY = targetRect.top - rootRect.top;

  gsap.killTweensOf(root);
  gsap.set(root, {
    "--lumi-merge-x": `${startX}px`,
    "--lumi-merge-y": `${startY}px`,
    "--lumi-merge-width": `${targetRect.width}px`,
    "--lumi-merge-height": `${targetRect.height}px`,
    "--lumi-merge-opacity": 0.42,
  });
  gsap.to(root, {
    "--lumi-merge-x": `${left}px`,
    "--lumi-merge-y": `${top}px`,
    "--lumi-merge-width": `${right - left}px`,
    "--lumi-merge-height": `${bottom - top}px`,
    "--lumi-merge-opacity": neighbor ? 0.72 : 0.34,
    duration: neighbor ? 0.16 : 0.1,
    ease: "power2.out",
    overwrite: "auto",
  });
}

function clearBridge(root: HTMLElement) {
  gsap.to(root, {
    "--lumi-merge-opacity": 0,
    duration: 0.24,
    ease: "power2.out",
    overwrite: "auto",
  });
}

export function useLiquidButtonMotion(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled || prefersReducedMotion()) return;

    const down = (event: PointerEvent) => {
      const target = (event.target as Element | null)?.closest(MOTION_SELECTOR) as HTMLElement | null;
      if (!target || !root.contains(target)) return;

      const targetRect = target.getBoundingClientRect();
      const group = (target.closest("[data-liquid-group='true']") as HTMLElement | null) ?? target.parentElement ?? root;
      const groupChildren = Array.from(group.children).filter((item): item is HTMLElement => item instanceof HTMLElement);
      const candidates = groupChildren.some((item) => item.matches(MOTION_SELECTOR))
        ? groupChildren.filter((item) => item.matches(MOTION_SELECTOR))
        : Array.from(group.querySelectorAll(MOTION_SELECTOR)).filter((item): item is HTMLElement => item instanceof HTMLElement);
      const siblings = candidates.filter((item) => item !== target);
      const neighbors = siblings
        .map((sibling) => ({ sibling, rect: sibling.getBoundingClientRect() }))
        .filter(({ rect }) => Math.abs((rect.top + rect.height / 2) - (targetRect.top + targetRect.height / 2)) < Math.max(rect.height, targetRect.height) * 0.9)
        .map(({ sibling, rect }) => ({ sibling, rect, gap: getGap(targetRect, rect) }))
        .filter(({ gap }) => gap <= MERGE_DISTANCE)
        .sort((a, b) => a.gap - b.gap);
      const nearest = neighbors[0]?.sibling ?? null;

      gsap.killTweensOf([target, ...siblings]);
      root.classList.add("is-liquid-merging");
      setBridge(root, target, nearest);
      gsap.to(target, {
        scale: event.pointerType === "touch" ? 0.88 : 0.93,
        "--lumi-button-glow": 0.34,
        duration: 0.11,
        ease: "power2.out",
        overwrite: "auto",
      });
      const neighborElements = neighbors.map(({ sibling }) => sibling);
      gsap.to(neighborElements, {
        scale: event.pointerType === "touch" ? 1.05 : 1.032,
        x: (index, sibling) => {
          const siblingRect = sibling.getBoundingClientRect();
          const direction = siblingRect.left < targetRect.left ? 1 : -1;
          return direction * Math.max(2, Math.min(8, MERGE_DISTANCE - neighbors[index].gap + 1) * 0.22);
        },
        duration: 0.14,
        ease: "power2.out",
        overwrite: "auto",
      });
      const farSiblings = siblings.filter((sibling) => !neighborElements.includes(sibling));
      gsap.to(farSiblings, {
        scale: 1.006,
        duration: 0.16,
        ease: "power2.out",
        overwrite: "auto",
      });
    };

    const up = (event: Event) => {
      const target = (event.target as Element | null)?.closest(MOTION_SELECTOR) as HTMLElement | null;
      const group = (target?.closest("[data-liquid-group='true']") as HTMLElement | null) ?? target?.parentElement ?? root;
      const groupChildren = Array.from(group.children).filter((item): item is HTMLElement => item instanceof HTMLElement);
      const buttons = groupChildren.some((item) => item.matches(MOTION_SELECTOR))
        ? groupChildren.filter((item) => item.matches(MOTION_SELECTOR))
        : Array.from(group.querySelectorAll(MOTION_SELECTOR)).filter((item): item is HTMLElement => item instanceof HTMLElement);
      if (!buttons.length) return;

      root.classList.remove("is-liquid-merging");
      clearBridge(root);
      gsap.to(buttons, {
        scale: 1,
        x: 0,
        "--lumi-button-glow": 0,
        duration: 0.48,
        ease: springBouncy,
        overwrite: "auto",
        clearProps: "x,scale",
      });
      if (target) {
        gsap.fromTo(target, { scale: 1.045 }, { scale: 1, duration: 0.34, ease: springGentle, overwrite: "auto", clearProps: "scale" });
      }
    };

    root.addEventListener("pointerdown", down);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    root.addEventListener("pointerleave", up);
    root.addEventListener("blur", up, true);
    return () => {
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
      root.removeEventListener("pointerleave", up);
      root.removeEventListener("blur", up, true);
    };
  }, [enabled, ref]);
}

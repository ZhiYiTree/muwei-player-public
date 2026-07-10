import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";

export function usePopoverAnimation(
  open: boolean,
  triggerSelector: string
) {
  const panelRef = useRef<HTMLElement | null>(null);
  const [originX, setOriginX] = useState("85%");
  const isFirstRender = useRef(true);

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;

    if (isFirstRender.current) {
      isFirstRender.current = false;
      // Set initial hidden state without playing animation on mount
      gsap.set(el, {
        autoAlpha: 0,
        scaleX: 0.92,
        scaleY: 0.82,
        y: -12,
        pointerEvents: "none",
      });
      return;
    }

    if (open) {
      // Find the trigger button to calculate dynamic transform origin
      const triggerEl = document.querySelector(triggerSelector);
      if (triggerEl && el) {
        const triggerRect = triggerEl.getBoundingClientRect();
        const popoverRect = el.getBoundingClientRect();
        // Compute relative horizontal center of the trigger button inside the popover coordinate space
        const relativeX = triggerRect.left + triggerRect.width / 2 - popoverRect.left;
        const percentX = (relativeX / popoverRect.width) * 100;
        const clampedPercentX = Math.max(0, Math.min(100, percentX));
        const newOriginX = `${clampedPercentX.toFixed(1)}%`;
        setOriginX(newOriginX);
        el.style.transformOrigin = `${newOriginX} 0px`;
      } else {
        el.style.transformOrigin = "85% 0px";
      }

      gsap.killTweensOf(el);

      // Animate entry with a bouncy jelly spring
      gsap.fromTo(
        el,
        {
          autoAlpha: 0,
          scaleX: 0.88,
          scaleY: 0.78,
          y: -15,
        },
        {
          autoAlpha: 1,
          scaleX: 1,
          scaleY: 1,
          y: 0,
          duration: 0.42,
          ease: "back.out(2.0)", // Bouncy spring easing
          pointerEvents: "auto",
        }
      );
    } else {
      gsap.killTweensOf(el);

      // Symmetric spring close animation
      gsap.to(el, {
        autoAlpha: 0,
        scaleX: 0.92,
        scaleY: 0.82,
        y: -12,
        duration: 0.28,
        ease: "back.in(1.5)", // Snappy exit curve
        pointerEvents: "none",
      });
    }
  }, [open, triggerSelector]);

  return { panelRef, originX };
}

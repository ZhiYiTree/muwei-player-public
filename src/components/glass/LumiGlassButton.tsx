import { forwardRef, useEffect, useRef, type ButtonHTMLAttributes, type MutableRefObject, type Ref } from "react";
import { gsap } from "gsap";
import { springBouncy } from "../../features/motion/springEasings";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; compact?: boolean };

function setRefs<T>(value: T, refs: Array<Ref<T> | MutableRefObject<T | null> | undefined>) {
  refs.forEach((ref) => {
    if (!ref) return;
    if (typeof ref === "function") ref(value);
    else (ref as MutableRefObject<T | null>).current = value;
  });
}

/**
 * Glass button with Apple-style Q-bounce spring feedback.
 * 
 * Uses GSAP elastic easing for press/release, matching Apple's
 * SwiftUI spring(duration: 0.42, bounce: 0.35).
 * 
 * When used inside an interactive LumiLiquidGlass container,
 * useLiquidButtonMotion handles sibling-aware animations.
 * This component provides its own standalone animation as a fallback
 * for buttons used outside interactive containers (e.g. home page).
 */
export const LumiGlassButton = forwardRef<HTMLButtonElement, Props>(function LumiGlassButton(
  { active = false, compact = false, className = "", ...props },
  ref,
) {
  const localRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const button = localRef.current;
    if (!button) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    // Only apply standalone spring if NOT inside an interactive glass container
    // (useLiquidButtonMotion handles buttons inside interactive containers)
    const isInsideInteractive = !!button.closest(".lumi-glass.is-interactive, .lumi-glass-group[data-liquid-group='interactive']");
    if (isInsideInteractive) return;

    const down = (e: PointerEvent) => {
      gsap.to(button, {
        scale: e.pointerType === "touch" ? 0.88 : 0.93,
        duration: 0.1,
        ease: "power2.out",
        overwrite: "auto",
      });
    };

    const up = () => {
      gsap.to(button, {
        scale: 1,
        duration: 0.5,
        ease: springBouncy,
        overwrite: "auto",
        clearProps: "scale",
      });
    };

    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointerleave", up);
    button.addEventListener("pointercancel", up);

    return () => {
      button.removeEventListener("pointerdown", down);
      button.removeEventListener("pointerup", up);
      button.removeEventListener("pointerleave", up);
      button.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <button
      ref={(value) => setRefs(value, [localRef, ref])}
      className={`lumi-glass-button ${active ? "is-active" : ""} ${compact ? "is-compact" : ""} ${className}`}
      {...props}
    />
  );
});

import { forwardRef, type ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; compact?: boolean };

export const LumiGlassButton = forwardRef<HTMLButtonElement, Props>(function LumiGlassButton(
  { active = false, compact = false, className = "", ...props },
  ref,
) {
  return <button ref={ref} className={`lumi-glass-button ${active ? "is-active" : ""} ${compact ? "is-compact" : ""} ${className}`} {...props} />;
});


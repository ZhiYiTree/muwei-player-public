import { memo, type ButtonHTMLAttributes, type ReactNode } from "react";
import { LumiGlassButton } from "../glass";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode; active?: boolean };

export const IconButton = memo(function IconButton({ label, children, active, className = "", ...props }: Props) {
  return <LumiGlassButton className={`icon-button ${className}`} active={active} aria-label={label} title={label} {...props}>{children}</LumiGlassButton>;
});

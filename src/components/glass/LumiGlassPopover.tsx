import { forwardRef, type ComponentProps } from "react";
import { LumiLiquidGlass } from "./LumiLiquidGlass";

export const LumiGlassPopover = forwardRef<HTMLElement, ComponentProps<typeof LumiLiquidGlass>>((props, ref) => {
  return <LumiLiquidGlass ref={ref} preset="popover" as="aside" {...props} />;
});

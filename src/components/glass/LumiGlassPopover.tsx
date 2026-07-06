import type { ComponentProps } from "react";
import { LumiLiquidGlass } from "./LumiLiquidGlass";

export function LumiGlassPopover(props: ComponentProps<typeof LumiLiquidGlass>) {
  return <LumiLiquidGlass preset="popover" as="aside" {...props} />;
}


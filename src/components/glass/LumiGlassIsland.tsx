import type { ComponentProps } from "react";
import { LumiLiquidGlass } from "./LumiLiquidGlass";

export function LumiGlassIsland(props: ComponentProps<typeof LumiLiquidGlass>) {
  return <LumiLiquidGlass preset="island" {...props} />;
}


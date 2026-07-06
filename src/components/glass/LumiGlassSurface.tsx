import type { ComponentProps } from "react";
import { LumiLiquidGlass } from "./LumiLiquidGlass";

export function LumiGlassSurface(props: ComponentProps<typeof LumiLiquidGlass>) {
  return <LumiLiquidGlass {...props} />;
}


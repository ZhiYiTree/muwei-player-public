import type { ComponentProps } from "react";
import { LumiLiquidGlass } from "./LumiLiquidGlass";

export function LumiGlassTile(props: ComponentProps<typeof LumiLiquidGlass>) {
  return <LumiLiquidGlass preset="tile" {...props} />;
}


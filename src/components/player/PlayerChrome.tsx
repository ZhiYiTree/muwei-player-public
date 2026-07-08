import type { ReactNode } from "react";
import { LumiGlassSurface } from "../glass";

export function PlayerChrome({ boostActive, children }: { boostActive: boolean; children: ReactNode }) {
  return <div className="chrome-layer">
    <LumiGlassSurface preset="hud" lowCost className={`speed-boost-hud ${boostActive ? "is-visible" : ""}`} aria-live="polite">3x</LumiGlassSurface>
    {children}
  </div>;
}

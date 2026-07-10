import type { SubtitleFormat } from "../filesystem/fileSystemTypes";
import type { EngineCapabilities } from "../playback/engineCapabilities";
import type { SubtitlePosition, SubtitlePreferences, SubtitleStylePreset } from "../storage/storageTypes";

export type SubtitleFallbackMode = "webview" | "native-authored" | "native-styled" | "unsupported";

export function getSubtitleStylePreset(
  preferences: SubtitlePreferences,
  capabilities: EngineCapabilities,
): SubtitleStylePreset {
  return preferences.stylePreset === "glass" && !capabilities.supportsGlassSubtitle
    ? "clear"
    : preferences.stylePreset;
}

export function shouldPreserveAssStyle(
  format: SubtitleFormat | "text" | null,
  preferences: SubtitlePreferences,
): boolean {
  return (format === "ass" || format === "ssa") && !preferences.overrideAssStyle;
}

export function getSubtitleFallbackMode(
  format: SubtitleFormat,
  capabilities: EngineCapabilities,
  preferences: SubtitlePreferences,
): SubtitleFallbackMode {
  if ((format === "ass" || format === "ssa") && !capabilities.supportsAss) return "unsupported";
  if (format === "ass" || format === "ssa") return shouldPreserveAssStyle(format, preferences) ? "native-authored" : "native-styled";
  return capabilities.supportsVideoHost ? "native-styled" : "webview";
}

export function getSubtitleSafeArea(position: SubtitlePosition, controlsVisible: boolean): number {
  if (position === "high") return 18;
  if (position === "middle") return 50;
  return controlsVisible ? 76 : 88;
}

export function mapSubtitlePreferencesToMpvOptions(
  preferences: SubtitlePreferences,
  capabilities: EngineCapabilities,
): Array<[string, string | number | boolean]> {
  const preset = getSubtitleStylePreset(preferences, capabilities);
  const baseSize = preferences.size === "small" ? 30 : preferences.size === "large" ? 40 : 34;
  const fontSize = preset === "accessibility" ? baseSize + 4 : baseSize;
  const position = preferences.position === "high" ? 24 : preferences.position === "middle" ? 64 : 94;

  const style = preset === "accessibility"
    ? { border: 3.0, shadow: 2.0, back: "#D9000000", color: "#FFFFFFFF" }
    : preset === "clear"
      ? { border: 1.2, shadow: 1.0, back: "#6B0C0E12", color: "#FFFFFFFF" }
      : preset === "glass"
        ? { border: 0.8, shadow: 1.0, back: "#9411141A", color: "#FFFFFFFF" }
        : { border: 1.5, shadow: 2.0, back: "#00000000", color: "#FFFFF6F6" }; // cinema / default

  return [
    ["sub-font", "Microsoft YaHei"],
    ["sub-font-size", fontSize],
    ["sub-color", style.color],
    ["sub-border-color", "#B8000000"],
    ["sub-border-size", style.border],
    ["sub-shadow-color", "#98000000"],
    ["sub-shadow-offset", style.shadow],
    ["sub-back-color", style.back],
    ["sub-pos", position],
    ["sub-margin-y", 28],
  ];
}

export type PlaybackEngineKind = "html5" | "mpv";
export type PlaybackMode = "auto" | "compatibility";

export interface MediaSourceInfo {
  name: string;
  hasNativePath: boolean;
  desktopApp: boolean;
}

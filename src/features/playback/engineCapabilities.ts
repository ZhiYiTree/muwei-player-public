import type { PlaybackEngineKind } from "./playbackEngineTypes";

export interface EngineCapabilities {
  supportsPip: boolean;
  supportsOverlayControls: boolean;
  supportsGlassSubtitle: boolean;
  supportsAss: boolean;
  supportsSubtitleStyleOverride: boolean;
  supportsAudioTracks: boolean;
  supportsVideoHost: boolean;
  supportsFrameTintSampling: boolean;
  supportsVolumeBoost: boolean;
}

export const HTML5_CAPABILITIES: EngineCapabilities = {
  supportsPip: true,
  supportsOverlayControls: true,
  supportsGlassSubtitle: true,
  supportsAss: false,
  supportsSubtitleStyleOverride: true,
  supportsAudioTracks: false,
  supportsVideoHost: false,
  supportsFrameTintSampling: true,
  supportsVolumeBoost: false,
};

export const MPV_CAPABILITIES: EngineCapabilities = {
  supportsPip: false,
  supportsOverlayControls: false,
  supportsGlassSubtitle: false,
  supportsAss: true,
  supportsSubtitleStyleOverride: true,
  supportsAudioTracks: true,
  supportsVideoHost: true,
  supportsFrameTintSampling: false,
  supportsVolumeBoost: true,
};

export function capabilitiesForEngine(engine: PlaybackEngineKind): EngineCapabilities {
  return engine === "mpv" ? MPV_CAPABILITIES : HTML5_CAPABILITIES;
}

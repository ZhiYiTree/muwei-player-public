import type { LocalFileSource } from "../filesystem/fileSystemTypes";
import type { EngineCapabilities } from "../playback/engineCapabilities";
import type { MpvPresentationMode, PlaybackEngine, PlaybackTrack, PlayerPhase } from "../playback/playbackTypes";
import type { SubtitlePreferences, VideoFitMode } from "../storage/storageTypes";

export interface PlayerSessionState {
  source: LocalFileSource | null;
  title: string;
  engine: PlaybackEngine;
  status: PlayerPhase;
  isPlaying: boolean;
  isPaused: boolean;
  duration: number;
  position: number;
  volume: number;
  muted: boolean;
  speed: number;
  subtitleTracks: PlaybackTrack[];
  audioTracks: PlaybackTrack[];
  subtitlePreferences: SubtitlePreferences;
  videoFitMode: VideoFitMode;
  presentationMode: MpvPresentationMode | null;
  capabilities: EngineCapabilities;
  error: string | null;
}

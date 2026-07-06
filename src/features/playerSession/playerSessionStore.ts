import { capabilitiesForEngine } from "../playback/engineCapabilities";
import { playbackStore } from "../playback/playbackStore";
import { DEFAULT_SUBTITLE_PREFS, type SubtitlePreferences, type VideoFitMode } from "../storage/storageTypes";
import type { LocalFileSource } from "../filesystem/fileSystemTypes";
import type { MpvPresentationMode } from "../playback/playbackTypes";
import type { PlayerSessionState } from "./playerSessionTypes";

type Listener = (state: PlayerSessionState) => void;

class PlayerSessionStore {
  private listeners = new Set<Listener>();
  private playbackTracks = playbackStore.get().tracks;
  private state: PlayerSessionState = this.fromPlayback();

  constructor() {
    playbackStore.subscribe(() => {
      this.state = this.fromPlayback(this.state);
      this.emit();
    });
  }

  private fromPlayback(previous?: PlayerSessionState): PlayerSessionState {
    const playback = playbackStore.get();
    const tracksChanged = this.playbackTracks !== playback.tracks;
    if (tracksChanged) this.playbackTracks = playback.tracks;
    return {
      source: previous?.source ?? null,
      title: playback.title,
      engine: playback.engine,
      status: playback.phase,
      isPlaying: playback.isPlaying,
      isPaused: playback.isPaused,
      duration: playback.duration,
      position: playback.position,
      volume: playback.volume,
      muted: playback.muted,
      speed: playback.speed,
      subtitleTracks: tracksChanged || !previous ? playback.tracks.filter((track) => track.kind === "subtitle") : previous.subtitleTracks,
      audioTracks: tracksChanged || !previous ? playback.tracks.filter((track) => track.kind === "audio") : previous.audioTracks,
      subtitlePreferences: previous?.subtitlePreferences ?? DEFAULT_SUBTITLE_PREFS,
      videoFitMode: previous?.videoFitMode ?? "fit",
      presentationMode: previous?.presentationMode ?? null,
      capabilities: capabilitiesForEngine(playback.engine),
      error: playback.error,
    };
  }

  get(): PlayerSessionState {
    return this.state;
  }

  setSource(source: LocalFileSource | null): void {
    this.state = { ...this.state, source };
    this.emit();
  }

  setSubtitlePreferences(subtitlePreferences: SubtitlePreferences): void {
    this.state = { ...this.state, subtitlePreferences };
    this.emit();
  }

  setVideoFitMode(videoFitMode: VideoFitMode): void {
    this.state = { ...this.state, videoFitMode };
    this.emit();
  }

  setPresentationMode(presentationMode: MpvPresentationMode | null): void {
    this.state = { ...this.state, presentationMode };
    this.emit();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.state);
  }
}

export const playerSessionStore = new PlayerSessionStore();

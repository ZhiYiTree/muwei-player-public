# Lumi Player Architecture Notes

## Product boundary

Lumi is one player shell with one active playback session. It is not two parallel products joined at the UI.

- The installed Windows application uses the bundled mpv sidecar as its primary playback engine.
- HTML5 Video remains a fallback for browser development preview, unavailable sidecar environments, and WebView-only capabilities such as system Picture-in-Picture and frame sampling.
- Users select behavior (`Automatic` or `Compatibility Priority`), not implementation names.
- UI decisions are based on engine capabilities instead of scattered engine-name checks.

## Rendering boundary

mpv is embedded into the Lumi window through the native VideoHost child window. Windows child-window z-order means the WebView cannot reliably paint interactive content over that native video surface. High-compatibility playback therefore keeps the video and WebView chrome in stable spatial regions instead of pretending that arbitrary overlays are available.

HTML5 Video remains able to host complete WebView overlays, system PiP, adaptive frame-tint sampling, and the full glass subtitle treatment. mpv owns broad format support, AVI/MKV/HEVC playback, stable rendering, audio-track selection, and native ASS/SSA rendering.

## Subtitle boundary

- SRT and VTT use Lumi subtitle preferences.
- ASS and SSA preserve authored styling by default.
- Enabling unified ASS styling explicitly allows Lumi to override authored styling.
- Glass subtitles on a native mpv surface degrade to the clear preset because a WebView glass layer cannot reliably cover the native child window.

## Service boundary

- `EngineManager` chooses the implementation for a media source and user mode.
- `PlayerSession` exposes one state model and current capabilities.
- `SubtitleService` owns subtitle preservation, fallback, styling, and safe-area rules.
- `PlaybackCommandService` owns play/pause, coalesced seeking, and temporary speed restoration.
- `DiagnosticsService` aggregates session, engine, VideoHost, track, storage, codec, and file-picker diagnostics without exposing full media paths.

The existing adapters remain the low-level execution boundary. During P2.0, PlayerSession is intentionally a thin facade over the proven playback store; history orchestration and some panel wiring remain in `Player.tsx` for later migration.

## Why not libmpv now

The sidecar plus `--wid` VideoHost path has passed lifecycle, seek, format, subtitle, DPI, and sustained playback tests. Moving to libmpv now would increase native integration and rendering risk without resolving a current release blocker. If Lumi later requires a fully unified immersive composition layer, evaluate libmpv, DirectComposition, or another native rendering surface as a separate architecture project.

This design studies the product and architecture patterns of IINA, mpv.net, Celluloid, and Haruna. It does not copy their source code or UI.

# Lumi Player

Lumi Player is a quiet, content-first Windows local video player built with Tauri 2, React, and TypeScript.

Current release: `0.1.0-beta.3`.

## Development

```powershell
npm install
npm run tauri dev
```

## Build

```powershell
npm run typecheck
npm run build
npm run tauri build
```

The Windows NSIS installer is written to `src-tauri/target/release/bundle/nsis/`.

## Beta capabilities

- Local video opening, native drag and drop, and persisted playback history
- Resume playback, speed controls, volume, fullscreen, and system Picture-in-Picture
- SRT and VTT subtitles
- Fit, fill, and original-size video display modes

## Known limits

AVI and ASS/SSA effects are not supported by the current HTML5 Video core. HEVC and MKV support depends on Windows and WebView2 codecs. The unsigned installer may trigger SmartScreen.

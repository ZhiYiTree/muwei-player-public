# 幕微

幕微 is a quiet, content-first Windows local video player built with Tauri 2, React, TypeScript, and a bundled compatibility playback sidecar.

Current beta: `0.1.0-beta.6`.

## Development

```powershell
npm install
npm run tauri dev
```

The package and internal code identifiers still use `lumi-player` where changing them would add migration risk.

## Build

```powershell
npm run typecheck
npm run build
npm run tauri build
```

The Windows NSIS installer is written to `src-tauri/target/release/bundle/nsis/`.

Before publishing a beta, run:

```powershell
npm run release:check
```

## Beta capabilities

- Local video opening, native drag and drop, and persisted playback history
- Resume playback, speed controls, volume, fullscreen, and system Picture-in-Picture
- SRT, VTT, and compatibility-priority subtitle handling
- Fit, fill, and original-size video display modes
- Automatic playback selection for lightweight and compatibility-priority scenarios
- Simplified Chinese Windows installer artwork and NSIS localization

## Known limits

Public 1.0 still requires updater infrastructure, Windows code signing, clean overwrite-update testing, and the full playback smoke matrix listed in `docs/RELEASE-1.0-DISTRIBUTION.md`. Unsigned beta installers may trigger SmartScreen.

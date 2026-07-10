# Lumi Player 1.0 Distribution Readiness

This checklist is the release gate for moving from beta builds to a public Windows 1.0.

## Drag And Drop

- The whole window must highlight when a video or subtitle is dragged over Lumi.
- The drop target must use Lumi glass styling and clear user-facing copy.
- Dragging a video plus subtitle together should open the video and attach the subtitle when possible.
- Default browser drag/drop behavior must stay hidden.

## Silent Install

NSIS installers support silent mode with `/S`. Lumi release smoke tests must verify:

```powershell
Start-Process ".\Lumi Player_1.0.0_x64-setup.exe" -ArgumentList "/S" -Wait
```

The installer should overwrite the previous Lumi Player install without asking the user to uninstall manually.

## Auto Update

Tauri updater is mandatory for 1.0, but it needs release infrastructure before it can be enabled:

- `tauri-plugin-updater` added on the Rust side.
- `@tauri-apps/plugin-updater` added on the frontend side.
- `tauri.conf.json` includes an `plugins.updater` block with production endpoints and the updater public key.
- CI stores the updater private key in `TAURI_SIGNING_PRIVATE_KEY`.
- Release artifacts are signed and published with an update manifest.
- The app exposes a quiet user-facing update flow: checking, downloading, ready to restart, update failed.

Do not ship a fake update button. If the updater endpoint or signing key is missing, the app should say updates are not configured for this build.

## Windows Code Signing

Unsigned Windows installers trigger SmartScreen warnings and should not be used for public 1.0.

Required before public release:

- EV or OV code-signing certificate available to CI.
- Timestamp server configured.
- NSIS installer and application executable signed.
- Fresh install on a clean Windows machine does not show the SmartScreen "Windows protected your PC" warning.

Suggested CI environment variables:

```text
LUMI_WINDOWS_CERT_PATH
LUMI_WINDOWS_CERT_PASSWORD
LUMI_WINDOWS_TIMESTAMP_URL
TAURI_SIGNING_PRIVATE_KEY
TAURI_SIGNING_PRIVATE_KEY_PASSWORD
LUMI_UPDATE_ENDPOINT
```

## Versioning

- Beta builds stay `0.1.0-beta.x`.
- Release candidates use `1.0.0-rc.x`.
- Public release uses `1.0.0`.
- Updater manifests must always point to a strictly higher semver version.

## 1.0 Release Gate

- `npm run typecheck` passes.
- `npm run build` passes.
- `npm run tauri build` passes.
- Silent install with `/S` succeeds.
- Installed app starts to Home without black screen.
- Update check reaches the configured endpoint.
- Update package signature verifies.
- Installer and app executable are Windows code-signed.
- MKV, M2TS, HEVC/H.265, HDR, Dolby Vision candidates, MP4, MOV, ASS, and SRT are covered in the playback smoke matrix.

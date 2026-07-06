# Third-Party Notices

## mpv

Lumi Player bundles an x86_64 Windows build of mpv for its optional high-compatibility playback mode.

- Project: https://mpv.io/
- Source: https://github.com/mpv-player/mpv
- Windows build: https://github.com/zhongfly/mpv-winbuild
- Bundled build: mpv v0.41.0-856-g33111f321, built 2026-07-03
- Archive SHA256: `1BF7C02B01686596D209F78E39B29DE8EBA1E01AFD74FF0B23FB67740BAF8811`
- License: GPL-2.0-or-later by default; see the upstream license for build-specific details.

No mpv source code is copied into Lumi Player. The executable is started as a separate process and controlled through mpv's JSON IPC protocol.

## Liquid Glass references

Lumi's local glass component adapts edge-refraction and SVG displacement techniques from the following MIT-licensed projects. No liquid-glass runtime package is bundled.

- https://github.com/rdev/liquid-glass-react
- https://github.com/shuding/liquid-glass
- https://github.com/shuding/svg-shaders
- https://github.com/Rethink-JS/rt-liquid-glass

# Third-Party Notices

Lumi Player uses or references the following open-source projects:

- `liquid-glass-react` by rdev, MIT License: https://github.com/rdev/liquid-glass-react
- `liquid-dom` by Liquid DOM contributors, MIT License: https://github.com/AndrewPrifer/liquid-dom
- `liquid-glass` by shuding, MIT License: https://github.com/shuding/liquid-glass
- `svg-shaders` by shuding, MIT License: https://github.com/shuding/svg-shaders
- `rt-liquid-glass` by Rethink-JS, MIT License: https://github.com/Rethink-JS/rt-liquid-glass

Lumi adapts and may vendor compatible portions of these projects' edge-refraction, SVG displacement, signed-distance-field, and spring layout techniques inside its local glass component system. No liquid-glass runtime package is bundled as an npm dependency.

The packaged application also includes mpv as a separate process. Full packaging details remain in `src-tauri/THIRD-PARTY-NOTICES.md`.

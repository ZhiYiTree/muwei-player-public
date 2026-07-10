# 幕微 Engineering Instructions

This file is the single current source of truth for the repository. Historical P0/P1/P2 prototype notes are intentionally removed. If code, comments, screenshots, or older documents disagree with this file, follow this file.

## 1. Product

幕微 is a local-first premium Windows video player with the restraint of IINA, the content focus of Apple TV, and the reliability expected from a native Windows media app.

- Public UI uses user concepts: 打开文件、继续观看、字幕、倍速、全屏、画面适应、兼容优先。
- Ordinary UI never exposes implementation terms such as mpv, HTML5, VideoHost, HWND, IPC, shader, or displacement map.
- The app uses one undecorated Tauri window. Keep the compact macOS-style traffic lights, their real window actions, and the draggable empty top strip. Do not restore a native Windows title bar.
- Use the official 幕微 projector-and-shadow-puppet mark. Internal `lumi` identifiers may remain when renaming would add migration risk.

## 2. Player anatomy

Keep the established player layout unless the user explicitly asks to redesign it.

- Top functional layer: back/title, one shared settings/list/subtitles/info group, and one real system Picture-in-Picture satellite.
- Bottom functional layer: one shared two-row playback island with timeline, transport, volume, and one separate circular fullscreen satellite.
- Fit modes live only in the top control center. The bottom satellite owns fullscreen enter/exit only.
- Do not add fake covers, decorative PiP windows, duplicated file actions, marketing headings, or technical status labels.
- Playback menus open from their trigger and use one outer surface with flat internal controls. Never nest glass cards inside glass popovers.

## 3. Playback architecture boundary

幕微 has one `PlayerSession` and two rendering paths selected through `EngineCapabilities`.

### HTML video path

- Prefer for MP4, M4V, MOV, and WebM when supported.
- The video and WebView chrome share a compositor, so bounded controls may sample and refract the video backdrop.
- Keep the video pixels unfiltered. All UI optics belong to the functional control layer above it.

### Compatibility path

- Use the bundled compatibility sidecar and managed Win32 VideoHost for MKV, AVI, transport streams, HEVC/HDR candidates, ASS-heavy media, or explicit Compatibility Priority.
- VideoHost is a child HWND above WebView content. WebView `backdrop-filter` cannot sample, cover, or distort its pixels.
- Controls stay outside the native video bounds; open panels reserve space by shrinking VideoHost.
- Compatibility glass is simulated from sampled/readability colors and edge lighting. Never claim it is real backdrop refraction.
- Do not replace this stable boundary with libmpv or an overlay window without a separate architecture decision.

## 4. Liquid glass definition

Liquid glass is a functional optical material, not frosted decoration.

Required characteristics:

- A near-clear center that preserves recognizable content underneath.
- Shape-bound lensing concentrated in an 8–14 CSS-pixel rounded perimeter.
- Directional one-pixel thickness: upper/left light, lower/right restrained dark edge.
- A localized specular response driven by CSS variables, never React render loops.
- Restrained cyan/magenta separation only on the rim.
- Fully opaque, sharp text and icons above every optical layer.
- Short, interruptible press/release feedback. Resting controls remain quiet.

The material must still read as glass when blur, color separation, and interaction are disabled. Real or simulated lensing plus thickness establishes the material; blur and chroma only support it.

## 5. Glass architecture

The implementation is split into five responsibilities. Do not collapse them back into one component.

```text
glass/
├─ runtime/          capability and mode selection
├─ optics/           SDF map generation, cache, SVG filter lifecycle
├─ material/         adaptive CSS variable calculation
├─ LumiLiquidGlass   one optical surface and sharp content slot
└─ LumiLiquidGlassGroup
   ├─ one shared optical surface
   ├─ one shared backdrop sample/filter
   ├─ one temporary union/bridge mask
   └─ independent semantic hit targets
```

### Runtime modes

Every surface resolves to exactly one mode:

| Mode | Use | Rendering |
| --- | --- | --- |
| `full` | Paused/static bounded chrome over HTML content | Cached shape SDF + one neutral SVG displacement pass + CSS material rim |
| `lite` | Visible controls during HTML video playback | Reduced-resolution cached map, reduced scale, one neutral displacement pass, no RGB recomposition |
| `edge` | Popovers and broad WebView panels | Stable CSS edge/specular material, no runtime backdrop displacement |
| `simulated` | Native VideoHost, fullscreen, 4K, unsupported SVG backdrop | Adaptive tint/readability + CSS thickness and edge light, no backdrop blur fallback |
| `solid` | Software/very low GPU fallback | Readable solid surface, no optical work |

Broad surfaces must never use runtime SVG backdrop displacement. Bounded playback chrome is eligible only when artifact and frame-time checks pass.

### Displacement map contract

- Inputs are measured `width`, `height`, computed `cornerRadius`, physical `edgeThickness`, target `displacementScale`, DPR tier, and quality tier.
- Compute a rounded-rectangle signed distance field in real CSS-pixel geometry. Do not use fixed normalized dimensions such as `0.3 / 0.2 / 0.6`.
- Center map values remain neutral at `0.5`; only the rounded perimeter carries displacement vectors.
- The profile rises through the inner edge band, peaks before the boundary, and eases down at the outermost edge.
- Encode X in R and Y in G. Use a single neutral `feDisplacementMap` for background lensing.
- Do not reconstruct displaced R/G/B channels with `screen`; Chromium/WebView2 can produce full-width chromatic seams and alpha artifacts. Rim chroma belongs in CSS.
- Use `color-interpolation-filters="sRGB"`, measured filter regions, and one filter definition per optical surface.
- Cache maps by all geometry and quality inputs. Generate only on mount/resize/mode changes, never per pointer frame.

### Material layer order

```text
backdrop sampler/refraction
→ adaptive readability shield
→ one-pixel directional volume
→ localized specular rim
→ restrained chromatic rim
→ temporary group union/bridge
→ sharp semantic content
```

Do not apply `opacity`, `filter`, `mask`, `mix-blend-mode`, or another `backdrop-filter` to ancestors of a sampling layer; these can create a backdrop root and cut the material off from the video.

### Group contract

- Related actions use one `LumiLiquidGlassGroup`, never overlapping complete `LumiLiquidGlass` instances.
- The group owns one sample, one filter, one material edge, and one highlight field.
- Buttons own semantics, focus, pointer hit areas, and content only; their backgrounds stay transparent.
- A short-lived vector bridge may connect the active action to its nearest neighbor. The bridge adds no second blur or backdrop pass.
- The top toolbar must not show separate white blobs behind actions.

## 6. Interaction and motion

- Pointer movement updates only CSS variables through direct style writes or one RAF-coalesced writer. Do not call React `setState` on every pointer move.
- Do not force `top: 50%`, `left: 50%`, or `translate(-50%, -50%)` inside material components. Glass participates in normal flex/grid/document flow.
- Press compression is restrained. Geometry/edge response must carry the liquid feeling; whole-control scaling is secondary.
- Menus materialize from their trigger. Screen changes may use the View Transitions API when available.
- Reduced motion removes spatial travel and spring overshoot while preserving state visibility.
- Sleep-timer droplets may burst outward, but collapse opacity must finish around 70 ms and return around 150 ms so circles never visibly collect at the center.

## 7. Adaptive readability

- Sample low-frequency luminance, saturation, and complexity from the actual HTML video region when available.
- Readability compensation is continuous, not a binary light/dark switch.
- High saturation reduces material saturation before opacity increases.
- Adjust localized shield alpha, text shadow, rim visibility, and tint; never gray or filter the video itself.
- Native VideoHost uses available frame tint/readability information only. It does not pretend to sample live pixels through CSS.

## 8. Performance budgets

- Always-visible playback chrome is the strictest tier.
- One group equals one backdrop/filter layer.
- No per-button SVG filters in toolbars or transport groups.
- No runtime turbulence, animated displacement-map regeneration, animated blur, full-surface shimmer, or broad `will-change` promotion.
- Full mode may use DPR up to 2; lite mode uses reduced DPR and displacement strength.
- Fullscreen, 4K, hidden controls, unsupported SVG backdrop, native VideoHost, and low GPU tiers downgrade automatically.
- Keep a bounded LRU displacement-map cache and remove filter definitions on unmount.
- Treat continuous Chrome frame drops, resize stalls, or shader stripes as release-blocking glass defects.

## 9. Visual rules

- Keep centers transparent; do not solve visibility with pearl-white fog, deep black fill, or broad cyan tint.
- Avoid large external shadows, internal shadow masses, neon borders, colored bloom, and plastic-looking uniform white outlines.
- Specular light is directional and localized. Chroma is occasional and edge-only.
- Content stays fully opaque. Never apply optical filters to text, icons, subtitles, or the real video surface.
- Home sidebar glass stays neutral clear. Popovers use one stable surface with flat controls.
- Scrollable surfaces hide horizontal scrollbars and use a narrow low-contrast vertical thumb.

## 10. Diagnostics and acceptance

Use the local server and open the preview yourself. Do not hand server-start instructions to the user when you can run it.

Required checks after material changes:

1. `npm run typecheck`
2. `npm run build`
3. `git diff --check`
4. Browser load, meaningful content, no Vite overlay, no application console errors.
5. Same-state screenshots with the filter enabled and disabled over:
   - a normal HTML image,
   - an HTML5 video,
   - the compatibility path documented as non-sampleable.
6. Inspect `window.__lumiGlassDiagnostics()` and confirm the intended mode/filter count.
7. Use `?glass-optics=full` only as a development diagnostic override; it must not change production policy.
8. For visual handoff, update `design-qa.md` with source reference, implementation screenshot, viewport, state, findings, fixes, and exactly `final result: passed` or `blocked`.

Acceptance requires visible background displacement on the HTML image and HTML5 paths with blur disabled. A transparent outline around unchanged content is not finished glass.

## 11. Product behavior that must remain real

- Picture-in-Picture uses the real system API. Compatibility playback temporarily hands the current source/position to HTML video for PiP and returns afterward.
- Fit modes reach both paths: Fill, Fit, and Original map to their real engine capabilities.
- File opening uses the Rust-owned Win32 picker plus a frontend in-flight lock.
- ArrowRight hold reserves 320 ms for temporary 3× playback and restores speed on keyup, blur, visibility loss, source/engine change, or leaving the player.
- Browser and native playback areas suppress default context menus; editable fields may keep theirs.
- Drag-and-drop shows one whole-window native-quality affordance and accepts video plus subtitle files together.
- Continue Watching reopens stored absolute paths in Tauri; browser-only history may request relocation once.

## 12. Licensing and research basis

Permissively licensed code may be adapted when it improves the product, but preserve copyright/license notices in `THIRD_PARTY_NOTICES.md`. Do not copy GPL/copyleft player code into the distributed app.

Primary references:

- Local reference: `C:/Users/94232/Desktop/liquid-glass-react-master/` (MIT). Learn from its backdrop/content separation, parameters, and edge intent; do not inherit forced center positioning, per-pointer React state, fixed shader geometry, or per-instance toolbar filters.
- `https://github.com/rdev/liquid-glass-react` and Issues #3, #20, #22, #29: evidence for Chrome frame cost, forced centering, layer overlap, and shader stripe failure modes.
- `https://github.com/shuding/liquid-glass`: minimal Canvas displacement map + SVG filter mechanism.
- `https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feDisplacementMap`: displacement formula and channel semantics.
- `https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter`: backdrop-root boundaries.
- `https://developer.apple.com/videos/play/wwdc2025/219/`: lensing, adaptivity, functional-layer, and quiet-resting-state principles.
- `https://developer.apple.com/videos/play/wwdc2025/310/`: group nearby glass shapes for uniform appearance and shared content sampling.
- `https://bugs.webkit.org/show_bug.cgi?id=245510`: SVG URL backdrop displacement cannot be assumed outside Chromium/WebView2.
- `https://github.com/AndrewPrifer/liquid-dom`: WebGPU is a future research path only; its DOM rendering currently requires WebGPU and experimental HTML-in-Canvas support.

## 13. Distribution

- Keep the public version in Beta until release gates pass.
- Official release requires overwrite updates through the Tauri updater, clean uninstall, preference migration, crash recovery, Windows signing with timestamping, and silent NSIS update-flow tests.
- Do not expose a fake updater when endpoints or signing keys are absent.
- Installer artwork uses the official projector-and-shadow-puppet mark, product-level Simplified Chinese copy, and Windows 7/10-compatible rounded-region fallback with DWM enhancement where available.

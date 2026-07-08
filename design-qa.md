# Lumi Player Motion and Adaptive Glass QA

- Source visual truth: `C:/Users/94232/Documents/视频播放器/artifacts/beta5-frameless-home-scrollbar.png`
- Implementation screenshot: `C:/Users/94232/Documents/视频播放器/artifacts/p23-motion-home-final.png`
- Full-view comparison: `C:/Users/94232/Documents/视频播放器/artifacts/p23-motion-glass-comparison.png`
- Focused glass/menu evidence: `C:/Users/94232/Documents/视频播放器/artifacts/p23-motion-shield-menu.png`
- Focused playback evidence: `C:/Users/94232/Documents/视频播放器/artifacts/p23-motion-player.png`
- Responsive evidence: `C:/Users/94232/Documents/视频播放器/artifacts/p23-motion-home-900.png`
- Viewport: 1408 x 932 desktop; 900 x 640 compact desktop
- State: Home baseline versus Home adaptive-clear; Player Shield control center

**Findings**
- No actionable P0, P1, or P2 mismatch remains.
- Home composition, typography, asset crop, spacing, copy, and control hierarchy remain stable against the baseline.
- The Home sidebar resolves to Clear material; playback chrome and menus resolve to Shield when sampling is unavailable or the sampled region is bright, saturated, or complex.
- Shield remains localized to controls and menus. The video surface is not filtered or dimmed.
- At 900 x 640 there is no horizontal overflow and primary actions remain visible.

**Interaction Evidence**
- WebView2 exposes `document.startViewTransition`; screen changes create active `::view-transition-old(root)` and `::view-transition-new(root)` animations.
- Player menus retain trigger-relative transform origins and use faster exit than entry.
- Synthetic direct-touch input sets `data-input="touch"` on the glass surface, activating stronger press compression; fine-pointer hover remains restrained.
- Reduced-motion CSS removes spatial animation and View Transition animation.

**Required Fidelity Surfaces**
- Fonts and typography: unchanged from the approved beta.5 baseline.
- Spacing and layout rhythm: unchanged; motion does not trigger layout movement.
- Colors and tokens: Clear and Shield share the same content and edge tokens, changing only localized backing and separation.
- Image quality: home and video assets remain unfiltered and retain their original crop and sharpness.
- Copy and content: no user-facing technical terminology or explanatory UI was added.

**Performance Review**
- No runtime animation dependency was added.
- Screen and menu movement uses transform and opacity.
- Material adaptation transitions background color and shadow only.
- Blur and SVG displacement are not animated during playback.
- Existing playback/fullscreen/4K low-cost behavior remains active.

**Patches Since Previous QA**
- Added interruptible native View Transitions with a CSS fallback.
- Added input-modality-specific pointer feedback.
- Added adaptive Clear and Shield glass material states.
- Added conservative Shield fallback when frame sampling is unavailable.
- Unified menu, selection, control-bar, and toast timing tokens.
- Added research and implementation rationale under `docs/`.

**Follow-up Polish**
- P3: collect user feedback on the Shield threshold across HDR and unusually bright subtitle-heavy footage.

final result: passed

# P2.5 Continuous Readability Compensation

- User feedback: two-state clear/shield is too crude compared with HarmonyOS-style intelligent inversion and color compensation.
- Patch: `LumiLiquidGlass` now maps luminance, saturation, and complexity into continuous text shadow, light edge, tint alpha, edge alpha, and base alpha values.
- Patch: high saturation now compresses effective glass saturation before opacity increases, reducing color collision behind white foreground text.
- Patch: added `useGpuTier()` with WebGL renderer and coarse device signals to degrade BLUR -> TRANSLUCENT -> SOLID without external dependencies.
- Constraint kept: player chrome remains on the unified low-cost path, so playback controls do not regain mismatched SVG displacement.
- Evidence: `artifacts/p25-continuous-glass-home.png`; CDP reported no horizontal overflow and continuous variables such as `tone: 0.8964`, computed shadow, and GPU tier.

final result: passed

# P2.5 mpv Poster Capture

- User feedback: real posters should be generated from playback when possible, not by doing a separate decode path.
- Patch: added a narrow Rust command `mpv_capture_poster` that asks the running mpv session for `screenshot-to-file`, reads the temporary JPEG bytes from app cache, then removes the temporary file.
- Patch: added frontend `captureMpvPoster()` to resize that current frame to 480px, extract a tint, and save it into the existing IndexedDB poster store.
- Behavior: mpv playback captures once after about 4.2 seconds; the first pause can force one overwrite because paused frames are usually more representative.
- Safety: failures are silent and fall back to the existing Lumi poster/tint state; HTML5 keeps the existing hidden-video thumbnail fallback.

final result: build verified

# P2.4 Implementation Guide Glass QA

- Source: `G:/IMPLEMENTATION-GUIDE.md`, plus the supplied cyan/blue water-glass background options.
- Chosen background: `ChatGPT Image 2026年7月6日 23_37_20.png`, copied to `src/assets/lumi-liquid-home-bg.png`. It reads more liquid, transparent, and optimistic than the colder blue-white option.
- Implementation notes: introduced a reusable Canvas 2D displacement engine, SVG displacement filter component, glass container layer, and lightweight spring solver exports without adding runtime dependencies.
- Performance guard: displacement maps are capped at 256px and cached; playback low-cost mode disables SVG filter work and keeps blur at a cheap 1.5px path.
- Design decision: keep center transparency and place optical weight on the rounded edge/specular layers, matching Lumi's existing rule against black glass masks and cheap glow.

final result: pending visual verification

# P2.4 Bias and Mismatched Refraction Patch

- User feedback: Home sidebar glass was color-biased, and playback chrome showed inconsistent refraction between separate controls.
- Patch: Home sidebar now overrides glass tokens to neutral white clear material with very low tint and saturation, instead of inheriting background cyan/green.
- Patch: Playback chrome, top tools, PiP satellite, bottom island, fullscreen satellite, panels, and temporary 3x HUD now force the same low-cost clear path, disabling per-instance SVG filters in the player.
- Evidence: `artifacts/p24-fix-home-neutral-glass.png` and `artifacts/p24-fix-player-unified-glass.png`.
- CDP check: Home has no horizontal overflow and uses `lumi-liquid-home-bg`; player chrome reported `filteredCount: 0`.

final result: passed

# Prototype Instructions

Run the local server yourself and open the preview in the in-app browser. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

P0.6 keeps the established player visuals intact: use the real system Picture-in-Picture API only, never show a decorative PiP shell, and keep the playback-page file opener as a lightweight icon in the existing top tool capsule.

The playback controls are intentionally split by responsibility: the top capsule owns settings, subtitles, information, and Picture-in-Picture; the bottom bar owns playback plus one fullscreen satellite. Keep the control center lightweight, preserve the real empty home state, and reopen Tauri history from stored absolute paths without prompting for the file again.

The bottom satellite now owns fullscreen enter/exit only. Video fit modes belong exclusively to the top control center. Lumi Player uses an undecorated Tauri window with compact macOS-style traffic lights above the Home brand; they must call the real close, minimize, and maximize/restore APIs, and the empty top strip must remain draggable. Do not restore or duplicate the native Windows title bar.

P1.0 uses adaptive glass that borrows low-frequency regional color and readability data from the current video without filtering the video itself. Keep text and icons fully opaque above the optical layers, default to the balanced preset, and automatically reduce blur, refraction, and chromatic effects during playback, fullscreen, or 4K workloads.

P1.1 keeps HTML5 Video as the lightweight engine and adds a bundled mpv subprocess as the optional high-compatibility engine. The UI names are Auto, Lightweight, and High Compatibility; do not expose the mpv brand in ordinary controls. The first subprocess implementation owns a separate native video window controlled by Lumi through JSON IPC; do not claim that it is embedded beneath the WebView chrome.

P2.1 replaces page-level glass styling with the LumiGlass component system. Use a modular control-center density inspired by Apple Control Center, a quiet sidebar/list hierarchy for Home, and an immersive first viewport without fake media covers. Playback chrome uses a single two-row bottom island with timeline above and playback, volume, and fullscreen below. Keep optical effects outside the real video surface and lower refraction cost during playback, fullscreen, or 4K workloads.

P1.9 replaces the Tauri dialog plugin path with one Rust-owned Win32 file picker and a shared frontend in-flight lock. Keep seek commits coalesced with optimistic UI updates, reserve a 320 ms ArrowRight hold for temporary 3x playback, and always restore that temporary speed on keyup, blur, visibility loss, file/engine changes, or leaving the player. Browser and native playback areas must not expose default context menus; real editable text fields may retain theirs.

P2.0 defines Lumi as one mpv-first player shell with one PlayerSession. The installed app chooses the bundled mpv sidecar by default; HTML5 is a browser/dev or unavailable-sidecar fallback, not a parallel user-facing mode. UI must use EngineCapabilities instead of engine-name checks, and user-facing playback choices remain Automatic and Compatibility Priority. Preserve the stable sidecar plus VideoHost rendering boundary and do not pursue libmpv or copy GPL project code during this architecture phase.

P1.4 validated mpv `--wid` with a managed Win32 VideoHost. High-compatibility playback now uses a child HWND inside the Lumi main window. Native child windows sit above WebView content, so keep the stable split layout: top and bottom controls remain outside the native video bounds, and open side panels reserve space by shrinking the VideoHost. Do not claim that WebView overlays can cover the native video, and do not add an overlay window unless this conservative layout becomes insufficient.

P1.7 uses Cinema as the default subtitle preset, with Clear, Glass, and Accessibility alternatives. HTML5 renders SRT/VTT through native cues; its Glass preset is a readable translucent fallback rather than true liquid glass. High-compatibility playback maps text subtitle presets to native subtitle properties, while ASS/SSA keeps authored styles unless the user explicitly enables unified styling.

P1.8 keeps the version at beta.3 until release-candidate pressure gates pass. Installed-build testing found repeated native file-dialog calls retain handles and worker threads, while engine switching, fullscreen, minimize/restore, VideoHost, and mpv cleanup remain stable. Treat the dialog retention as a beta.4 blocker. Multi-display, alternate-DPI, sleep/resume, true long-source subtitle drift, and multi-audio-track tests must also be completed before promotion.

The current visual source of truth uses clear edge-refraction glass: a transparent center, restrained SVG displacement at the perimeter, a one-pixel specular edge, and sharp opaque content. Do not bring back black glass masks, colored bloom, mouse-follow stretching, or decorative spring motion. Home remains content-led and immersive, and playback keeps one separate round fullscreen satellite beside the main control island.

Player menus follow the macOS 26 and iOS 26 method: related toolbar actions share one floating glass group, a distinct action may use a separate circular lens, menus open from their trigger, and grouped choices use continuous concentric segmented surfaces. Never nest glass cards inside a glass popover. Refraction maps must keep a neutral center and displace only a narrow rounded edge; playback uses the low-cost clear path.

Installed mpv playback keeps system PiP real by temporarily switching the current source and position to the HTML video element, entering the native Picture-in-Picture API, and returning to mpv after PiP exits. Fit modes must reach both engines: mpv maps Fill to `panscan=1`, Fit to `panscan=0`, and Original to `video-unscaled=yes`. The embedded VideoHost meets the bottom control island with no exposed gap; native hidden-control rules must preserve the island's centering transform so the fullscreen satellite never leaves the viewport.

Automatic playback now prioritizes HTML5 for MP4, M4V, MOV, and WebM so playback chrome can truly float over the video surface. Compatibility Priority keeps the native mpv VideoHost for MKV, AVI, ASS-heavy, and manually selected compatibility playback; its controls remain docked because WebView content cannot cover the native child HWND.

Home keeps a single file-opening action in the hero and does not repeat it at the bottom of the sidebar. The header plus hero should occupy roughly 61.8% of the first viewport, the continue action stays adjacent to the hero copy, and missing posters use the real Lumi icon as a restrained branded fallback instead of a dead black tile.

Scrollable Lumi surfaces hide horizontal scrollbars and use a narrow low-contrast translucent vertical thumb on a transparent track. Scrollbars should recede into the glass and become more visible only on hover.

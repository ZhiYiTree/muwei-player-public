# Architecture and libmpv next step

The first round keeps the React UI independent from the playback engine. The next implementation should add a Rust `playback` module that owns one libmpv handle, embeds the mpv render target in the Tauri window, and emits normalized playback events to React.

1. Add a small Rust FFI wrapper around libmpv and a Windows D3D11 render context.
2. Expose commands for open, play/pause, seek, volume, tracks, and subtitle delay.
3. Map mpv property-change events to one typed frontend event stream.
4. Add ffprobe-based media inspection and SQLite persistence for recent items and playback position.
5. Keep advanced mpv options internal; map them to Auto, Compatible, and Power Saving profiles.

## Picture-in-picture

The UI already opens a dedicated `pip` webview window. Tauri creates it without decorations, removes it from the taskbar, and enforces `alwaysOnTop` both in the creation options and after the `tauri://created` event. The browser build opens the same route in a popup for frontend testing.

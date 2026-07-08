#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod file_picker;
mod mpv;
mod video_host;

use tauri::{Manager, Size};

const STARTUP_VIDEO_EXTENSIONS: &[&str] = &[
    "mp4", "m4v", "mov", "webm", "mkv", "avi", "hevc", "h265", "ts", "m2ts", "mts", "m2v", "vob",
    "mpls", "wmv", "flv",
];

#[tauri::command]
fn startup_media_paths() -> Vec<String> {
    std::env::args()
        .skip(1)
        .filter_map(|arg| {
            let path = std::path::PathBuf::from(arg);
            if !path.is_file() {
                return None;
            }
            let ext = path.extension()?.to_string_lossy().to_ascii_lowercase();
            if STARTUP_VIDEO_EXTENSIONS.contains(&ext.as_str()) {
                Some(path.to_string_lossy().to_string())
            } else {
                None
            }
        })
        .collect()
}

fn main() {
    #[cfg(debug_assertions)]
    std::env::set_var(
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "--remote-debugging-port=9223",
    );
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_shell::init())
        .manage(mpv::MpvState::default())
        .manage(video_host::VideoHostState::default())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_fullscreen(false);
                let _ = window.unmaximize();
                let _ = window.set_size(Size::Logical(tauri::LogicalSize {
                    width: 1440.0,
                    height: 960.0,
                }));
                let _ = window.center();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            file_picker::pick_video_file,
            file_picker::pick_subtitle_file,
            startup_media_paths,
            mpv::mpv_available,
            mpv::start_mpv,
            mpv::mpv_command,
            mpv::mpv_capture_poster,
            mpv::set_mpv_presentation_mode,
            mpv::stop_mpv,
            video_host::video_host_create,
            video_host::video_host_set_bounds,
            video_host::video_host_set_visible,
            video_host::video_host_destroy,
            video_host::video_host_info,
        ])
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed => {
                    mpv::stop_for_app(window.app_handle());
                    video_host::destroy_for_app(window.app_handle());
                }
                tauri::WindowEvent::Resized(_) => {
                    if let Ok(minimized) = window.is_minimized() {
                        mpv::set_window_visibility(window.app_handle(), !minimized);
                    }
                }
                _ => {}
            }
        })
        .run(tauri::generate_context!())
        .expect("failed to run Lumi Player");
}

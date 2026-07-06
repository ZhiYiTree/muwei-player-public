#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod mpv;
mod file_picker;
mod video_host;

use tauri::Manager;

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
        .invoke_handler(tauri::generate_handler![
            file_picker::pick_video_file,
            file_picker::pick_subtitle_file,
            mpv::mpv_available,
            mpv::start_mpv,
            mpv::mpv_command,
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

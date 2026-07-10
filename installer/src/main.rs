use rust_embed::Embed;
use serde::Deserialize;
use std::sync::{Arc, Mutex};
use tao::{
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::WindowBuilder,
};
use wry::WebViewBuilder;

#[cfg(target_os = "windows")]
use windows_sys::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
};
#[cfg(target_os = "windows")]
use windows_sys::Win32::Foundation::HWND;
#[cfg(target_os = "windows")]
use windows_sys::Win32::Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn};
#[cfg(target_os = "windows")]
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetWindowLongW, SetWindowLongW, SetLayeredWindowAttributes,
    GWL_EXSTYLE, WS_EX_LAYERED, LWA_COLORKEY,
};

#[derive(Embed)]
#[folder = "assets/"]
struct Assets;

#[cfg(feature = "bundled-setup")]
static NSIS_SETUP: &[u8] = include_bytes!(env!("LUMI_NSIS_PATH"));

#[derive(Deserialize)]
struct IpcMessage {
    cmd: String,
    #[serde(default)]
    dir: Option<String>,
}

#[derive(Clone, Debug)]
enum InstallerEvent {
    Close,
    Minimize,
    InstallDone { success: bool },
    PathSelected(String),
}

fn main() {
    let default_dir = std::env::var("LOCALAPPDATA")
        .unwrap_or_else(|_| "C:\\".into());
    let default_install_dir = format!("{default_dir}\\幕微");

    let event_loop = EventLoopBuilder::<InstallerEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let window = WindowBuilder::new()
        .with_title("幕微 安装程序")
        .with_inner_size(tao::dpi::LogicalSize::new(600.0, 580.0))
        .with_resizable(false)
        .with_decorations(false)
        .with_background_color((254, 253, 252, 255))
        .build(&event_loop)
        .unwrap();

    #[cfg(target_os = "windows")]
    unsafe {
        use tao::platform::windows::WindowExtWindows;
        let hwnd = window.hwnd() as HWND;

        let pref: i32 = DWMWCP_ROUND as i32;
        let attr: u32 = DWMWA_WINDOW_CORNER_PREFERENCE as u32;
        let _ = DwmSetWindowAttribute(
            hwnd, attr,
            &pref as *const i32 as *const std::ffi::c_void,
            std::mem::size_of::<i32>() as u32,
        );

        let size = window.inner_size();
        let scale = window.scale_factor();
        let w = (size.width as f64 * scale) as i32;
        let h = (size.height as f64 * scale) as i32;
        let corner = (32.0 * scale) as i32;
        let rgn = CreateRoundRectRgn(0, 0, w, h, corner, corner);
        let _ = SetWindowRgn(hwnd, rgn, 1);

        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
        let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED as i32);
        let _ = SetLayeredWindowAttributes(hwnd, 0x00FCFDFE, 0, LWA_COLORKEY);
    }

    let default_dir_for_ipc = default_install_dir.clone();
    let proxy_for_ipc = proxy.clone();
    let proxy_for_install = proxy.clone();
    let proxy_for_browse = proxy.clone();

    let webview = Arc::new(Mutex::new(None::<wry::WebView>));
    let webview_for_builder = webview.clone();

    let webview_built = WebViewBuilder::new()
        .with_custom_protocol(
            "lumi-install".into(),
            move |_webview_id, _request: http::Request<Vec<u8>>| -> http::Response<std::borrow::Cow<'static, [u8]>> {
                let p = _request.uri().path().trim_start_matches('/');
                let p = if p.is_empty() { "index.html" } else { p };
                match Assets::get(p) {
                    Some(a) => http::Response::builder()
                        .header("Content-Type", mime_of(p))
                        .header("Access-Control-Allow-Origin", "*")
                        .body(std::borrow::Cow::Owned(a.data.to_vec()))
                        .unwrap(),
                    None => http::Response::builder()
                        .status(404)
                        .body(std::borrow::Cow::Borrowed(b"Not Found" as &[u8]))
                        .unwrap(),
                }
            },
        )
        .with_url("lumi-install://app/index.html")
        .with_initialization_script(&format!(
            r#"window.__lumiConfig={{installDir:"{}",version:"0.1.0-beta.6",hasBundle:true}};"#,
            default_dir_for_ipc.replace('\\', "\\\\"),
        ))
        .with_ipc_handler(move |msg| {
            let body = msg.body();
            let Ok(ipc): Result<IpcMessage, _> = serde_json::from_str(body) else {
                return;
            };
            match ipc.cmd.as_str() {
                "launch" => {
                    let exe = format!("{}\\lumi-player.exe", default_dir_for_ipc);
                    let _ = std::process::Command::new(&exe).spawn();
                    let _ = proxy_for_ipc.send_event(InstallerEvent::Close);
                }
                "close" => {
                    let _ = proxy_for_ipc.send_event(InstallerEvent::Close);
                }
                "minimize" => {
                    let _ = proxy_for_ipc.send_event(InstallerEvent::Minimize);
                }
                "install" => {
                    let install_dir = ipc.dir.unwrap_or_else(|| default_dir_for_ipc.clone());
                    let proxy = proxy_for_install.clone();
                    std::thread::spawn(move || {
                        let result = run_nsis_silent(&install_dir);
                        let _ = proxy.send_event(InstallerEvent::InstallDone { success: result.is_ok() });
                    });
                }
                "browse" => {
                    let proxy = proxy_for_browse.clone();
                    std::thread::spawn(move || {
                        if let Some(dir) = native_folder_picker() {
                            let _ = proxy.send_event(InstallerEvent::PathSelected(dir));
                        }
                    });
                }
                _ => {}
            }
        })
        .build(&window)
        .unwrap();

    *webview_for_builder.lock().unwrap() = Some(webview_built);

    event_loop.run(move |event, _, cf| {
        *cf = ControlFlow::Wait;
        let wv = webview.lock().unwrap();
        match event {
            Event::UserEvent(InstallerEvent::Close) => *cf = ControlFlow::Exit,
            Event::UserEvent(InstallerEvent::Minimize) => window.set_minimized(true),
            Event::UserEvent(InstallerEvent::InstallDone { success }) => {
                if success {
                    let _ = wv.as_ref().unwrap().evaluate_script("onInstallDone()");
                } else {
                    let _ = wv.as_ref().unwrap().evaluate_script("onInstallFailed('安装未成功完成')");
                }
            }
            Event::UserEvent(InstallerEvent::PathSelected(dir)) => {
                let dir_escaped = dir.replace('\\', "\\\\");
                let js = format!(
                    r#"document.getElementById('installPath').textContent='{}';document.getElementById('installPath').dataset.path='{}';"#,
                    dir, dir_escaped
                );
                let _ = wv.as_ref().unwrap().evaluate_script(&js);
            }
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => *cf = ControlFlow::Exit,
            _ => {}
        }
    });
}

#[cfg(feature = "bundled-setup")]
fn run_nsis_silent(install_dir: &str) -> Result<(), String> {
    let tmp = std::env::temp_dir().join(format!("lumi_setup_{}.exe", std::process::id()));
    std::fs::write(&tmp, NSIS_SETUP).map_err(|e| format!("无法准备安装: {e}"))?;

    let status = std::process::Command::new(&tmp)
        .args(["/S", &format!("/D={install_dir}")])
        .spawn()
        .map_err(|e| format!("无法启动安装: {e}"))?
        .wait()
        .map_err(|e| format!("安装异常: {e}"))?;

    let _ = std::fs::remove_file(&tmp);

    if status.success() {
        Ok(())
    } else {
        Err(format!("安装未完成 (code: {:?})", status.code()))
    }
}

#[cfg(not(feature = "bundled-setup"))]
fn run_nsis_silent(_install_dir: &str) -> Result<(), String> {
    Err("安装包未嵌入（开发模式）".into())
}

fn native_folder_picker() -> Option<String> {
    rfd::FileDialog::new()
        .set_title("选择安装位置")
        .pick_folder()
        .map(|p| p.to_string_lossy().to_string())
}

fn mime_of(p: &str) -> &'static str {
    if p.ends_with(".html") { "text/html; charset=utf-8" }
    else if p.ends_with(".css") { "text/css; charset=utf-8" }
    else if p.ends_with(".js") { "application/javascript; charset=utf-8" }
    else if p.ends_with(".svg") { "image/svg+xml" }
    else if p.ends_with(".png") { "image/png" }
    else { "application/octet-stream" }
}

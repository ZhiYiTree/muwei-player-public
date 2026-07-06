use serde::{Deserialize, Serialize};
use std::{
    ptr::{null, null_mut},
    sync::{mpsc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Manager, WebviewWindow};
use windows_sys::{
    core::PCWSTR,
    Win32::{
        Foundation::HWND,
        UI::WindowsAndMessaging::{
            CreateWindowExW, DestroyWindow, IsWindow, SetWindowPos, ShowWindow, HMENU, HWND_TOP,
            SWP_NOACTIVATE, SWP_NOOWNERZORDER, SW_HIDE, SW_SHOWNA, WS_CHILD,
            WS_CLIPCHILDREN, WS_CLIPSIBLINGS,
        },
    },
};

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoHostBounds {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoHostInfo {
    pub hwnd: u64,
    pub parent_hwnd: u64,
    pub bounds: VideoHostBounds,
    pub visible: bool,
}

#[derive(Clone, Copy)]
struct VideoHost {
    hwnd: isize,
    parent_hwnd: isize,
    bounds: VideoHostBounds,
    visible: bool,
}

#[derive(Default)]
pub struct VideoHostState(Mutex<Option<VideoHost>>);

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(Some(0)).collect()
}

fn on_main_thread<T: Send + 'static>(
    window: &WebviewWindow,
    operation: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let (sender, receiver) = mpsc::sync_channel(1);
    window
        .run_on_main_thread(move || {
            let _ = sender.send(operation());
        })
        .map_err(|_| "无法访问主窗口线程")?;
    receiver
        .recv_timeout(Duration::from_secs(3))
        .map_err(|_| "VideoHost 操作超时")?
}

#[tauri::command]
pub fn video_host_create(
    window: WebviewWindow,
    state: tauri::State<'_, VideoHostState>,
    bounds: VideoHostBounds,
) -> Result<VideoHostInfo, String> {
    validate_bounds(bounds)?;
    if let Some(existing) = state.0.lock().map_err(|_| "VideoHost 状态不可用")?.as_ref() {
        if unsafe { IsWindow(existing.hwnd as HWND) } != 0 {
            return Ok(to_info(*existing));
        }
    }
    let parent = window.hwnd().map_err(|_| "无法获取 Lumi 主窗口句柄")?.0 as isize;
    let created = on_main_thread(&window, move || {
        let class_name = wide("STATIC");
        let title = wide("");
        let hwnd = unsafe {
            CreateWindowExW(
                0,
                class_name.as_ptr() as PCWSTR,
                title.as_ptr() as PCWSTR,
                WS_CHILD | WS_CLIPSIBLINGS | WS_CLIPCHILDREN,
                bounds.x,
                bounds.y,
                bounds.width,
                bounds.height,
                parent as HWND,
                null_mut::<core::ffi::c_void>() as HMENU,
                null_mut(),
                null(),
            )
        };
        if hwnd.is_null() {
            return Err("无法创建 VideoHost 子窗口".into());
        }
        let ok = unsafe {
            SetWindowPos(
                hwnd,
                HWND_TOP,
                bounds.x,
                bounds.y,
                bounds.width,
                bounds.height,
                SWP_NOACTIVATE | SWP_NOOWNERZORDER,
            )
        };
        if ok == 0 {
            unsafe { DestroyWindow(hwnd) };
            return Err("无法定位 VideoHost 子窗口".into());
        }
        Ok(VideoHost {
            hwnd: hwnd as isize,
            parent_hwnd: parent,
            bounds,
            visible: false,
        })
    })?;
    *state.0.lock().map_err(|_| "VideoHost 状态不可用")? = Some(created);
    Ok(to_info(created))
}

#[tauri::command]
pub fn video_host_set_bounds(
    window: WebviewWindow,
    state: tauri::State<'_, VideoHostState>,
    bounds: VideoHostBounds,
) -> Result<VideoHostInfo, String> {
    validate_bounds(bounds)?;
    let host = state
        .0
        .lock()
        .map_err(|_| "VideoHost 状态不可用")?
        .as_ref()
        .copied()
        .ok_or("VideoHost 尚未创建")?;
    on_main_thread(&window, move || {
        let ok = unsafe {
            SetWindowPos(
                host.hwnd as HWND,
                HWND_TOP,
                bounds.x,
                bounds.y,
                bounds.width,
                bounds.height,
                SWP_NOACTIVATE | SWP_NOOWNERZORDER,
            )
        };
        (ok != 0)
            .then_some(())
            .ok_or("无法同步 VideoHost 尺寸".into())
    })?;
    let updated = VideoHost {
        bounds,
        visible: host.visible,
        ..host
    };
    *state.0.lock().map_err(|_| "VideoHost 状态不可用")? = Some(updated);
    Ok(to_info(updated))
}

#[tauri::command]
pub fn video_host_set_visible(
    window: WebviewWindow,
    state: tauri::State<'_, VideoHostState>,
    visible: bool,
) -> Result<VideoHostInfo, String> {
    let host = state
        .0
        .lock()
        .map_err(|_| "VideoHost 状态不可用")?
        .as_ref()
        .copied()
        .ok_or("VideoHost 尚未创建")?;
    on_main_thread(&window, move || {
        unsafe { ShowWindow(host.hwnd as HWND, if visible { SW_SHOWNA } else { SW_HIDE }) };
        Ok(())
    })?;
    let updated = VideoHost { visible, ..host };
    *state.0.lock().map_err(|_| "VideoHost 状态不可用")? = Some(updated);
    Ok(to_info(updated))
}

#[tauri::command]
pub fn video_host_destroy(
    window: WebviewWindow,
    state: tauri::State<'_, VideoHostState>,
) -> Result<(), String> {
    let host = state.0.lock().map_err(|_| "VideoHost 状态不可用")?.take();
    if let Some(host) = host {
        on_main_thread(&window, move || {
            if unsafe { IsWindow(host.hwnd as HWND) } != 0 {
                unsafe { DestroyWindow(host.hwnd as HWND) };
            }
            Ok(())
        })?;
    }
    Ok(())
}

#[tauri::command]
pub fn video_host_info(state: tauri::State<'_, VideoHostState>) -> Option<VideoHostInfo> {
    state.0.lock().ok()?.as_ref().copied().map(to_info)
}

pub fn validated_hwnd(app: &AppHandle, candidate: u64) -> Result<isize, String> {
    let state = app.state::<VideoHostState>();
    let host = state
        .0
        .lock()
        .map_err(|_| "VideoHost 状态不可用")?
        .as_ref()
        .copied()
        .ok_or("VideoHost 尚未创建")?;
    if host.hwnd as u64 != candidate || unsafe { IsWindow(host.hwnd as HWND) } == 0 {
        return Err("无效的 VideoHost 句柄".into());
    }
    u32::try_from(candidate).map_err(|_| "VideoHost 句柄超出 mpv 支持范围")?;
    Ok(host.hwnd)
}

pub fn destroy_for_app(app: &AppHandle) {
    let state = app.state::<VideoHostState>();
    if let Ok(mut guard) = state.0.lock() {
        guard.take();
    };
}

fn validate_bounds(bounds: VideoHostBounds) -> Result<(), String> {
    if bounds.x < 0
        || bounds.y < 0
        || !(64..=16_384).contains(&bounds.width)
        || !(64..=16_384).contains(&bounds.height)
    {
        return Err("无效的 VideoHost 尺寸".into());
    }
    Ok(())
}

fn to_info(host: VideoHost) -> VideoHostInfo {
    VideoHostInfo {
        hwnd: host.hwnd as u64,
        parent_hwnd: host.parent_hwnd as u64,
        bounds: host.bounds,
        visible: host.visible,
    }
}

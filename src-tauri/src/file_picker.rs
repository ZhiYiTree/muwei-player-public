use std::{
    mem::{size_of, zeroed},
    path::PathBuf,
    ptr::{null, null_mut},
};
use tauri::{Manager, WebviewWindow};
use tauri_plugin_fs::FsExt;
use tokio::sync::oneshot;
use windows_sys::Win32::UI::Controls::Dialogs::{
    CommDlgExtendedError, GetOpenFileNameW, OFN_ENABLESIZING, OFN_EXPLORER, OFN_FILEMUSTEXIST,
    OFN_HIDEREADONLY, OFN_NOCHANGEDIR, OFN_PATHMUSTEXIST, OPENFILENAMEW,
};

const VIDEO_FILTER: &str = "视频文件\0*.mp4;*.webm;*.mov;*.m4v;*.mkv;*.avi;*.wmv;*.flv;*.ts;*.m2ts;*.mts;*.m2v;*.vob;*.mpls;*.hevc;*.h265\0所有文件\0*.*\0";
const SUBTITLE_FILTER: &str = "字幕文件\0*.srt;*.ass;*.ssa;*.vtt\0所有文件\0*.*\0";

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(Some(0)).collect()
}

fn pick_on_main_thread(owner: isize, title: &str, filter: &str) -> Result<Option<PathBuf>, String> {
    let title = wide(title);
    let filter = wide(filter);
    let mut path = vec![0u16; 32_768];
    let mut dialog: OPENFILENAMEW = unsafe { zeroed() };
    dialog.lStructSize = size_of::<OPENFILENAMEW>() as u32;
    dialog.hwndOwner = owner as _;
    dialog.lpstrFilter = filter.as_ptr();
    dialog.nFilterIndex = 1;
    dialog.lpstrFile = path.as_mut_ptr();
    dialog.nMaxFile = path.len() as u32;
    dialog.lpstrTitle = title.as_ptr();
    dialog.Flags = OFN_EXPLORER
        | OFN_ENABLESIZING
        | OFN_FILEMUSTEXIST
        | OFN_PATHMUSTEXIST
        | OFN_HIDEREADONLY
        | OFN_NOCHANGEDIR;
    dialog.lpstrCustomFilter = null_mut();
    dialog.lpstrInitialDir = null();

    if unsafe { GetOpenFileNameW(&mut dialog) } == 0 {
        let error = unsafe { CommDlgExtendedError() };
        return if error == 0 {
            Ok(None)
        } else {
            Err(format!("无法打开文件选择器（错误 {error}）"))
        };
    }
    let end = path
        .iter()
        .position(|value| *value == 0)
        .unwrap_or(path.len());
    Ok(Some(PathBuf::from(String::from_utf16_lossy(&path[..end]))))
}

async fn pick(
    window: WebviewWindow,
    title: &'static str,
    filter: &'static str,
) -> Result<Option<String>, String> {
    let owner = window.hwnd().map_err(|_| "无法获取 Lumi 主窗口句柄")?.0 as isize;
    let (sender, receiver) = oneshot::channel();
    window
        .run_on_main_thread(move || {
            let _ = sender.send(pick_on_main_thread(owner, title, filter));
        })
        .map_err(|_| "无法访问主窗口线程")?;

    let path = receiver.await.map_err(|_| "文件选择器意外关闭")??;
    if let Some(path) = &path {
        if let Some(scope) = window.try_fs_scope() {
            scope.allow_file(path).map_err(|_| "无法授权读取所选文件")?;
        }
        window
            .state::<tauri::scope::Scopes>()
            .allow_file(path)
            .map_err(|_| "无法授权读取所选文件")?;
    }
    Ok(path.map(|value| value.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn pick_video_file(window: WebviewWindow) -> Result<Option<String>, String> {
    pick(window, "打开视频", VIDEO_FILTER).await
}

#[tauri::command]
pub async fn pick_subtitle_file(window: WebviewWindow) -> Result<Option<String>, String> {
    pick(window, "添加字幕", SUBTITLE_FILTER).await
}

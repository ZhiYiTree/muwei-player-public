use serde::Serialize;
use serde_json::{json, Value};
use std::{
    path::Path,
    sync::{
        atomic::{AtomicBool, AtomicIsize, Ordering},
        Arc, Mutex,
    },
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};
use tokio::{
    io::{split, AsyncBufReadExt, AsyncWriteExt, BufReader, ReadHalf, WriteHalf},
    net::windows::named_pipe::{ClientOptions, NamedPipeClient},
    sync::Mutex as AsyncMutex,
    time::{sleep, Duration},
};
use windows_sys::core::BOOL;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM},
    UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsWindow, IsWindowVisible, SetWindowPos, ShowWindow,
        HWND_TOP, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNA,
    },
};

type PipeWriter = Arc<AsyncMutex<WriteHalf<NamedPipeClient>>>;

#[derive(Clone, Copy)]
enum ProcessState {
    Idle,
    Starting,
    Connecting,
    Ready,
    Loading,
    Playing,
    Paused,
    Stopping,
    Exited,
    Error,
}

impl ProcessState {
    fn as_str(self) -> &'static str {
        match self {
            Self::Idle => "idle",
            Self::Starting => "starting",
            Self::Connecting => "connecting",
            Self::Ready => "ready",
            Self::Loading => "loading",
            Self::Playing => "playing",
            Self::Paused => "paused",
            Self::Stopping => "stopping",
            Self::Exited => "exited",
            Self::Error => "error",
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProcessStateEvent<'a> {
    state: &'a str,
    message: Option<&'a str>,
}

fn emit_state(app: &AppHandle, state: ProcessState, message: Option<&str>) {
    let _ = app.emit(
        "mpv-process-state",
        ProcessStateEvent {
            state: state.as_str(),
            message,
        },
    );
}

pub struct MpvSession {
    child: Option<CommandChild>,
    writer: PipeWriter,
    pid: u32,
    window: Arc<AtomicIsize>,
    expected_stop: Arc<AtomicBool>,
    exited: Arc<AtomicBool>,
    embedded: bool,
}

impl Drop for MpvSession {
    fn drop(&mut self) {
        self.expected_stop.store(true, Ordering::Release);
        if let Some(child) = self.child.take() {
            let _ = child.kill();
        }
    }
}

#[derive(Default)]
pub struct MpvState(Mutex<Option<MpvSession>>);

fn ipc_pipe_name() -> String {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis();
    format!(r"\\.\pipe\lumi-player-mpv-{}-{stamp}", std::process::id())
}

fn quality_args(profile: &str) -> Result<Vec<&'static str>, String> {
    let color_managed = vec![
        "--target-colorspace-hint=yes",
        "--target-colorspace-hint-mode=target",
        "--target-peak=auto",
        "--tone-mapping=bt.2446a",
        "--hdr-compute-peak=yes",
        "--gamut-mapping-mode=perceptual",
        "--video-output-levels=auto",
        "--dither-depth=auto",
    ];
    let mut args = color_managed;
    match profile {
        "balanced" => {
            args.extend([
                "--hwdec=auto-safe",
                "--vo=gpu-next",
                "--scale=ewa_lanczossharp",
                "--cscale=ewa_lanczossoft",
                "--dscale=mitchell",
                "--deband=yes",
                "--deband-iterations=2",
                "--deband-threshold=36",
                "--deband-range=20",
            ]);
            Ok(args)
        }
        "quality" => {
            args.extend([
                "--hwdec=auto-safe",
                "--vo=gpu-next",
                "--scale=ewa_lanczos4sharpest",
                "--cscale=ewa_lanczossoft",
                "--dscale=mitchell",
                "--deband=yes",
                "--deband-iterations=2",
                "--deband-threshold=32",
                "--deband-range=24",
            ]);
            Ok(args)
        }
        "power-saving" => {
            args.extend([
                "--profile=fast",
                "--hwdec=auto-safe",
                "--vo=gpu-next",
                "--scale=bilinear",
                "--cscale=bilinear",
                "--dscale=bilinear",
                "--deband=no",
            ]);
            Ok(args)
        }
        // Diagnostic-only profiles. They are not exposed in the product UI.
        "compatibility" => Ok(vec![
            "--target-colorspace-hint=yes",
            "--target-peak=auto",
            "--tone-mapping=bt.2446a",
            "--hdr-compute-peak=yes",
            "--gamut-mapping-mode=perceptual",
            "--video-output-levels=auto",
            "--dither-depth=auto",
            "--hwdec=auto-safe",
            "--vo=gpu",
            "--scale=ewa_lanczossharp",
            "--cscale=ewa_lanczossoft",
            "--dscale=mitchell",
            "--deband=yes",
        ]),
        "software" => Ok(vec![
            "--target-colorspace-hint=yes",
            "--target-peak=auto",
            "--tone-mapping=bt.2446a",
            "--hdr-compute-peak=yes",
            "--gamut-mapping-mode=perceptual",
            "--video-output-levels=auto",
            "--dither-depth=auto",
            "--hwdec=no",
            "--vo=gpu-next",
        ]),
        _ => Err("未知画质模式".into()),
    }
}

fn has_extension(path: &Path, allowed: &[&str]) -> bool {
    path.extension()
        .and_then(|value| value.to_str())
        .map(|value| {
            allowed
                .iter()
                .any(|allowed| value.eq_ignore_ascii_case(allowed))
        })
        .unwrap_or(false)
}

fn validate_command(command: &[Value]) -> Result<(), String> {
    let name = command.first().and_then(Value::as_str).unwrap_or_default();
    match name {
        "set_property" if command.len() == 3 => {
            let property = command[1].as_str().unwrap_or_default();
            let valid = match property {
                "pause" | "mute" | "sub-visibility" => command[2].is_boolean(),
                "volume" => command[2]
                    .as_f64()
                    .is_some_and(|value| (0.0..=130.0).contains(&value)),
                "speed" => command[2]
                    .as_f64()
                    .is_some_and(|value| (0.5..=5.0).contains(&value)),
                "panscan" => command[2]
                    .as_f64()
                    .is_some_and(|value| (0.0..=1.0).contains(&value)),
                "video-zoom" => command[2]
                    .as_f64()
                    .is_some_and(|value| (-20.0..=20.0).contains(&value)),
                "video-unscaled" => command[2]
                    .as_str()
                    .is_some_and(|value| ["no", "yes", "downscale-big"].contains(&value)),
                "sub-codepage" => command[2]
                    .as_str()
                    .is_some_and(|value| ["auto", "utf-8", "cp936", "big5"].contains(&value)),
                "sid" => {
                    command[2].as_str() == Some("no")
                        || command[2]
                            .as_i64()
                            .is_some_and(|value| (0..=10_000).contains(&value))
                }
                "aid" => command[2]
                    .as_i64()
                    .is_some_and(|value| (0..=10_000).contains(&value)),
                "sub-ass-override" => command[2]
                    .as_str()
                    .is_some_and(|value| ["no", "force"].contains(&value)),
                "sub-font" => command[2].as_str() == Some("Segoe UI"),
                "sub-font-size" => command[2]
                    .as_f64()
                    .is_some_and(|value| (12.0..=96.0).contains(&value)),
                "sub-border-size" | "sub-shadow-offset" => command[2]
                    .as_f64()
                    .is_some_and(|value| (0.0..=8.0).contains(&value)),
                "sub-pos" => command[2]
                    .as_f64()
                    .is_some_and(|value| (0.0..=100.0).contains(&value)),
                "sub-margin-y" => command[2]
                    .as_f64()
                    .is_some_and(|value| (0.0..=300.0).contains(&value)),
                "sub-color" | "sub-border-color" | "sub-shadow-color" | "sub-back-color" => {
                    command[2].as_str().is_some_and(valid_subtitle_color)
                }
                _ => false,
            };
            valid.then_some(()).ok_or_else(|| "不允许的播放属性".into())
        }
        "seek" if command.len() == 3 => {
            let value = command[1].as_f64().filter(|value| value.is_finite());
            let mode = command[2].as_str();
            match (value, mode) {
                (Some(value), Some("relative")) if (-86_400.0..=86_400.0).contains(&value) => {
                    Ok(())
                }
                (Some(value), Some("absolute")) if (0.0..=1_000_000_000.0).contains(&value) => {
                    Ok(())
                }
                _ => Err("无效的跳转参数".into()),
            }
        }
        "sub-add" if command.len() == 3 => {
            let path = command[1].as_str().map(Path::new).ok_or("无效的字幕路径")?;
            if path.is_absolute()
                && path.is_file()
                && has_extension(path, &["srt", "vtt", "ass", "ssa"])
                && command[2].as_str() == Some("select")
            {
                Ok(())
            } else {
                Err("请选择有效的本地字幕文件".into())
            }
        }
        "cycle" if command.len() == 2 && command[1].as_str() == Some("fullscreen") => Ok(()),
        "stop" if command.len() == 1 => Ok(()),
        _ => Err("不允许的播放命令".into()),
    }
}

fn valid_subtitle_color(value: &str) -> bool {
    value.len() == 9
        && value.starts_with('#')
        && value[1..]
            .chars()
            .all(|character| character.is_ascii_hexdigit())
}

fn safe_poster_name(media_id: &str) -> String {
    let mut value: String = media_id
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() {
                character
            } else {
                '_'
            }
        })
        .take(96)
        .collect();
    if value.is_empty() {
        value = "poster".into();
    }
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or(0);
    format!("{value}_{timestamp}.jpg")
}

async fn connect_pipe(pipe: &str) -> Result<NamedPipeClient, String> {
    for _ in 0..100 {
        match ClientOptions::new().open(pipe) {
            Ok(client) => return Ok(client),
            Err(_) => sleep(Duration::from_millis(50)).await,
        }
    }
    Err("无法连接兼容播放".into())
}

async fn send_json(writer: &PipeWriter, payload: Value) -> Result<(), String> {
    let mut bytes = serde_json::to_vec(&payload).map_err(|_| "无法编码播放命令")?;
    bytes.push(b'\n');
    writer
        .lock()
        .await
        .write_all(&bytes)
        .await
        .map_err(|_| "兼容播放连接已断开".into())
}

async fn observe_properties(writer: &PipeWriter) -> Result<(), String> {
    let names = [
        "time-pos",
        "duration",
        "pause",
        "volume",
        "mute",
        "speed",
        "media-title",
        "video-params",
        "audio-params",
        "track-list",
        "eof-reached",
        "path",
        "fullscreen",
        "vo-configured",
        "current-vo",
        "current-gpu-context",
        "mpv-version",
        "hwdec-current",
        "video-codec",
        "container-fps",
        "estimated-vf-fps",
        "display-fps",
        "frame-drop-count",
        "vo-drop-frame-count",
        "decoder-frame-drop-count",
        "mistimed-frame-count",
        "video-bitrate",
        "video-sync",
        "interpolation",
        "panscan",
        "video-zoom",
        "video-unscaled",
    ];
    for (id, name) in names.into_iter().enumerate() {
        send_json(
            writer,
            json!({ "command": ["observe_property", id + 1, name] }),
        )
        .await?;
    }
    Ok(())
}

struct WindowSearch {
    pid: u32,
    hwnd: isize,
}

unsafe extern "system" fn enum_window(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let search = &mut *(lparam as *mut WindowSearch);
    let mut pid = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if pid == search.pid && IsWindowVisible(hwnd) != 0 {
        search.hwnd = hwnd as isize;
        return 0;
    }
    1
}

fn find_window(pid: u32) -> Option<isize> {
    let mut search = WindowSearch { pid, hwnd: 0 };
    unsafe {
        let _ = EnumWindows(
            Some(enum_window),
            &mut search as *mut WindowSearch as LPARAM,
        );
    }
    (search.hwnd != 0).then_some(search.hwnd)
}

fn valid_window(hwnd: isize, pid: u32) -> bool {
    if hwnd == 0 {
        return false;
    }
    unsafe {
        let handle = hwnd as HWND;
        let mut owner_pid = 0;
        IsWindow(handle) != 0 && {
            GetWindowThreadProcessId(handle, &mut owner_pid);
            owner_pid == pid
        }
    }
}

fn position_window(app: &AppHandle, hwnd: isize) -> Result<(), String> {
    let main = app.get_webview_window("main").ok_or("找不到主窗口")?;
    let position = main.outer_position().map_err(|_| "无法读取主窗口位置")?;
    let size = main.outer_size().map_err(|_| "无法读取主窗口尺寸")?;
    let mut width = ((size.width as f64) * 0.8) as i32;
    width = width.clamp(640, 1280);
    let mut height = width * 9 / 16;
    if height > 720 {
        height = 720;
        width = 1280;
    }
    let x = position.x + (size.width as i32 - width) / 2;
    let y = position.y + (size.height as i32 - height) / 2;
    let ok = unsafe {
        SetWindowPos(
            hwnd as HWND,
            HWND_TOP,
            x,
            y,
            width,
            height,
            SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW,
        )
    };
    (ok != 0)
        .then_some(())
        .ok_or_else(|| "无法定位兼容播放窗口".into())
}

async fn locate_and_position_window(app: AppHandle, pid: u32, cache: Arc<AtomicIsize>) {
    for _ in 0..60 {
        if let Some(hwnd) = find_window(pid) {
            cache.store(hwnd, Ordering::Release);
            // mpv may apply the video's native geometry just after file-loaded.
            sleep(Duration::from_millis(250)).await;
            if let Err(message) = position_window(&app, hwnd) {
                let _ = app.emit("mpv-window-error", message);
            }
            return;
        }
        sleep(Duration::from_millis(50)).await;
    }
    let _ = app.emit("mpv-window-error", "未找到兼容播放窗口");
}

fn forward_events(
    app: AppHandle,
    reader: ReadHalf<NamedPipeClient>,
    pid: u32,
    window: Arc<AtomicIsize>,
    expected_stop: Arc<AtomicBool>,
    embedded: bool,
) {
    tauri::async_runtime::spawn(async move {
        let mut lines = BufReader::new(reader).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            if let Ok(payload) = serde_json::from_str::<Value>(&line) {
                let event = payload.get("event").and_then(Value::as_str);
                if event == Some("start-file") {
                    emit_state(&app, ProcessState::Loading, None);
                } else if event == Some("file-loaded") && !embedded {
                    tauri::async_runtime::spawn(locate_and_position_window(
                        app.clone(),
                        pid,
                        window.clone(),
                    ));
                } else if event == Some("property-change")
                    && payload.get("name").and_then(Value::as_str) == Some("pause")
                {
                    match payload.get("data").and_then(Value::as_bool) {
                        Some(true) => emit_state(&app, ProcessState::Paused, None),
                        Some(false) => emit_state(&app, ProcessState::Playing, None),
                        None => {}
                    }
                }
                let _ = app.emit("mpv-event", payload);
            }
        }
        let _ = app.emit("mpv-event", json!({ "event": "ipc-closed" }));
        if !expected_stop.load(Ordering::Acquire) {
            emit_state(&app, ProcessState::Error, Some("兼容播放连接意外断开"));
        }
    });
}

fn monitor_process(
    app: AppHandle,
    mut events: tauri::async_runtime::Receiver<CommandEvent>,
    expected_stop: Arc<AtomicBool>,
    exited: Arc<AtomicBool>,
) {
    tauri::async_runtime::spawn(async move {
        while let Some(event) = events.recv().await {
            match event {
                CommandEvent::Terminated(payload) => {
                    exited.store(true, Ordering::Release);
                    if expected_stop.load(Ordering::Acquire) {
                        emit_state(&app, ProcessState::Exited, None);
                    } else {
                        let message = if payload.code == Some(0) {
                            "兼容播放窗口已关闭"
                        } else {
                            "兼容播放意外退出"
                        };
                        emit_state(&app, ProcessState::Error, Some(message));
                    }
                    break;
                }
                CommandEvent::Error(_) if !expected_stop.load(Ordering::Acquire) => {
                    emit_state(&app, ProcessState::Error, Some("兼容播放发生进程错误"));
                }
                _ => {}
            }
        }
    });
}

fn take_session(state: &MpvState) -> Option<MpvSession> {
    state.0.lock().ok()?.take()
}

async fn stop_session(app: &AppHandle, mut session: MpvSession) {
    session.expected_stop.store(true, Ordering::Release);
    emit_state(app, ProcessState::Stopping, None);
    let _ = send_json(&session.writer, json!({ "command": ["quit"] })).await;
    for _ in 0..30 {
        if session.exited.load(Ordering::Acquire) {
            emit_state(app, ProcessState::Exited, None);
            return;
        }
        sleep(Duration::from_millis(50)).await;
    }
    if let Some(child) = session.child.take() {
        let _ = child.kill();
    }
    emit_state(
        app,
        ProcessState::Exited,
        Some("播放进程未及时退出，已强制结束"),
    );
}

#[tauri::command]
pub fn mpv_available(app: AppHandle) -> bool {
    app.shell().sidecar("mpv").is_ok()
}

#[tauri::command]
pub async fn start_mpv(
    app: AppHandle,
    state: tauri::State<'_, MpvState>,
    file_path: String,
    quality_profile: String,
    video_host_hwnd: Option<u64>,
) -> Result<(), String> {
    let path = Path::new(&file_path);
    if !path.is_absolute()
        || !path.is_file()
        || !has_extension(
            path,
            &[
                "mp4", "m4v", "mov", "webm", "mkv", "avi", "wmv", "flv", "ts", "m2ts", "mts",
                "m2v", "vob", "mpls", "hevc", "h265",
            ],
        )
    {
        return Err("请选择有效的本地视频文件".into());
    }

    if let Some(session) = take_session(&state) {
        stop_session(&app, session).await;
    }

    emit_state(&app, ProcessState::Starting, None);
    let _ = app.emit("mpv-profile", quality_profile.clone());
    let pipe = ipc_pipe_name();
    let embedded_hwnd = video_host_hwnd
        .map(|candidate| crate::video_host::validated_hwnd(&app, candidate))
        .transpose()?;
    let mut args = vec![
        "--no-config".to_string(),
        "--idle=yes".to_string(),
        "--force-window=yes".to_string(),
        format!("--input-ipc-server={pipe}"),
        "--pause=yes".to_string(),
        "--keep-open=yes".to_string(),
        "--auto-window-resize=no".to_string(),
        "--gpu-context=d3d11".to_string(),
        "--sub-auto=fuzzy".to_string(),
        "--no-osc".to_string(),
        "--no-border".to_string(),
        "--input-default-bindings=no".to_string(),
        "--no-input-builtin-bindings".to_string(),
        "--title=幕微".to_string(),
    ];
    if let Some(hwnd) = embedded_hwnd {
        args.push(format!("--wid={}", hwnd as u32));
        args.push("--show-in-taskbar=no".to_string());
    }
    args.extend(
        quality_args(&quality_profile)?
            .into_iter()
            .map(str::to_string),
    );

    let (process_events, child) = app
        .shell()
        .sidecar("mpv")
        .map_err(|_| "兼容播放组件未正确安装")?
        .args(args)
        .spawn()
        .map_err(|_| "无法启动兼容播放")?;
    let pid = child.pid();
    let expected_stop = Arc::new(AtomicBool::new(false));
    let exited = Arc::new(AtomicBool::new(false));
    let window = Arc::new(AtomicIsize::new(0));
    monitor_process(
        app.clone(),
        process_events,
        expected_stop.clone(),
        exited.clone(),
    );

    emit_state(&app, ProcessState::Connecting, None);
    let client = match connect_pipe(&pipe).await {
        Ok(client) => client,
        Err(error) => {
            expected_stop.store(true, Ordering::Release);
            let _ = child.kill();
            emit_state(&app, ProcessState::Error, Some(&error));
            return Err(error);
        }
    };
    let (reader, writer) = split(client);
    let writer = Arc::new(AsyncMutex::new(writer));
    forward_events(
        app.clone(),
        reader,
        pid,
        window.clone(),
        expected_stop.clone(),
        embedded_hwnd.is_some(),
    );
    *state.0.lock().map_err(|_| "播放状态不可用")? = Some(MpvSession {
        child: Some(child),
        writer: writer.clone(),
        pid,
        window,
        expected_stop,
        exited,
        embedded: embedded_hwnd.is_some(),
    });

    emit_state(&app, ProcessState::Ready, None);
    let startup = async {
        observe_properties(&writer).await?;
        emit_state(&app, ProcessState::Loading, None);
        send_json(
            &writer,
            json!({ "command": ["loadfile", file_path, "replace"] }),
        )
        .await?;
        send_json(
            &writer,
            json!({ "command": ["set_property", "pause", false] }),
        )
        .await
    }
    .await;
    if let Err(error) = startup {
        if let Some(session) = take_session(&state) {
            stop_session(&app, session).await;
        }
        emit_state(&app, ProcessState::Error, Some(&error));
        return Err(error);
    }
    Ok(())
}

#[tauri::command]
pub async fn mpv_command(
    state: tauri::State<'_, MpvState>,
    command: Vec<Value>,
) -> Result<(), String> {
    validate_command(&command)?;
    let writer = state
        .0
        .lock()
        .map_err(|_| "播放状态不可用")?
        .as_ref()
        .map(|session| session.writer.clone())
        .ok_or("兼容播放尚未启动")?;
    send_json(&writer, json!({ "command": command })).await
}

#[tauri::command]
pub async fn mpv_capture_poster(
    app: AppHandle,
    state: tauri::State<'_, MpvState>,
    media_id: String,
) -> Result<Vec<u8>, String> {
    let mut path = app
        .path()
        .app_cache_dir()
        .map_err(|_| "无法访问应用缓存目录")?;
    path.push("posters");
    std::fs::create_dir_all(&path).map_err(|_| "无法创建封面缓存目录")?;
    path.push(safe_poster_name(&media_id));
    let output = path.to_string_lossy().to_string();
    let writer = state
        .0
        .lock()
        .map_err(|_| "播放状态不可用")?
        .as_ref()
        .map(|session| session.writer.clone())
        .ok_or("兼容播放尚未启动")?;

    // 优先使用 window 子目标：从 swapchain 截取，不依赖 GPU 纹理读回，
    // 在混合显卡、硬件解码、D3D11 等场景下远比 video 子目标可靠。
    // video 子目标需要从 GPU 纹理读回原始帧，容易在安装版中静默失败。
    for subtarget in &["window", "video"] {
        send_json(
            &writer,
            json!({ "command": ["screenshot-to-file", &output, subtarget] }),
        )
        .await?;
        for _ in 0..20 {
            if path.is_file() {
                let bytes = std::fs::read(&path).map_err(|_| "无法读取播放封面截图")?;
                let _ = std::fs::remove_file(&path);
                if !bytes.is_empty() {
                    return Ok(bytes);
                }
            }
            sleep(Duration::from_millis(100)).await;
        }
        // window 子目标失败 → 尝试 video 子目标作为降级
        let _ = std::fs::remove_file(&path);
    }
    Err("播放封面截图超时".into())
}

#[tauri::command]
pub async fn set_mpv_presentation_mode(
    state: tauri::State<'_, MpvState>,
    mode: String,
) -> Result<(), String> {
    if mode != "safe" {
        return Err("此呈现模式需要重新打开视频".into());
    }
    let writer = state
        .0
        .lock()
        .map_err(|_| "播放状态不可用")?
        .as_ref()
        .map(|session| session.writer.clone())
        .ok_or("兼容播放尚未启动")?;
    for command in [
        json!(["apply-profile", "fast"]),
        json!(["set_property", "scale", "bilinear"]),
        json!(["set_property", "cscale", "bilinear"]),
        json!(["set_property", "dscale", "bilinear"]),
        json!(["set_property", "deband", false]),
    ] {
        send_json(&writer, json!({ "command": command })).await?;
    }
    Ok(())
}

#[tauri::command]
pub async fn stop_mpv(app: AppHandle, state: tauri::State<'_, MpvState>) -> Result<(), String> {
    if let Some(session) = take_session(&state) {
        stop_session(&app, session).await;
    } else {
        emit_state(&app, ProcessState::Idle, None);
    }
    Ok(())
}

pub fn stop_for_app(app: &AppHandle) {
    let state = app.state::<MpvState>();
    if let Some(session) = take_session(&state) {
        let app = app.clone();
        tauri::async_runtime::spawn(async move { stop_session(&app, session).await });
    }
}

pub fn set_window_visibility(app: &AppHandle, visible: bool) {
    let state = app.state::<MpvState>();
    let Ok(guard) = state.0.lock() else { return };
    let Some(session) = guard.as_ref() else {
        return;
    };
    if session.embedded {
        return;
    }
    let mut hwnd = session.window.load(Ordering::Acquire);
    if !valid_window(hwnd, session.pid) {
        hwnd = find_window(session.pid).unwrap_or_default();
        session.window.store(hwnd, Ordering::Release);
    }
    if hwnd != 0 {
        unsafe {
            ShowWindow(hwnd as HWND, if visible { SW_SHOWNA } else { SW_HIDE });
        }
    }
}

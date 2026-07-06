import {
  createLocalFileIdentity,
  createSourceIdentity,
  getFileExtension,
  isSubtitleFile,
  isVideoFile,
  subtitleFormatOf,
  type FileSystemAdapter,
  type LocalFileIdentity,
  type LocalFileSource,
  type PickedSubtitleFile,
  type PickedVideoFile,
} from "./fileSystemTypes";

/**
 * BrowserFileSystemAdapter —— 用隐藏 <input type=file> 实现。
 *
 * ponytail: 浏览器没有目录扫描能力，findSiblingSubtitles 返回空。
 * Tauri fs 接入后换 TauriFileSystemAdapter，UI 零改动。
 */

function pick(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.position = "fixed";
    input.style.opacity = "0";
    input.style.pointerEvents = "none";
    let done = false;
    const cleanup = () => {
      input.remove();
      window.removeEventListener("focus", onFocus, true);
    };
    const onFocus = () => {
      // 用户取消时 focus 回到 window，且没有 change
      window.setTimeout(() => {
        if (!done) { cleanup(); resolve(null); }
      }, 800);
    };
    input.addEventListener("change", () => {
      done = true;
      const f = input.files?.[0] ?? null;
      cleanup();
      resolve(f);
    });
    document.body.appendChild(input);
    window.addEventListener("focus", onFocus, true);
    input.click();
  });
}

export class BrowserFileSystemAdapter implements FileSystemAdapter {
  async pickVideoFile(): Promise<PickedVideoFile | null> {
    const file = await pick(VIDEO_ACCEPT);
    if (!file) return null;
    return { file, identity: createLocalFileIdentity(file) };
  }

  async pickSubtitleFile(): Promise<PickedSubtitleFile | null> {
    const file = await pick(SUBTITLE_ACCEPT);
    if (!file || !isSubtitleFile(file.name)) return null;
    const format = subtitleFormatOf(file.name);
    if (!format) return null;
    return { file, identity: createLocalFileIdentity(file), format };
  }

  inspectFile(file: LocalFileSource): LocalFileIdentity {
    return createSourceIdentity(file);
  }

  async findSiblingSubtitles(): Promise<PickedSubtitleFile[]> {
    return []; // 浏览器无法扫描目录
  }
}

const VIDEO_ACCEPT = ".mp4,.webm,.mov,.m4v,.mkv,.avi,.wmv,.flv,.ts,video/*";
const SUBTITLE_ACCEPT = ".srt,.ass,.ssa,.vtt";

// 保留旧 API 兼容（playbackTypes 里 re-export 过）
export { isVideoFile, isSubtitleFile, getFileExtension };

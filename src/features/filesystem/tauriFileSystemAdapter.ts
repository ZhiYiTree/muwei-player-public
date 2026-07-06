import { invoke } from "@tauri-apps/api/core";
import { exists, stat } from "@tauri-apps/plugin-fs";
import {
  createSourceIdentity,
  getFileExtension,
  isSubtitleFile,
  isVideoFile,
  subtitleFormatOf,
  type FileSystemAdapter,
  type LocalFileIdentity,
  type LocalFileSource,
  type PickedLocalFile,
  type PickedSubtitleFile,
  type PickedVideoFile,
} from "./fileSystemTypes";

let filePickerInFlight = false;
const filePickerStats = { attempts: 0, successes: 0, cancellations: 0, errors: 0, blocked: 0 };

export function getFilePickerDiagnostics() {
  return { ...filePickerStats, inFlight: filePickerInFlight };
}

async function pickPath(command: "pick_video_file" | "pick_subtitle_file"): Promise<string | null> {
  if (filePickerInFlight) {
    filePickerStats.blocked += 1;
    return null;
  }
  filePickerStats.attempts += 1;
  filePickerInFlight = true;
  try {
    const path = await invoke<string | null>(command);
    if (path) filePickerStats.successes += 1;
    else filePickerStats.cancellations += 1;
    return path;
  } catch (error) {
    filePickerStats.errors += 1;
    throw error;
  } finally {
    filePickerInFlight = false;
  }
}

function nameFromPath(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

async function sourceFromPath(path: string): Promise<LocalFileSource | null> {
  try {
    if (!await exists(path)) return null;
    const info = await stat(path);
    if (!info.isFile) return null;
    return { path, name: nameFromPath(path), size: info.size, lastModified: info.mtime?.getTime() ?? 0 };
  } catch {
    return null;
  }
}

export class TauriFileSystemAdapter implements FileSystemAdapter {
  async pickVideoFile(): Promise<PickedVideoFile | null> {
    const path = await pickPath("pick_video_file");
    return typeof path === "string" ? this.openVideoPath(path) : null;
  }

  async pickSubtitleFile(): Promise<PickedSubtitleFile | null> {
    const path = await pickPath("pick_subtitle_file");
    if (typeof path !== "string") return null;
    const picked = await this.inspectPath(path);
    return picked?.identity.type === "subtitle" ? picked as PickedSubtitleFile : null;
  }

  inspectFile(file: LocalFileSource): LocalFileIdentity {
    return createSourceIdentity(file);
  }

  async inspectPath(path: string): Promise<PickedLocalFile | null> {
    const file = await sourceFromPath(path);
    if (!file) return null;
    const identity = createSourceIdentity(file);
    if (isVideoFile(file.name)) return { file, identity };
    if (isSubtitleFile(file.name)) {
      const format = subtitleFormatOf(file.name);
      return format ? { file, identity, format } : null;
    }
    return null;
  }

  async openVideoPath(path: string): Promise<PickedVideoFile | null> {
    const picked = await this.inspectPath(path);
    return picked?.identity.type === "video" ? picked as PickedVideoFile : null;
  }

  async findSiblingSubtitles(): Promise<PickedSubtitleFile[]> {
    return [];
  }
}

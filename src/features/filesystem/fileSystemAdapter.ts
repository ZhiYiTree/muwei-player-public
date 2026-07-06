import { isTauri } from "@tauri-apps/api/core";
import { BrowserFileSystemAdapter } from "./browserFileSystemAdapter";
import { TauriFileSystemAdapter } from "./tauriFileSystemAdapter";
import type { FileSystemAdapter } from "./fileSystemTypes";

export const fs: FileSystemAdapter = isTauri() ? new TauriFileSystemAdapter() : new BrowserFileSystemAdapter();

export { getFileExtension, isSubtitleFile, isVideoFile } from "./fileSystemTypes";

// 本地文件身份模型 + FileSystemAdapter 抽象。
// UI 只依赖这里的类型和 fs 单例，不直接写 <input file>。
// 未来 Tauri fs 接管时只替换 fs 工厂，UI 不动。

export const VIDEO_EXTENSIONS = [
  ".mp4",
  ".webm",
  ".mov",
  ".m4v",
  ".mkv",
  ".avi",
  ".wmv",
  ".flv",
  ".ts",
  ".m2ts",
  ".mts",
  ".m2v",
  ".vob",
  ".mpls",
  ".hevc",
  ".h265",
];
export const SUBTITLE_EXTENSIONS = [".srt", ".ass", ".ssa", ".vtt"];

export type FileType = "video" | "subtitle" | "unknown";
export type NativeFileSource = { path: string; name: string; size?: number; lastModified?: number };
export type LocalFileSource = File | NativeFileSource;

export interface LocalFileIdentity {
  id: string; // name + size + lastModified
  name: string;
  size: number;
  lastModified: number;
  extension: string; // 含点小写 ".mp4"
  type: FileType;
}

export function getFileExtension(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

export function isVideoFile(name: string): boolean {
  return VIDEO_EXTENSIONS.includes(getFileExtension(name));
}

export function isSubtitleFile(name: string): boolean {
  return SUBTITLE_EXTENSIONS.includes(getFileExtension(name));
}

export function createLocalFileIdentity(file: File): LocalFileIdentity {
  const ext = getFileExtension(file.name);
  const type: FileType = VIDEO_EXTENSIONS.includes(ext) ? "video" : SUBTITLE_EXTENSIONS.includes(ext) ? "subtitle" : "unknown";
  return { id: `${file.name}_${file.size}_${file.lastModified}`, name: file.name, size: file.size, lastModified: file.lastModified, extension: ext, type };
}

export function createSourceIdentity(source: LocalFileSource): LocalFileIdentity {
  if (source instanceof File) return createLocalFileIdentity(source);
  const extension = getFileExtension(source.name);
  const type: FileType = VIDEO_EXTENSIONS.includes(extension) ? "video" : SUBTITLE_EXTENSIONS.includes(extension) ? "subtitle" : "unknown";
  const size = source.size ?? 0;
  const lastModified = source.lastModified ?? 0;
  return { id: `path:${source.path.toLowerCase()}`, name: source.name, size, lastModified, extension, type };
}

/** 去扩展名的文件名（小写）。用于字幕匹配。 */
export function normalizeBaseName(name: string): string {
  const ext = getFileExtension(name);
  return (ext ? name.slice(0, -ext.length) : name).toLowerCase();
}

export type SubtitleFormat = "srt" | "vtt" | "ass" | "ssa";

export function subtitleFormatOf(name: string): SubtitleFormat | null {
  const ext = getFileExtension(name).slice(1);
  return (["srt", "vtt", "ass", "ssa"] as const).includes(ext as any) ? (ext as SubtitleFormat) : null;
}

// ---- Picker 返回值 ----
export interface PickedVideoFile { file: LocalFileSource; identity: LocalFileIdentity; }
export interface PickedSubtitleFile { file: LocalFileSource; identity: LocalFileIdentity; format: SubtitleFormat; }
export type PickedLocalFile = PickedVideoFile | PickedSubtitleFile;

// ---- FileSystemAdapter 接口 ----
export interface FileSystemAdapter {
  pickVideoFile(): Promise<PickedVideoFile | null>;
  pickSubtitleFile(): Promise<PickedSubtitleFile | null>;
  inspectFile(file: LocalFileSource): LocalFileIdentity;
  inspectPath?(path: string): Promise<PickedLocalFile | null>;
  openVideoPath?(path: string): Promise<PickedVideoFile | null>;
  /** 同目录字幕扫描。浏览器无法实现，返回空；Tauri fs 接入后实现。 */
  findSiblingSubtitles?(video: PickedVideoFile): Promise<PickedSubtitleFile[]>;
}

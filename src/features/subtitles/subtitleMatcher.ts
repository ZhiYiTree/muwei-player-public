import { normalizeBaseName } from "../filesystem/fileSystemTypes";
import type { LocalFileIdentity, SubtitleFormat } from "../filesystem/fileSystemTypes";

/**
 * 同名字幕匹配纯函数。浏览器 / Tauri fs 通用。
 *
 * 评分：
 *   完全同名：100
 *   同名 + zh/chs/sc/cn/简：95
 *   去常见 tag 后同名：85
 *   包含关系：60
 *   低于 80 不自动匹配
 */

const TAG_RE = /\b(1080p|2160p|4k|720p|480p|bluray|webrip|web-dl|webdl|hdr|hdr10|x264|x265|h264|h265|hevc|aac|dts|ac3|proper|repack|remux|10bit|bdrip)\b/gi;

const LANG_SUFFIX = ["zh", "chs", "sc", "cn", "简", "zh-cn", "zh-hans", "en", "eng", "cht", "zh-tw"];

const FORMAT_PRIORITY: Record<SubtitleFormat, number> = { vtt: 4, srt: 3, ass: 2, ssa: 1 };

export function scoreSubtitleMatch(videoBaseName: string, subtitleBaseName: string): number {
  const v = videoBaseName.toLowerCase();
  const s = subtitleBaseName.toLowerCase();
  if (s === v) return 100;
  // 语言后缀：video.zh.srt → base = video.zh
  if (s.startsWith(v + ".")) {
    const suffix = s.slice(v.length + 1);
    if (LANG_SUFFIX.includes(suffix)) return 95;
    return 50;
  }
  // 去 tag 后同名
  const vClean = v.replace(TAG_RE, "").replace(/[._\s-]{2,}/g, ".").replace(/^[._]|[[._]$/g, "");
  const sClean = s.replace(TAG_RE, "").replace(/[._\s-]{2,}/g, ".").replace(/^[._]|[[._]$/g, "");
  if (sClean === vClean && sClean) return 85;
  // 包含关系
  if (s.includes(v) || v.includes(s)) return 60;
  return 0;
}

export function findBestSubtitleForVideo(
  video: LocalFileIdentity,
  subtitles: LocalFileIdentity[],
): LocalFileIdentity | null {
  const vBase = normalizeBaseName(video.name);
  let best: { sub: LocalFileIdentity; score: number } | null = null;
  for (const sub of subtitles) {
    const sBase = normalizeBaseName(sub.name);
    const score = scoreSubtitleMatch(vBase, sBase);
    if (score < 80) continue;
    // 格式优先级作为同分决胜
    const fmt = sub.extension.slice(1) as SubtitleFormat;
    const fmtBonus = FORMAT_PRIORITY[fmt] ?? 0;
    const total = score + fmtBonus * 0.01;
    if (!best || total > best.score) best = { sub, score: total };
  }
  return best?.sub ?? null;
}

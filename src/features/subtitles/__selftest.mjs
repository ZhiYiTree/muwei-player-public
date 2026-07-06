// ponytail: 字幕匹配 + SRT 转换自检。内联实现，避免 TS import 链在 node 直跑时找不到模块。
// 运行：node src/features/subtitles/__selftest.mjs
const TAG_RE = /\b(1080p|2160p|4k|720p|480p|bluray|webrip|web-dl|webdl|hdr|hdr10|x264|x265|h264|h265|hevc|aac|dts|ac3|proper|repack|remux|10bit|bdrip)\b/gi;
const LANG_SUFFIX = ["zh", "chs", "sc", "cn", "简", "zh-cn", "zh-hans", "en", "eng", "cht", "zh-tw"];

function scoreSubtitleMatch(videoBaseName, subtitleBaseName) {
  const v = videoBaseName.toLowerCase();
  const s = subtitleBaseName.toLowerCase();
  if (s === v) return 100;
  if (s.startsWith(v + ".")) {
    const suffix = s.slice(v.length + 1);
    if (LANG_SUFFIX.includes(suffix)) return 95;
    return 50;
  }
  const vClean = v.replace(TAG_RE, "").replace(/[._\s-]{2,}/g, ".").replace(/^[._]|[._]$/g, "");
  const sClean = s.replace(TAG_RE, "").replace(/[._\s-]{2,}/g, ".").replace(/^[._]|[._]$/g, "");
  if (sClean === vClean && sClean) return 85;
  if (s.includes(v) || v.includes(s)) return 60;
  return 0;
}

function convertSrtToVtt(srtText) {
  if (!srtText || !srtText.trim()) throw new Error("字幕内容为空");
  const body = srtText.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    .replace(/^\d+\s*$/gm, "").trim();
  return `WEBVTT\n\n${body}\n`;
}

let failed = 0;
function assert(cond, msg) { if (!cond) { console.error("FAIL:", msg); failed++; } }

// SRT → VTT
const srt = "1\n00:00:01,000 --> 00:00:03,000\n你好\n\n2\n00:00:04,000 --> 00:00:06,500\n第二行";
const vtt = convertSrtToVtt(srt);
assert(vtt.startsWith("WEBVTT"), "vtt 头");
assert(vtt.includes("00:00:01.000 --> 00:00:03.000"), "时间戳逗号转点");
assert(!vtt.includes(",000 -->"), "无残留逗号时间戳");
assert(!/^\d+$/.test(vtt.split("\n").find((l) => l.match(/^\d+$/)) || ""), "序号行已去"); // ponytail: 可能空
console.log("SRT→VTT OK");

// 评分
assert(scoreSubtitleMatch("movie", "movie") === 100, "完全同名 100");
assert(scoreSubtitleMatch("movie", "movie.zh") === 95, "zh 后缀 95");
assert(scoreSubtitleMatch("movie", "movie.chs") === 95, "chs 后缀 95");
assert(scoreSubtitleMatch("movie", "movie.trailer") === 50, "非语言后缀 50（不自动匹配）");
assert(scoreSubtitleMatch("movie.2024.1080p.bluray", "movie.2024") === 85, "去 tag 同名 85");
assert(scoreSubtitleMatch("movie", "other") === 0, "不相关 0");
console.log("评分 OK");

if (failed) { console.error(`${failed} 项失败`); process.exit(1); }
console.log("全部通过");

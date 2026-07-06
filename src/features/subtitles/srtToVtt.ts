/**
 * SRT → VTT 轻量转换。
 *
 * 规则：
 *  1. 加 WEBVTT 头
 *  2. 时间戳 , → .
 *  3. 去掉序号行（可选，留着也合法）
 *  4. 忽略复杂样式
 *
 * ponytail: 纯字符串处理，无依赖。出错抛 Error，由调用方兜底。
 */
export function convertSrtToVtt(srtText: string): string {
  if (!srtText || !srtText.trim()) throw new Error("字幕内容为空");
  const body = srtText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    // 时间戳逗号转点
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    // 去掉纯数字序号行（独占一行的数字）
    .replace(/^\d+\s*$/gm, "")
    .trim();
  return `WEBVTT\n\n${body}\n`;
}

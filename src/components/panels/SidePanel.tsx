import { Check, FileText, Minus, Plus, X } from "lucide-react";
import { IconButton } from "../ui/IconButton";
import { SegmentedControl } from "../ui/SegmentedControl";
import { LumiGlassPopover } from "../glass";
import type { FrameReadabilitySample, GlassIntensity } from "../../features/glass/glassTypes";
import type { SubtitleStylePreset } from "../../features/storage/storageTypes";
import type { PlaybackTrack } from "../../features/playback/playbackTypes";

export type PanelKind = "subtitles" | "info";
type Props = {
  kind: PanelKind;
  onClose: () => void;
  size: string;
  position: string;
  autoLoad: boolean;
  delay: number;
  encoding: string;
  subtitleName: string | null;
  enabled: boolean;
  stylePreset: SubtitleStylePreset;
  overrideAssStyle: boolean;
  subtitleTracks: PlaybackTrack[];
  onAddSubtitle: () => void;
  onRemoveSubtitle: () => void;
  onSize: (v: string) => void;
  onPosition: (v: string) => void;
  onAutoLoad: (v: boolean) => void;
  onDelay: (v: number) => void;
  onEncoding: (v: string) => void;
  onEnabled: (v: boolean) => void;
  onStylePreset: (v: SubtitleStylePreset) => void;
  onOverrideAssStyle: (v: boolean) => void;
  onSubtitleTrack: (id: number | string | null) => void;
  glassSample: FrameReadabilitySample;
  glassIntensity: GlassIntensity;
  playing: boolean;
  lowCost: boolean;
  supportsAss: boolean;
};

import { getHarmonyTextColorVars } from "../../features/glass/useAdaptiveGlass";

export function SidePanel(props: Props) {
  const dynamicStyle = getHarmonyTextColorVars(props.glassSample);
  return <LumiGlassPopover style={dynamicStyle} className="side-panel" sample={props.glassSample} lowCost={false} interactive>
    <div className="panel-heading"><h2>{props.kind === "subtitles" ? "字幕设置" : "媒体信息"}</h2><IconButton label="关闭面板" onClick={props.onClose}><X size={22} /></IconButton></div>
    {props.kind === "subtitles" ? <SubtitleSettings {...props} /> : <MediaInfo />}
  </LumiGlassPopover>;
}

function SubtitleSettings(props: Props) {
  return <div className="panel-content" data-liquid-group="true">
    <div className="field-group panel-liquid-cell" data-liquid-cell="true">
      <span className="field-label">当前字幕</span>
      <div className="subtitle-current">
        <FileText size={15} />
        <span>{props.subtitleName ?? "无"}</span>
        {props.subtitleName && <button className="subtitle-remove" onClick={props.onRemoveSubtitle}>移除</button>}
      </div>
      <button className="select-control subtitle-add" onClick={props.onAddSubtitle}>{props.subtitleName ? "更换字幕" : "添加字幕"}</button>
    </div>
    <label className="toggle-row" data-liquid-cell="true"><span>显示字幕</span><input type="checkbox" checked={props.enabled} onChange={(e) => props.onEnabled(e.target.checked)} /><i /></label>
    {props.subtitleTracks.length > 0 && <div className="field-group panel-liquid-cell" data-liquid-cell="true"><span className="field-label">字幕轨道</span><select className="select-control" value={String(props.subtitleTracks.find((track) => track.selected)?.id ?? "off")} onChange={(e) => props.onSubtitleTrack(e.target.value === "off" ? null : e.target.value)} aria-label="字幕轨道"><option value="off">关闭</option>{props.subtitleTracks.map((track) => <option key={track.id} value={String(track.id)}>{track.label}</option>)}</select></div>}
    <label className="toggle-row" data-liquid-cell="true"><span>自动加载字幕</span><input type="checkbox" checked={props.autoLoad} onChange={(e) => props.onAutoLoad(e.target.checked)} /><i /></label>
    <div className="field-group panel-liquid-cell" data-liquid-cell="true"><span className="field-label">字幕延迟</span><div className="stepper" data-liquid-group="true"><button onClick={() => props.onDelay(props.delay - 0.1)} aria-label="字幕提前"><Minus size={17} /></button><span>{props.delay.toFixed(1)} 秒</span><button onClick={() => props.onDelay(props.delay + 0.1)} aria-label="字幕延后"><Plus size={17} /></button></div><small className="field-help">提前输入负值，延后输入正值</small></div>
    <div className="field-group panel-liquid-cell" data-liquid-cell="true"><span className="field-label">字幕样式</span><div className="subtitle-presets" data-liquid-group="true">{([['cinema','影院'],['clear','清晰'],['glass','玻璃'],['accessibility','无障碍']] as const).map(([value,label]) => <button key={value} className={props.stylePreset === value ? "is-selected" : ""} onClick={() => props.onStylePreset(value)}>{label}</button>)}</div></div>
    <SegmentedControl label="字幕大小" options={["小", "标准", "大"]} value={props.size} onChange={props.onSize} />
    <SegmentedControl label="字幕位置" options={["低", "中", "高"]} value={props.position} onChange={props.onPosition} />
    <label className="toggle-row" data-liquid-cell="true"><span>统一 ASS 样式</span><input type="checkbox" checked={props.overrideAssStyle} onChange={(e) => props.onOverrideAssStyle(e.target.checked)} /><i /></label>
    <small className="field-help">ASS/SSA 通常自带样式，默认保留原效果。</small>
    <div className="field-group panel-liquid-cell" data-liquid-cell="true"><span className="field-label">字幕编码</span><select className="select-control" value={props.encoding} onChange={(e) => props.onEncoding(e.target.value)} aria-label="字幕编码"><option value="auto">自动检测（推荐）</option><option value="utf-8">UTF-8</option><option value="gbk">GBK</option><option value="big5">Big5</option></select></div>
    <p className="panel-note"><Check size={15} />{props.supportsAss ? "支持 SRT / VTT / ASS / SSA" : "当前环境支持 SRT / VTT，ASS / SSA 将使用兼容播放"}</p>
  </div>;
}

function MediaInfo() {
  const rows = [["容器", "Matroska"], ["视频编码", "HEVC (H.265)"], ["音频编码", "AAC"], ["分辨率", "3840 × 2160"], ["帧率", "23.976 fps"], ["码率", "18.7 Mbps"], ["动态范围", "HDR10"], ["音轨", "2"], ["字幕轨", "2"]];
  return <div className="info-list" data-liquid-group="true">{rows.map(([label, value]) => <div key={label} data-liquid-cell="true"><span>{label}</span><strong>{value}</strong></div>)}</div>;
}

import { Check, FileText, Minus, Plus, X, ChevronDown, FolderOpen, Film, Clock, Trash2 } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { IconButton } from "../ui/IconButton";
import { SegmentedControl } from "../ui/SegmentedControl";
import { LumiGlassPopover } from "../glass";
import type { FrameReadabilitySample, GlassIntensity } from "../../features/glass/glassTypes";
import type { SubtitleStylePreset } from "../../features/storage/storageTypes";
import type { PlaybackTrack } from "../../features/playback/playbackTypes";
import { createSourceIdentity, type LocalFileSource } from "../../features/filesystem/fileSystemTypes";
import { fs } from "../../features/filesystem/fileSystemAdapter";
import { readDir } from "@tauri-apps/plugin-fs";
import { isTauri } from "@tauri-apps/api/core";
import { isVideoFile } from "../../features/filesystem/fileSystemTypes";
import { useRecentMedia, mediaHistory } from "../../features/storage/mediaHistoryStore";

export type PanelKind = "subtitles" | "info" | "playlist";
type Props = {
  open: boolean;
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
  pendingFile: LocalFileSource | null;
  onOpenFile: (file: LocalFileSource) => void;
};

import { getHarmonyTextColorVars } from "../../features/glass/useAdaptiveGlass";
import { usePopoverAnimation } from "../../features/motion/usePopoverAnimation";

export function SidePanel(props: Props) {
  const triggerSelector =
    props.kind === "subtitles"
      ? '[aria-label="字幕"]'
      : props.kind === "info"
        ? '[aria-label="信息"]'
        : '[aria-label="列表"]';
  const { panelRef } = usePopoverAnimation(props.open, triggerSelector);
  const dynamicStyle = getHarmonyTextColorVars(props.glassSample);

  return <LumiGlassPopover ref={panelRef as any} style={dynamicStyle} className={`side-panel ${props.open ? "is-open" : ""}`} sample={props.glassSample} lowCost={false} playing={props.playing} interactive={false}>
    <div className="panel-heading">
      <h2>
        {props.kind === "subtitles"
          ? "字幕设置"
          : props.kind === "info"
            ? "媒体信息"
            : "文件与历史"}
      </h2>
      <IconButton label="关闭面板" onClick={props.onClose}><X size={22} /></IconButton>
    </div>
    {props.kind === "subtitles" ? (
      <SubtitleSettings {...props} />
    ) : props.kind === "info" ? (
      <MediaInfo />
    ) : (
      <PlaylistView pendingFile={props.pendingFile} onOpenFile={props.onOpenFile} onClose={props.onClose} />
    )}
  </LumiGlassPopover>;
}

function SubtitleSettings(props: Props) {
  const [subTrackOpen, setSubTrackOpen] = useState(false);
  const [encodingOpen, setEncodingOpen] = useState(false);
  const subTrackRef = useRef<HTMLDivElement>(null);
  const encodingRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (subTrackRef.current && !subTrackRef.current.contains(e.target as Node)) setSubTrackOpen(false);
      if (encodingRef.current && !encodingRef.current.contains(e.target as Node)) setEncodingOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const ENCODINGS = [
    { value: "auto", label: "自动检测（推荐）" },
    { value: "utf-8", label: "UTF-8" },
    { value: "gbk", label: "GBK" },
    { value: "big5", label: "Big5" },
  ];

  const selectedTrack = props.subtitleTracks.find((track) => track.selected);
  const selectedEncoding = ENCODINGS.find((enc) => enc.value === props.encoding) ?? ENCODINGS[0];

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

    {props.subtitleTracks.length > 0 && (
      <div ref={subTrackRef} className="field-group panel-liquid-cell" style={{ overflow: "visible" }} data-liquid-cell="true">
        <span className="field-label">字幕轨道</span>
        <div className="select-control-wrapper">
          <button
            type="button"
            className="custom-select-trigger"
            onClick={() => setSubTrackOpen(!subTrackOpen)}
          >
            <span>{selectedTrack ? selectedTrack.label : "关闭"}</span>
            <ChevronDown size={14} style={{ transform: subTrackOpen ? "rotate(180deg)" : "none", transition: "transform 150ms ease" }} />
          </button>

          <div className={`custom-select-dropdown ${subTrackOpen ? "is-open" : ""}`}>
            <button
              type="button"
              className={!selectedTrack ? "is-selected" : ""}
              onClick={() => {
                props.onSubtitleTrack(null);
                setSubTrackOpen(false);
              }}
            >
              关闭
            </button>
            {props.subtitleTracks.map((track) => (
              <button
                type="button"
                key={track.id}
                className={track.selected ? "is-selected" : ""}
                onClick={() => {
                  props.onSubtitleTrack(track.id);
                  setSubTrackOpen(false);
                }}
              >
                {track.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    )}

    <label className="toggle-row" data-liquid-cell="true"><span>自动加载字幕</span><input type="checkbox" checked={props.autoLoad} onChange={(e) => props.onAutoLoad(e.target.checked)} /><i /></label>
    <div className="field-group panel-liquid-cell" data-liquid-cell="true"><span className="field-label">字幕延迟</span><div className="stepper" data-liquid-group="true"><button onClick={() => props.onDelay(props.delay - 0.1)} aria-label="字幕提前"><Minus size={17} /></button><span>{props.delay.toFixed(1)} 秒</span><button onClick={() => props.onDelay(props.delay + 0.1)} aria-label="字幕延后"><Plus size={17} /></button></div><small className="field-help">提前输入负值，延后输入正值</small></div>
    <div className="field-group panel-liquid-cell" data-liquid-cell="true"><span className="field-label">字幕样式</span><div className="subtitle-presets" data-liquid-group="true">{([['cinema','影院'],['clear','清晰'],['glass','玻璃'],['accessibility','无障碍']] as const).map(([value,label]) => <button key={value} className={props.stylePreset === value ? "is-selected" : ""} onClick={() => props.onStylePreset(value)}>{label}</button>)}</div></div>
    <div className="field-group panel-liquid-cell" data-liquid-cell="true">
      <SegmentedControl label="字幕大小" options={["小", "标准", "大"]} value={props.size} onChange={props.onSize} />
    </div>
    <div className="field-group panel-liquid-cell" data-liquid-cell="true">
      <SegmentedControl label="字幕位置" options={["低", "中", "高"]} value={props.position} onChange={props.onPosition} />
    </div>
    <label className="toggle-row" data-liquid-cell="true"><span>统一 ASS 样式</span><input type="checkbox" checked={props.overrideAssStyle} onChange={(e) => props.onOverrideAssStyle(e.target.checked)} /><i /></label>
    <small className="field-help">ASS/SSA 通常自带样式，默认保留原效果。</small>

    <div ref={encodingRef} className="field-group panel-liquid-cell" style={{ overflow: "visible" }} data-liquid-cell="true">
      <span className="field-label">字幕编码</span>
      <div className="select-control-wrapper">
        <button
          type="button"
          className="custom-select-trigger"
          onClick={() => setEncodingOpen(!encodingOpen)}
        >
          <span>{selectedEncoding.label}</span>
          <ChevronDown size={14} style={{ transform: encodingOpen ? "rotate(180deg)" : "none", transition: "transform 150ms ease" }} />
        </button>
        <div className={`custom-select-dropdown ${encodingOpen ? "is-open" : ""}`}>
          {ENCODINGS.map((enc) => (
            <button
              type="button"
              key={enc.value}
              className={props.encoding === enc.value ? "is-selected" : ""}
              onClick={() => {
                props.onEncoding(enc.value);
                setEncodingOpen(false);
              }}
            >
              {enc.label}
            </button>
          ))}
        </div>
      </div>
    </div>

    <p className="panel-note"><Check size={15} />{props.supportsAss ? "支持 SRT / VTT / ASS / SSA" : "当前环境支持 SRT / VTT，ASS / SSA 将使用兼容播放"}</p>
  </div>;
}

function MediaInfo() {
  const rows = [["容器", "Matroska"], ["视频编码", "HEVC (H.265)"], ["音频编码", "AAC"], ["分辨率", "3840 × 2160"], ["帧率", "23.976 fps"], ["码率", "18.7 Mbps"], ["动态范围", "HDR10"], ["音轨", "2"], ["字幕轨", "2"]];
  return <div className="info-list" data-liquid-group="true">{rows.map(([label, value]) => <div key={label} data-liquid-cell="true"><span>{label}</span><strong>{value}</strong></div>)}</div>;
}

function PlaylistView({
  pendingFile,
  onOpenFile,
  onClose,
}: {
  pendingFile: LocalFileSource | null;
  onOpenFile: (file: LocalFileSource) => void;
  onClose: () => void;
}) {
  const [siblingVideos, setSiblingVideos] = useState<Array<{ name: string; path: string }>>([]);
  const [loading, setLoading] = useState(false);
  const recent = useRecentMedia();

  useEffect(() => {
    let active = true;
    if (!isTauri() || !pendingFile) {
      setSiblingVideos([]);
      return;
    }

    const isNative = pendingFile && !((pendingFile as any) instanceof File);
    if (!isNative) {
      setSiblingVideos([]);
      return;
    }

    const filePath = (pendingFile as any).path as string;
    if (!filePath) {
      setSiblingVideos([]);
      return;
    }

    const run = async () => {
      setLoading(true);
      try {
        const lastSlash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
        if (lastSlash < 0) {
          setLoading(false);
          return;
        }
        const dirPath = filePath.substring(0, lastSlash);
        const separator = filePath.includes("\\") ? "\\" : "/";

        const entries = await readDir(dirPath);
        const videos = entries
          .filter((entry) => entry.isFile && isVideoFile(entry.name) && entry.name !== pendingFile.name)
          .map((entry) => ({
            name: entry.name,
            path: `${dirPath}${separator}${entry.name}`,
          }));

        if (active) {
          setSiblingVideos(videos);
        }
      } catch (err) {
        console.error("Failed to read sibling videos:", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [pendingFile]);

  const handleOpenLocal = async () => {
    const picked = await fs.pickVideoFile();
    if (picked) {
      onOpenFile(picked.file);
    }
  };

  const handleRecentRowClick = async (item: any) => {
    if (item.filePath && fs.openVideoPath) {
      const picked = await fs.openVideoPath(item.filePath);
      if (picked) onOpenFile(picked.file);
    }
  };

  return (
    <div className="panel-content playlist-panel-content" data-liquid-group="true">
      {/* Folder Videos Section */}
      <section className="playlist-section">
        <div className="playlist-section__header">
          <FolderOpen size={16} className="playlist-section__icon" />
          <span>同目录其他视频</span>
        </div>

        {loading ? (
          <div className="playlist-empty-state">正在扫描文件夹...</div>
        ) : siblingVideos.length > 0 ? (
          <div className="playlist-list">
            {siblingVideos.map((video) => (
              <button
                key={video.path}
                className="playlist-item"
                data-liquid-cell="true"
                onClick={() => {
                  void fs.inspectPath?.(video.path).then((picked) => {
                    if (picked) onOpenFile(picked.file);
                  });
                }}
              >
                <Film size={14} className="playlist-item__icon" />
                <span className="playlist-item__title" title={video.name}>{video.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="playlist-empty-state">
            {isTauri() ? "同目录下未找到其他视频" : "网页端不支持文件夹自动扫描"}
            <button className="playlist-open-btn" onClick={handleOpenLocal}>手动打开文件</button>
          </div>
        )}
      </section>

      {/* History Section */}
      <section className="playlist-section">
        <div className="playlist-section__header">
          <Clock size={16} className="playlist-section__icon" />
          <span>播放历史</span>
          {recent.length > 0 && (
            <button
              className="playlist-clear-btn"
              onClick={() => {
                void mediaHistory.clear();
              }}
            >
              清空
            </button>
          )}
        </div>

        {recent.length > 0 ? (
          <div className="playlist-list">
            {recent.map((item) => (
              <div key={item.id} className="playlist-item-wrapper" data-liquid-cell="true">
                <button
                  className="playlist-item"
                  onClick={() => void handleRecentRowClick(item)}
                >
                  <Clock size={14} className="playlist-item__icon" />
                  <div className="playlist-item__details">
                    <span className="playlist-item__title" title={item.title}>{item.title}</span>
                    <span className="playlist-item__progress">
                      {Math.round(item.progress)}% · 已看
                    </span>
                  </div>
                </button>
                <button
                  className="playlist-item__delete"
                  aria-label="删除记录"
                  onClick={() => {
                    void mediaHistory.remove(item.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="playlist-empty-state">暂无播放历史记录</div>
        )}
      </section>
    </div>
  );
}

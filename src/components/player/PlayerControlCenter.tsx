import { FolderOpen, ListEnd, Maximize2, Moon, Pin, Ratio, ScanLine, SlidersHorizontal, Volume2, X } from "lucide-react";
import type { CSSProperties } from "react";
import type { VideoFitMode } from "../../features/storage/storageTypes";
import type { FrameReadabilitySample, GlassIntensity } from "../../features/glass/glassTypes";
import { IconButton } from "../ui/IconButton";
import { LumiLineIcon, type LumiIconName } from "../ui/LumiLineIcon";
import { LumiGlassPopover } from "../glass";
import type { PlaybackEnginePreference, VideoQualityProfile } from "../../features/playback/playbackTypes";
import type { PlaybackTrack } from "../../features/playback/playbackTypes";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const FIT_MODES: Array<{ value: VideoFitMode; label: string; icon: LumiIconName }> = [
  { value: "fit", label: "适应", icon: "fit" },
  { value: "fill", label: "填充", icon: "fill" },
  { value: "original", label: "1:1", icon: "original" },
];
const GLASS_INTENSITIES: Array<{ value: GlassIntensity; label: string }> = [
  { value: "low", label: "弱" },
  { value: "balanced", label: "均衡" },
  { value: "strong", label: "强" },
];
const PLAYBACK_ENGINES: Array<{ value: PlaybackEnginePreference; label: string }> = [
  { value: "auto", label: "自动" },
  { value: "compatibility", label: "兼容优先" },
];
const VIDEO_QUALITIES: Array<{ value: VideoQualityProfile; label: string }> = [
  { value: "balanced", label: "自动" },
  { value: "power-saving", label: "流畅优先" },
  { value: "quality", label: "细节增强" },
];
const SLEEP_TIMERS = [
  { value: 0, label: "关闭" },
  { value: 15, label: "15 分钟" },
  { value: 30, label: "30 分钟" },
  { value: 60, label: "60 分钟" },
  { value: 90, label: "90 分钟" },
];

type Props = {
  open: boolean;
  speed: number;
  fitMode: VideoFitMode;
  glassIntensity: GlassIntensity;
  glassSample: FrameReadabilitySample;
  playing: boolean;
  lowCost: boolean;
  playbackEngine: PlaybackEnginePreference;
  videoQuality: VideoQualityProfile;
  mpvAvailable: boolean;
  audioTracks: PlaybackTrack[];
  alwaysOnTop: boolean;
  continuousPlayback: boolean;
  volumeBoostConsent: boolean;
  supportsVolumeBoost: boolean;
  sleepTimerMinutes: number;
  sleepTimerLabel: string | null;
  onClose: () => void;
  onOpenFile: () => void;
  onSpeed: (speed: number) => void;
  onFitMode: (mode: VideoFitMode) => void;
  onGlassIntensity: (intensity: GlassIntensity) => void;
  onPlaybackEngine: (engine: PlaybackEnginePreference) => void;
  onVideoQuality: (quality: VideoQualityProfile) => void;
  onAudioTrack: (id: number | string) => void;
  onAlwaysOnTop: (enabled: boolean) => void;
  onContinuousPlayback: (enabled: boolean) => void;
  onVolumeBoostConsent: (enabled: boolean) => void;
  onSleepTimer: (minutes: number) => void;
};

import { getHarmonyTextColorVars } from "../../features/glass/useAdaptiveGlass";

export function PlayerControlCenter(props: Props) {
  const dynamicStyle = getHarmonyTextColorVars(props.glassSample);
  const speedProgress = `${((Math.max(0.5, Math.min(5, props.speed)) - 0.5) / 4.5) * 100}%`;
  return (
    <LumiGlassPopover style={dynamicStyle} className={`control-center ${props.open ? "is-open" : ""}`} aria-label="播放器控制中心" sample={props.glassSample} lowCost={false} interactive>
      <div className="panel-heading">
        <h2><SlidersHorizontal size={18} />控制中心</h2>
        <IconButton label="关闭控制中心" onClick={props.onClose}><X size={21} /></IconButton>
      </div>

      <div className="cc-grid" data-liquid-group="true">
        {/* Row 1 */}
        <button className="cc-tile cc-tile--span-2 cc-tile--interactive cc-tile--openfile" data-liquid-cell="true" onClick={props.onOpenFile}>
          <LumiLineIcon name="openFile" size={24} />
          <div className="cc-tile__body">
            <strong>打开文件</strong>
            <small>选择其他本地视频</small>
          </div>
        </button>

        <button 
          className={`cc-tile cc-tile--span-1 cc-tile--interactive cc-tile--toggle ${props.alwaysOnTop ? "is-active" : ""}`}
          data-liquid-cell="true"
          onClick={() => props.onAlwaysOnTop(!props.alwaysOnTop)}
          aria-label="窗口置顶"
        >
          <Pin size={18} />
          <span>置顶</span>
        </button>

        <button 
          className={`cc-tile cc-tile--span-1 cc-tile--interactive cc-tile--toggle ${props.continuousPlayback ? "is-active" : ""}`}
          data-liquid-cell="true"
          onClick={() => props.onContinuousPlayback(!props.continuousPlayback)}
          aria-label="连续播放"
        >
          <ListEnd size={18} />
          <span>连播</span>
        </button>

        {/* Row 2 */}
        <div className="cc-tile cc-tile--span-2" data-liquid-cell="true">
          <span className="cc-tile__header"><Ratio size={13} />画面显示</span>
          <div className="cc-tile__segmented" data-liquid-group="true">
            {FIT_MODES.map(({ value, label, icon }) => (
              <button 
                key={value} 
                className={props.fitMode === value ? "is-selected" : ""} 
                onClick={() => props.onFitMode(value)}
                title={label}
              >
                <LumiLineIcon name={icon} size={20} />
              </button>
            ))}
          </div>
        </div>

        <div className="cc-tile cc-tile--span-1 cc-tile--interactive cc-tile--select" data-liquid-cell="true">
          <Moon size={18} />
          <span>{props.sleepTimerLabel ? props.sleepTimerLabel.replace(" 分钟", "m") : "定时"}</span>
          <select 
            value={props.sleepTimerMinutes} 
            onChange={(event) => props.onSleepTimer(Number(event.target.value))} 
            aria-label="睡眠定时器"
            className="cc-tile-select-overlay"
          >
            {SLEEP_TIMERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </div>

        <button 
          disabled={!props.supportsVolumeBoost}
          className={`cc-tile cc-tile--span-1 cc-tile--interactive cc-tile--toggle ${props.volumeBoostConsent && props.supportsVolumeBoost ? "is-active" : ""} ${!props.supportsVolumeBoost ? "is-disabled" : ""}`}
          data-liquid-cell="true"
          onClick={() => props.supportsVolumeBoost && props.onVolumeBoostConsent(!props.volumeBoostConsent)}
          aria-label="音量增强"
          title={props.supportsVolumeBoost ? undefined : "兼容播放支持音量增强"}
        >
          <Volume2 size={18} />
          <span>增强</span>
        </button>

        {/* Row 3 */}
        <div className="cc-tile cc-tile--span-4" data-liquid-cell="true">
          <span className="cc-tile__header">播放速度</span>
          <div className="cc-tile__segmented cc-tile__segmented--speed" data-liquid-group="true">
            {SPEEDS.map((value) => (
              <button key={value} className={props.speed === value ? "is-selected" : ""} onClick={() => props.onSpeed(value)}>{value}x</button>
            ))}
          </div>
          <label className="control-center__range-row">
            <span>自定义 <b>{props.speed.toFixed(2)}x</b></span>
            <input
              className="control-center__range"
              style={{ "--range-progress": speedProgress } as CSSProperties}
              aria-label="自定义倍速"
              type="range"
              min="0.5"
              max="5"
              step="0.05"
              value={props.speed}
              onChange={(event) => props.onSpeed(Number(event.target.value))}
            />
          </label>
        </div>

        {/* Row 4 */}
        <div className="cc-tile cc-tile--span-2" data-liquid-cell="true">
          <span className="cc-tile__header"><ScanLine size={13} />播放方式</span>
          <div className="cc-tile__segmented" data-liquid-group="true">
            {PLAYBACK_ENGINES.map(({ value, label }) => (
              <button 
                key={value} 
                disabled={value === "compatibility" && !props.mpvAvailable} 
                title={value === "compatibility" && !props.mpvAvailable ? "请使用完整安装版 Lumi Player" : undefined} 
                className={props.playbackEngine === value ? "is-selected" : ""} 
                onClick={() => props.onPlaybackEngine(value)}
              >
                {label.replace("优先", "")}
              </button>
            ))}
          </div>
        </div>

        <div className="cc-tile cc-tile--span-2" data-liquid-cell="true">
          <span className="cc-tile__header"><SlidersHorizontal size={13} />画面质量</span>
          <div className="cc-tile__segmented" data-liquid-group="true">
            {VIDEO_QUALITIES.map(({ value, label }) => (
              <button 
                key={value} 
                className={props.videoQuality === value ? "is-selected" : ""} 
                onClick={() => props.onVideoQuality(value)}
              >
                {label.replace("优先", "").replace("增强", "")}
              </button>
            ))}
          </div>
        </div>

        {/* Row 5 - Optional track select */}
        {props.audioTracks.length > 0 && (
          <div className="cc-tile cc-tile--span-4 cc-tile--select" data-liquid-cell="true">
            <span className="cc-tile__header">音轨</span>
            <select 
              className="select-control" 
              value={String(props.audioTracks.find((track) => track.selected)?.id ?? props.audioTracks[0].id)} 
              onChange={(event) => props.onAudioTrack(event.target.value)} 
              aria-label="音轨"
            >
              {props.audioTracks.map((track) => <option key={track.id} value={String(track.id)}>{track.label}</option>)}
            </select>
          </div>
        )}

        {/* Row 6 */}
        <div className="cc-tile cc-tile--span-4" data-liquid-cell="true">
          <span className="cc-tile__header">光感效果</span>
          <div className="cc-tile__segmented" data-liquid-group="true">
            {GLASS_INTENSITIES.map(({ value, label }) => (
              <button key={value} className={props.glassIntensity === value ? "is-selected" : ""} onClick={() => props.onGlassIntensity(value)}>{label}</button>
            ))}
          </div>
        </div>
      </div>
    </LumiGlassPopover>
  );
}

import { FolderOpen, ListEnd, Maximize2, Moon, Pin, Ratio, ScanLine, SlidersHorizontal, Volume2, X, ChevronDown } from "lucide-react";
import type { CSSProperties } from "react";
import { useState, useEffect, useRef } from "react";
import { toast } from "../ui/Toast";
import type { VideoFitMode } from "../../features/storage/storageTypes";
import type { FrameReadabilitySample, GlassIntensity } from "../../features/glass/glassTypes";
import { IconButton } from "../ui/IconButton";
import { LumiLineIcon, type LumiIconName } from "../ui/LumiLineIcon";
import { LumiGlassPopover } from "../glass";
import type { PlaybackEnginePreference, VideoQualityProfile } from "../../features/playback/playbackTypes";
import type { PlaybackTrack } from "../../features/playback/playbackTypes";
import { usePopoverAnimation } from "../../features/motion/usePopoverAnimation";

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
  const { panelRef } = usePopoverAnimation(props.open, '[aria-label="设置"]');
  const [isSplit, setIsSplit] = useState(false);
  const [isListeningKeyboard, setIsListeningKeyboard] = useState(false);
  const [customMinutes, setCustomMinutes] = useState("");
  const [audioTrackOpen, setAudioTrackOpen] = useState(false);
  const sleepRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (sleepRef.current && !sleepRef.current.contains(e.target as Node)) {
        setIsSplit(false);
        setIsListeningKeyboard(false);
      }
      if (audioRef.current && !audioRef.current.contains(e.target as Node)) {
        setAudioTrackOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!props.open) {
      setIsSplit(false);
      setIsListeningKeyboard(false);
      setAudioTrackOpen(false);
    }
  }, [props.open]);

  useEffect(() => {
    if (!isListeningKeyboard) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsListeningKeyboard(false);
        setIsSplit(false);
        return;
      }
      if (e.key === "Enter") {
        const mins = parseInt(customMinutes, 10);
        if (!isNaN(mins) && mins > 0) {
          props.onSleepTimer(mins);
        }
        setIsListeningKeyboard(false);
        setIsSplit(false);
        return;
      }
      if (e.key === "Backspace") {
        setCustomMinutes((prev) => prev.slice(0, -1));
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        const nextVal = customMinutes + e.key;
        const mins = parseInt(nextVal, 10);
        const MAX_LIMIT = 240;
        if (mins > MAX_LIMIT) {
          toast(`定时最大不能超过 ${MAX_LIMIT} 分钟`);
          return;
        }
        setCustomMinutes(nextVal);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isListeningKeyboard, customMinutes, props]);

  const getRageColor = (speed: number) => {
    if (speed <= 1.0) {
      const t = (speed - 0.5) / 0.5;
      return `rgba(${Math.round(80 + t * 120)}, ${Math.round(180 + t * 40)}, 255, ${0.16 + t * 0.08})`;
    } else if (speed <= 2.0) {
      const t = (speed - 1.0) / 1.0;
      return `rgba(${Math.round(200 + t * 55)}, ${Math.round(220 - t * 120)}, ${Math.round(255 - t * 255)}, ${0.24 + t * 0.08})`;
    } else if (speed <= 3.5) {
      const t = (speed - 2.0) / 1.5;
      return `rgba(255, ${Math.round(100 - t * 100)}, 0, ${0.32 + t * 0.12})`;
    } else {
      const t = (speed - 3.5) / 1.5;
      return `rgba(255, 0, ${Math.round(80 + t * 120)}, ${0.44 + t * 0.16})`;
    }
  };

  const dynamicStyle = getHarmonyTextColorVars(props.glassSample);
  const getSliderValue = (speed: number) => {
    const clamped = Math.max(0.5, Math.min(5, speed));
    return Math.pow((clamped - 0.5) / 4.5, 0.3155);
  };

  const speedProgress = `${getSliderValue(props.speed) * 100}%`;
  return (
    <LumiGlassPopover ref={panelRef as any} style={dynamicStyle} className={`control-center ${props.open ? "is-open" : ""}`} aria-label="播放器控制中心" sample={props.glassSample} lowCost={props.lowCost} playing={props.playing} interactive>
      <div className="panel-heading">
        <h2><SlidersHorizontal size={18} />控制中心</h2>
        <IconButton label="关闭控制中心" onClick={props.onClose}><X size={21} /></IconButton>
      </div>

      <div className="cc-grid">
        {/* Row 1 */}
        <button className="cc-tile cc-tile--span-2 cc-tile--interactive cc-tile--openfile" onClick={props.onOpenFile}>
          <LumiLineIcon name="openFile" size={24} />
          <div className="cc-tile__body">
            <strong>打开文件</strong>
            <small>选择其他本地视频</small>
          </div>
        </button>

        <button
          className={`cc-tile cc-tile--span-1 cc-tile--interactive cc-tile--toggle ${props.alwaysOnTop ? "is-active" : ""}`}
          onClick={() => props.onAlwaysOnTop(!props.alwaysOnTop)}
          aria-label="窗口置顶"
        >
          <Pin size={18} />
          <span>置顶</span>
        </button>

        <button
          className={`cc-tile cc-tile--span-1 cc-tile--interactive cc-tile--toggle ${props.continuousPlayback ? "is-active" : ""}`}
          onClick={() => props.onContinuousPlayback(!props.continuousPlayback)}
          aria-label="连续播放"
        >
          <ListEnd size={18} />
          <span>连播</span>
        </button>

        {/* Row 2 */}
        <div className="cc-tile cc-tile--span-2">
          <span className="cc-tile__header"><Ratio size={13} />画面显示</span>
          <div className="cc-tile__segmented">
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

        <div ref={sleepRef} className={`cc-tile cc-tile--span-1 cc-tile--select cc-tile-timer-split ${isSplit ? "is-split" : "cc-tile--interactive"}`}>
          <button
            type="button"
            className="timer-split-trigger"
            onClick={() => setIsSplit(true)}
            disabled={isSplit}
          >
            <Moon size={18} />
            <span>{props.sleepTimerLabel ? props.sleepTimerLabel.replace(" 分钟", "m") : "定时"}</span>
          </button>

          <div className="timer-split-layout">
            <button
              type="button"
              className="timer-split-btn btn-15m"
              onClick={() => { props.onSleepTimer(15); setIsSplit(false); }}
            >
              15
            </button>
            <button
              type="button"
              className="timer-split-btn btn-30m"
              onClick={() => { props.onSleepTimer(30); setIsSplit(false); }}
            >
              30
            </button>
            <button
              type="button"
              className="timer-split-btn btn-60m"
              onClick={() => { props.onSleepTimer(60); setIsSplit(false); }}
            >
              60
            </button>
            <button
              type="button"
              className={`timer-split-btn btn-custom ${isListeningKeyboard ? "is-active" : ""}`}
              onClick={() => {
                setIsListeningKeyboard(true);
                setCustomMinutes("");
              }}
            >
              {isListeningKeyboard ? (customMinutes || "?") : "自定"}
            </button>
            <button
              type="button"
              className="timer-split-btn btn-center"
              onClick={() => {
                props.onSleepTimer(0);
                setIsSplit(false);
                setIsListeningKeyboard(false);
              }}
              title="关闭定时"
            >
              <X size={10} />
            </button>
          </div>
        </div>

        <button
          disabled={!props.supportsVolumeBoost}
          className={`cc-tile cc-tile--span-1 cc-tile--interactive cc-tile--toggle ${props.volumeBoostConsent && props.supportsVolumeBoost ? "is-active" : ""} ${!props.supportsVolumeBoost ? "is-disabled" : ""}`}
          onClick={() => props.supportsVolumeBoost && props.onVolumeBoostConsent(!props.volumeBoostConsent)}
          aria-label="音量增强"
          title={props.supportsVolumeBoost ? undefined : "兼容播放支持音量增强"}
        >
          <Volume2 size={18} />
          <span>增强</span>
        </button>

        {/* Row 3 */}
        <div className="cc-tile cc-tile--span-4">
          <span className="cc-tile__header">播放速度</span>
          <div className="cc-tile__segmented cc-tile__segmented--speed">
            {SPEEDS.map((value) => (
              <button key={value} className={props.speed === value ? "is-selected" : ""} onClick={() => props.onSpeed(value)}>{value}x</button>
            ))}
          </div>
          <label
            className={`control-center__range-row ${props.speed > 3.5 ? "hyper-rage" : props.speed > 2.0 ? "rage-mode" : ""}`}
            style={{
              "--range-progress": speedProgress,
              "--rage-color": getRageColor(props.speed),
              "--rage-flow-duration": `${Math.max(0.2, 1.8 - (props.speed - 0.5) * 0.4)}s`,
            } as CSSProperties}
          >
            <span>自定义 <b>{props.speed.toFixed(2)}x</b></span>
            <input
              className="control-center__range"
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
        <div className="cc-tile cc-tile--span-2">
          <span className="cc-tile__header"><ScanLine size={13} />播放方式</span>
          <div className="cc-tile__segmented">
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

        <div className="cc-tile cc-tile--span-2">
          <span className="cc-tile__header"><SlidersHorizontal size={13} />画面质量</span>
          <div className="cc-tile__segmented">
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
          <div ref={audioRef} className="cc-tile cc-tile--span-4 cc-tile--select" style={{ overflow: "visible" }}>
            <span className="cc-tile__header">音轨</span>
            <div className="select-control-wrapper">
              <button
                type="button"
                className="custom-select-trigger"
                onClick={() => setAudioTrackOpen(!audioTrackOpen)}
              >
                <span>{props.audioTracks.find((track) => track.selected)?.label ?? props.audioTracks[0].label}</span>
                <ChevronDown size={14} style={{ transform: audioTrackOpen ? "rotate(180deg)" : "none", transition: "transform 150ms ease" }} />
              </button>

              <div className={`custom-select-dropdown ${audioTrackOpen ? "is-open" : ""}`}>
                {props.audioTracks.map((track) => (
                  <button
                    type="button"
                    key={track.id}
                    className={track.selected ? "is-selected" : ""}
                    onClick={() => {
                      props.onAudioTrack(track.id);
                      setAudioTrackOpen(false);
                    }}
                  >
                    {track.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Row 6 */}
        <div className="cc-tile cc-tile--span-4">
          <span className="cc-tile__header">光感效果</span>
          <div className="cc-tile__segmented">
            {GLASS_INTENSITIES.map(({ value, label }) => (
              <button key={value} className={props.glassIntensity === value ? "is-selected" : ""} onClick={() => props.onGlassIntensity(value)}>{label}</button>
            ))}
          </div>
        </div>
      </div>
    </LumiGlassPopover>
  );
}

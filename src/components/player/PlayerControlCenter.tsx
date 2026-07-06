import { FolderOpen, Maximize2, Ratio, ScanLine, SlidersHorizontal, X } from "lucide-react";
import type { VideoFitMode } from "../../features/storage/storageTypes";
import type { FrameReadabilitySample, GlassIntensity } from "../../features/glass/glassTypes";
import { IconButton } from "../ui/IconButton";
import { LumiGlassPopover } from "../glass";
import type { PlaybackEnginePreference, VideoQualityProfile } from "../../features/playback/playbackTypes";
import type { PlaybackTrack } from "../../features/playback/playbackTypes";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const FIT_MODES: Array<{ value: VideoFitMode; label: string; icon: typeof ScanLine }> = [
  { value: "fit", label: "适应", icon: Ratio },
  { value: "fill", label: "填充", icon: Maximize2 },
  { value: "original", label: "1:1", icon: ScanLine },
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
  onClose: () => void;
  onOpenFile: () => void;
  onSpeed: (speed: number) => void;
  onFitMode: (mode: VideoFitMode) => void;
  onGlassIntensity: (intensity: GlassIntensity) => void;
  onPlaybackEngine: (engine: PlaybackEnginePreference) => void;
  onVideoQuality: (quality: VideoQualityProfile) => void;
  onAudioTrack: (id: number | string) => void;
};

export function PlayerControlCenter(props: Props) {
  return (
    <LumiGlassPopover className={`control-center ${props.open ? "is-open" : ""}`} aria-label="播放器控制中心" sample={props.glassSample} lowCost={props.lowCost}>
      <div className="panel-heading">
        <h2><SlidersHorizontal size={18} />控制中心</h2>
        <IconButton label="关闭控制中心" onClick={props.onClose}><X size={21} /></IconButton>
      </div>

      <button className="control-center__open" onClick={props.onOpenFile}><FolderOpen size={20} /><span><strong>打开文件</strong><small>选择另一个本地视频</small></span></button>

      <section className="control-center__group">
        <span>播放方式</span>
        <div className="control-center__modes control-center__modes--playback">
          {PLAYBACK_ENGINES.map(({ value, label }) => <button key={value} disabled={value === "compatibility" && !props.mpvAvailable} title={value === "compatibility" && !props.mpvAvailable ? "请使用安装版 Lumi Player" : undefined} className={props.playbackEngine === value ? "is-selected" : ""} onClick={() => props.onPlaybackEngine(value)}>{label}</button>)}
        </div>
      </section>

      <section className="control-center__group">
        <span>画面策略</span>
        <div className="control-center__modes">
          {VIDEO_QUALITIES.map(({ value, label }) => <button key={value} className={props.videoQuality === value ? "is-selected" : ""} onClick={() => props.onVideoQuality(value)}>{label}</button>)}
        </div>
      </section>

      {props.audioTracks.length > 0 && <section className="control-center__group">
        <span>音轨</span>
        <select className="select-control" value={String(props.audioTracks.find((track) => track.selected)?.id ?? props.audioTracks[0].id)} onChange={(event) => props.onAudioTrack(event.target.value)} aria-label="音轨">
          {props.audioTracks.map((track) => <option key={track.id} value={String(track.id)}>{track.label}</option>)}
        </select>
      </section>}

      <section className="control-center__group">
        <span>播放速度</span>
        <div className="control-center__speeds">
          {SPEEDS.map((value) => <button key={value} className={props.speed === value ? "is-selected" : ""} onClick={() => props.onSpeed(value)}>{value}x</button>)}
        </div>
      </section>

      <section className="control-center__group">
        <span>画面显示</span>
        <div className="control-center__fit">
          {FIT_MODES.map(({ value, label, icon: Icon }) => (
            <button key={value} className={props.fitMode === value ? "is-selected" : ""} onClick={() => props.onFitMode(value)}><Icon size={20} /><span>{label}</span></button>
          ))}
        </div>
      </section>

      <section className="control-center__group">
        <span>光感效果</span>
        <div className="control-center__speeds control-center__glass">
          {GLASS_INTENSITIES.map(({ value, label }) => <button key={value} className={props.glassIntensity === value ? "is-selected" : ""} onClick={() => props.onGlassIntensity(value)}>{label}</button>)}
        </div>
      </section>
    </LumiGlassPopover>
  );
}

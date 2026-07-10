import { Maximize2, Minimize2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { memo, type CSSProperties } from "react";
import { formatTime } from "../../features/playback/playbackTypes";
import { usePlaybackSelector } from "../../features/playback/usePlayback";
import type { FrameReadabilitySample, GlassIntensity } from "../../features/glass/glassTypes";
import { IconButton } from "../ui/IconButton";
import { LumiLineIcon } from "../ui/LumiLineIcon";
import { LumiGlassSurface, LumiLiquidGlassGroup } from "../glass";

type Props = {
  fullscreen: boolean;
  onPlay: () => void;
  onSeekRelative: (seconds: number) => void;
  onSeekTo: (seconds: number) => void;
  onVolume: (volume: number) => void;
  onMute: () => void;
  onFullscreen: () => void;
  volumeMax: number;
  glassSample: FrameReadabilitySample;
  glassIntensity: GlassIntensity;
  playing: boolean;
  lowCost: boolean;
};

const Timeline = memo(function Timeline({ onSeekTo }: { onSeekTo: (seconds: number) => void }) {
  const position = usePlaybackSelector((state) => state.position);
  const duration = usePlaybackSelector((state) => state.duration);
  const progress = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const style = { "--range-progress": `${progress}%` } as CSSProperties;
  return <>
    <time className="time-label time-label--current">{formatTime(position)}</time>
    <label className="timeline-shell">
      <input className="timeline" style={style} aria-label="播放进度" type="range" min="0" max={duration || 1} step="0.1" value={position || 0} onChange={(event) => onSeekTo(Number(event.target.value))} />
    </label>
    <time className="time-label time-label--duration">{formatTime(duration)}</time>
  </>;
});

export const FloatingControls = memo(function FloatingControls(props: Props) {
  const playing = usePlaybackSelector((state) => state.isPlaying);
  const volume = usePlaybackSelector((state) => state.volume);
  const muted = usePlaybackSelector((state) => state.muted);
  const volumeProgress = Math.min(100, ((muted ? 0 : volume) / props.volumeMax) * 100);

  return (
    <div className="control-cluster">
      <LumiLiquidGlassGroup className="floating-controls" preset="island" sample={props.glassSample} lowCost={props.lowCost} playing={props.playing}>
        <div className="transport-controls" aria-label="播放控制">
          <IconButton data-liquid-cell label="后退 10 秒" onClick={() => props.onSeekRelative(-10)}><LumiLineIcon name="rewind10" size={30} /></IconButton>
          <IconButton data-liquid-cell label={playing ? "暂停" : "播放"} className="play-button" onClick={props.onPlay}>{playing ? <Pause size={23} fill="currentColor" /> : <Play size={24} fill="currentColor" />}</IconButton>
          <IconButton data-liquid-cell label="前进 10 秒" onClick={() => props.onSeekRelative(10)}><LumiLineIcon name="forward10" size={30} /></IconButton>
        </div>
        <div className="playback-island__timeline"><Timeline onSeekTo={props.onSeekTo} /></div>
        <IconButton data-liquid-cell label={muted ? "取消静音" : "静音"} className="volume-button" onClick={props.onMute}>{muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}</IconButton>
        <input className="volume-range" style={{ "--volume-progress": `${volumeProgress}%` } as CSSProperties} aria-label="音量" type="range" min="0" max={props.volumeMax} value={Math.min(props.volumeMax, muted ? 0 : volume)} onChange={(event) => props.onVolume(Number(event.target.value))} />
      </LumiLiquidGlassGroup>
      <LumiGlassSurface className="control-satellite" preset="chrome" sample={props.glassSample} lowCost={props.lowCost} playing={props.playing} interactive>
        <IconButton label={props.fullscreen ? "退出全屏" : "进入全屏"} onClick={props.onFullscreen}>{props.fullscreen ? <Minimize2 size={21} /> : <Maximize2 size={21} />}</IconButton>
      </LumiGlassSurface>
    </div>
  );
});

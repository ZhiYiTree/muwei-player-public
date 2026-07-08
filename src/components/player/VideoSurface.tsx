import { Captions, FileVideo, Loader2, ShieldCheck, Upload } from "lucide-react";
import type { RefObject } from "react";
import cliffs from "../../assets/cliffs.jpg";
import type { PlayerPhase } from "../../features/playback/playbackTypes";
import type { SubtitleSize, SubtitleStylePreset, VideoFitMode } from "../../features/storage/storageTypes";

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  videoHostRef: RefObject<HTMLDivElement | null>;
  phase: PlayerPhase;
  error: string | null;
  nativeVideo: boolean;
  fitMode: VideoFitMode;
  subtitleSize: SubtitleSize;
  subtitleStyle: SubtitleStylePreset;
  subtitleReadability: string;
};

export function VideoSurface(props: Props) {
  const showFallback = props.phase === "empty" || props.phase === "error";
  const needsCompatibility = props.error?.includes("兼容播放");
  const subtitleControlled = props.error?.includes("字幕样式");
  const ErrorIcon = subtitleControlled ? Captions : needsCompatibility ? ShieldCheck : FileVideo;
  const errorTitle = needsCompatibility ? "此视频需要兼容播放" : subtitleControlled ? "字幕样式由文件控制" : "没有成功打开";
  const errorDetail = props.error || "文件可能不完整，或当前设备暂时无法打开它。";
  return <>
    <div className="video-layer">
      <div ref={props.videoHostRef} className="native-video-host-slot" aria-hidden="true" />
      <video
        ref={props.videoRef}
        data-subtitle-size={props.subtitleSize}
        data-subtitle-style={props.subtitleStyle}
        data-subtitle-readability={props.subtitleReadability}
        data-fit-mode={props.fitMode}
        className={`video-frame video-frame--${props.fitMode} ${showFallback || props.nativeVideo ? "is-hidden" : ""}`}
        playsInline
        controls={false}
        controlsList="nodownload noplaybackrate noremoteplayback"
        onContextMenu={(event) => event.preventDefault()}
      />
      {showFallback && <img className="video-frame video-frame--bg" src={cliffs} alt="" />}
    </div>
    <div className="ambient-layer" aria-hidden="true" />
    {props.phase === "empty" && <div className="player-overlay player-overlay--empty"><Upload size={40} /><strong>拖入一个视频，开始观看</strong><span>支持直接拖入视频与字幕文件</span></div>}
    {props.phase === "loading" && <div className="player-overlay player-overlay--loading"><Loader2 size={40} className="spin" /><strong>正在打开视频…</strong></div>}
    {props.phase === "error" && <div className="player-overlay player-overlay--error"><span className="player-overlay__icon"><ErrorIcon size={34} /></span><strong>{errorTitle}</strong><span>{errorDetail}</span></div>}
  </>;
}

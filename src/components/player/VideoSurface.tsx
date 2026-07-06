import { FileVideo, Loader2, Upload } from "lucide-react";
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
    {props.phase === "error" && <div className="player-overlay player-overlay--error"><FileVideo size={40} /><strong>无法播放此文件</strong><span>{props.error || "可能是文件不存在、格式异常或播放内核未正确启动。"}</span></div>}
  </>;
}

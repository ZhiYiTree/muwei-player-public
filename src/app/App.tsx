import { invoke, isTauri } from "@tauri-apps/api/core";
import { UploadCloud } from "lucide-react";
import { useEffect, useState } from "react";
import { Home } from "../components/library/Home";
import { Player } from "../components/player/Player";
import { Toaster, toast } from "../components/ui/Toast";
import { WindowControls } from "../components/window/WindowControls";
import { fs } from "../features/filesystem/fileSystemAdapter";
import {
  createLocalFileIdentity,
  isVideoFile,
  subtitleFormatOf,
  type LocalFileSource,
  type PickedLocalFile,
} from "../features/filesystem/fileSystemTypes";
import { formatTime } from "../features/playback/playbackTypes";
import { findBestSubtitleForVideo } from "../features/subtitles/subtitleMatcher";
import { storage } from "../features/storage/localStorageAdapter";
import type { RecentMediaItem } from "../features/storage/storageTypes";

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown;
};

function transitionScreen(update: () => void) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startViewTransition = (document as ViewTransitionDocument).startViewTransition;
  if (reduceMotion || !startViewTransition) {
    update();
    return;
  }
  startViewTransition.call(document, update);
}

export function App() {
  const [screen, setScreen] = useState<"home" | "player">("home");
  const [pendingFile, setPendingFile] = useState<LocalFileSource | null>(null);
  const [pendingSubtitle, setPendingSubtitle] = useState<LocalFileSource | null>(null);
  const [resumeHint, setResumeHint] = useState<{ expectedId: string; expectedPosition: number } | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const goPlayer = (file: LocalFileSource | null, subtitle?: LocalFileSource | null) => {
    transitionScreen(() => {
      setPendingFile(file);
      setPendingSubtitle(subtitle ?? null);
      setScreen("player");
    });
  };

  const onFile = (file?: LocalFileSource | null) => {
    if (!file) return;
    if (!isVideoFile(file.name)) {
      toast("仅支持视频文件（mp4 / mkv / mov / webm 等）");
      return;
    }
    goPlayer(file);
  };

  const openPickedFiles = (picked: PickedLocalFile[]) => {
    const videos = picked.filter((item) => item.identity.type === "video");
    const subtitles = picked.filter((item) => item.identity.type === "subtitle");
    if (videos.length === 0) {
      toast("没有检测到视频文件");
      return;
    }
    const first = videos[0];
    let matchedSubtitle: LocalFileSource | null = null;
    if (subtitles.length > 0) {
      const best = findBestSubtitleForVideo(first.identity, subtitles.map((item) => item.identity));
      if (best) {
        matchedSubtitle = subtitles.find((item) => item.identity.id === best.id)!.file;
        toast(`已自动匹配字幕：${best.name}`);
      }
    }
    goPlayer(first.file, matchedSubtitle);
  };

  const onDropFiles = (files: FileList) => {
    const picked = [...files].flatMap<PickedLocalFile>((file) => {
      const identity = createLocalFileIdentity(file);
      if (identity.type === "video") return [{ file, identity }];
      const format = subtitleFormatOf(file.name);
      return identity.type === "subtitle" && format ? [{ file, identity, format }] : [];
    });
    openPickedFiles(picked);
  };

  useEffect(() => {
    if (!isTauri() || !fs.inspectPath) return;
    let dispose: (() => void) | undefined;
    void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      dispose = await getCurrentWebview().onDragDropEvent(async ({ payload }) => {
        if (payload.type === "enter" || payload.type === "over") {
          setDragActive(true);
          return;
        }
        if (payload.type === "leave") {
          setDragActive(false);
          return;
        }
        setDragActive(false);
        if (payload.type !== "drop" || !fs.inspectPath) return;
        const picked = (await Promise.all(payload.paths.map((path) => fs.inspectPath!(path))))
          .filter((item): item is PickedLocalFile => Boolean(item));
        openPickedFiles(picked);
      });
    });
    return () => dispose?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isTauri() || !fs.inspectPath) return;
    void (async () => {
      const paths = await invoke<string[]>("startup_media_paths").catch(() => []);
      if (paths.length === 0 || !fs.inspectPath) return;
      const picked = (await Promise.all(paths.map((path) => fs.inspectPath!(path))))
        .filter((item): item is PickedLocalFile => Boolean(item));
      if (picked.length > 0) openPickedFiles(picked);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onResumeRecent = async (item: RecentMediaItem) => {
    if (item.filePath && fs.openVideoPath) {
      const picked = await fs.openVideoPath(item.filePath);
      if (!picked) {
        toast("找不到原视频文件，它可能已被移动、重命名或删除");
        return;
      }
      const saved = await storage.getPlaybackState(item.id);
      if (saved && saved.progress < 95 && saved.position > 1) {
        setResumeHint({ expectedId: item.id, expectedPosition: saved.position });
      }
      goPlayer(picked.file);
      return;
    }

    // ponytail: legacy browser records have no recoverable path; relocate once.
    const picked = await fs.pickVideoFile();
    if (!picked) return;
    const saved = await storage.getPlaybackState(item.id);
    if (picked.identity.id === item.id) {
      if (saved && saved.progress < 95 && saved.position > 1) {
        setResumeHint({ expectedId: item.id, expectedPosition: saved.position });
        toast(`已重新连接文件，并从 ${formatTime(saved.position)} 继续播放`);
      }
      goPlayer(picked.file);
    } else {
      toast("这不是原来的文件，将作为新视频打开");
      goPlayer(picked.file);
    }
  };

  return (
    <div
      className="app-shell"
      onDragEnter={(event) => { event.preventDefault(); if (!isTauri()) setDragActive(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!isTauri() && !event.currentTarget.contains(event.relatedTarget as Node | null)) setDragActive(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragActive(false);
        if (!isTauri() && event.dataTransfer.files.length > 0) onDropFiles(event.dataTransfer.files);
      }}
    >
      <Toaster />
      <WindowControls screen={screen} />
      {dragActive && (
        <div className="drop-feedback" aria-live="polite">
          <div className="drop-feedback__surface"><UploadCloud size={28} /><strong>松开以打开文件</strong><span>支持视频与字幕一起拖入</span></div>
        </div>
      )}
      {screen === "home" ? (
        <Home onChooseFile={() => void fs.pickVideoFile().then((picked) => picked && onFile(picked.file))} onResumeRecent={onResumeRecent} />
      ) : (
        <Player
          pendingFile={pendingFile}
          pendingSubtitle={pendingSubtitle}
          resumeHint={resumeHint}
          onOpenFile={(file) => goPlayer(file)}
          onBack={() => {
            transitionScreen(() => {
              setPendingFile(null);
              setPendingSubtitle(null);
              setResumeHint(null);
              setScreen("home");
            });
          }}
        />
      )}
    </div>
  );
}

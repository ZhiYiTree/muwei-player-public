import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useState, type RefObject } from "react";
import { VideoHostBridge } from "./videoHostBridge";

type VideoHostState = {
  hwnd: number | null;
  ready: boolean;
  error: string | null;
};

export function useVideoHost(elementRef: RefObject<HTMLElement | null>, active: boolean): VideoHostState {
  const [state, setState] = useState<VideoHostState>({ hwnd: null, ready: !isTauri(), error: null });
  const [bridge, setBridge] = useState<VideoHostBridge | null>(null);

  useEffect(() => {
    if (!isTauri() || !elementRef.current) return;
    const instance = new VideoHostBridge(elementRef.current);
    let disposed = false;
    void instance.mount().then(async (info) => {
      await instance.setVisible(false);
      if (disposed) return;
      setBridge(instance);
      setState({ hwnd: info.hwnd, ready: true, error: null });
    }).catch((error: unknown) => {
      if (!disposed) setState({ hwnd: null, ready: true, error: error instanceof Error ? error.message : String(error) });
    });
    return () => {
      disposed = true;
      void instance.destroy().catch(() => undefined);
    };
  }, [elementRef]);

  useEffect(() => {
    if (!bridge) return;
    void bridge.setVisible(active).catch(() => undefined);
  }, [active, bridge]);

  return state;
}

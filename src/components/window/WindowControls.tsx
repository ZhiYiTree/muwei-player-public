import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Maximize2, Minus, X } from "lucide-react";
import { useEffect, useState } from "react";

interface WindowControlsProps {
  screen: "home" | "player";
}

export function WindowControls({ screen }: WindowControlsProps) {
  const [maximized, setMaximized] = useState(false);
  const tauri = isTauri();

  useEffect(() => {
    if (!tauri) return;
    const window = getCurrentWindow();
    let dispose: (() => void) | undefined;

    void window.isMaximized().then(setMaximized);
    void window.onResized(async () => setMaximized(await window.isMaximized())).then((unlisten) => {
      dispose = unlisten;
    });

    return () => dispose?.();
  }, [tauri]);

  const toggleMaximize = async () => {
    if (!tauri) return;
    const window = getCurrentWindow();
    const isMaximized = await window.isMaximized();
    if (isMaximized) await window.unmaximize();
    else await window.maximize();
    setMaximized(!isMaximized);
  };

  return (
    <>
      <div
        className={`window-drag-region window-drag-region--${screen}`}
        data-tauri-drag-region
        onDoubleClick={() => void toggleMaximize()}
        aria-hidden="true"
      />
      <div className={`window-controls window-controls--${screen}`} aria-label="窗口控制">
        <button
          className="window-control window-control--close"
          type="button"
          aria-label="关闭窗口"
          title="关闭"
          onClick={() => { if (tauri) void getCurrentWindow().close(); }}
        >
          <X size={8} strokeWidth={2.4} />
        </button>
        <button
          className="window-control window-control--minimize"
          type="button"
          aria-label="最小化窗口"
          title="最小化"
          onClick={() => { if (tauri) void getCurrentWindow().minimize(); }}
        >
          <Minus size={8} strokeWidth={2.4} />
        </button>
        <button
          className="window-control window-control--maximize"
          type="button"
          aria-label={maximized ? "还原窗口" : "最大化窗口"}
          title={maximized ? "还原" : "最大化"}
          onClick={() => void toggleMaximize()}
        >
          <Maximize2 size={7} strokeWidth={2.4} />
        </button>
      </div>
    </>
  );
}

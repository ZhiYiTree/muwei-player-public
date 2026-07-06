import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { VideoHostBounds, VideoHostInfo } from "./videoHostTypes";

export class VideoHostBridge {
  private observer: ResizeObserver | null = null;
  private frame = 0;
  private scaleFactor = 1;
  private info: VideoHostInfo | null = null;

  constructor(private readonly element: HTMLElement) {}

  async mount(): Promise<VideoHostInfo> {
    this.scaleFactor = await getCurrentWindow().scaleFactor();
    this.info = await invoke<VideoHostInfo>("video_host_create", { bounds: this.measure() });
    this.observer = new ResizeObserver(() => this.scheduleUpdate());
    this.observer.observe(this.element);
    window.addEventListener("resize", this.scheduleUpdate);
    return this.info;
  }

  getInfo(): VideoHostInfo | null {
    return this.info;
  }

  async setVisible(visible: boolean): Promise<void> {
    this.info = await invoke<VideoHostInfo>("video_host_set_visible", { visible });
  }

  async destroy(): Promise<void> {
    this.observer?.disconnect();
    this.observer = null;
    window.removeEventListener("resize", this.scheduleUpdate);
    window.cancelAnimationFrame(this.frame);
    await invoke("video_host_destroy");
    this.info = null;
  }

  private readonly scheduleUpdate = () => {
    window.cancelAnimationFrame(this.frame);
    this.frame = window.requestAnimationFrame(() => void this.update());
  };

  private async update() {
    if (!this.info) return;
    this.info = await invoke<VideoHostInfo>("video_host_set_bounds", { bounds: this.measure() });
  }

  private measure(): VideoHostBounds {
    const rect = this.element.getBoundingClientRect();
    const scale = this.scaleFactor;
    return {
      x: Math.max(0, Math.round(rect.left * scale)),
      y: Math.max(0, Math.round(rect.top * scale)),
      width: Math.max(64, Math.round(rect.width * scale)),
      height: Math.max(64, Math.round(rect.height * scale)),
    };
  }
}

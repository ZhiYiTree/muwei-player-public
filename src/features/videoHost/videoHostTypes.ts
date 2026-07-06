export interface VideoHostBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VideoHostInfo {
  hwnd: number;
  parentHwnd: number;
  bounds: VideoHostBounds;
  visible: boolean;
}

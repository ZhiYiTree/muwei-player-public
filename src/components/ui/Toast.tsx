import { useEffect, useState } from "react";
import { LumiGlassSurface } from "../glass";

/**
 * 极简 Toast 系统。
 *
 * 模块级 emitter + 单个 <Toaster /> 挂载点。
 * ponytail: 不引入 portal 库，直接 fixed 定位 + 全局单例订阅。
 */

type ToastItem = { id: number; text: string; exiting?: boolean };
type Listener = (items: ToastItem[]) => void;

let toasts: ToastItem[] = [];
let listeners = new Set<Listener>();
let seq = 0;

function emit() {
  for (const l of listeners) l(toasts);
}

export function toast(text: string, duration = 2400) {
  const id = ++seq;
  toasts = [...toasts, { id, text }];
  emit();
  window.setTimeout(() => {
    toasts = toasts.map((item) => item.id === id ? { ...item, exiting: true } : item);
    emit();
    window.setTimeout(() => dismissToast(id), 180);
  }, Math.max(180, duration - 180));
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>(toasts);
  useEffect(() => {
    const l: Listener = (next) => setItems(next);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((t) => (
        <LumiGlassSurface key={t.id} preset="hud" className={`toast-item ${t.exiting ? "is-exiting" : ""}`} onClick={() => dismissToast(t.id)}>
          {t.text}
        </LumiGlassSurface>
      ))}
    </div>
  );
}

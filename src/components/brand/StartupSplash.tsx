import { MuweiMark } from "./MuweiMark";

export function StartupSplash({ exiting = false }: { exiting?: boolean }) {
  return (
    <div className={`startup-splash ${exiting ? "is-exiting" : ""}`} aria-hidden="true">
      <div className="startup-splash__logo-container">
        <MuweiMark animated />
      </div>
      <div className="startup-splash__copy">
        <strong>幕微</strong>
        <span>点亮你的影院光幕</span>
      </div>
    </div>
  );
}

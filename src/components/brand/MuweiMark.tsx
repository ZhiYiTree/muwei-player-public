import lumiLogo from "../../assets/lumi-logo.png";

interface MuweiMarkProps {
  className?: string;
  animated?: boolean;
  compact?: boolean;
}

export function MuweiMark({ className = "", animated = false, compact = false }: MuweiMarkProps) {
  if (compact) {
    return (
      <img
        className={`muwei-mark-compact ${className}`}
        src={lumiLogo}
        alt="幕微"
        style={{ width: "42px", height: "42px", objectFit: "contain", display: "inline-block" }}
      />
    );
  }

  return (
    <div className={`muwei-brand-logo ${animated ? "is-animated" : ""} ${className}`}>
      {/* Base Projector Layer (Clipped to left side) */}
      <div className="muwei-brand-logo__projector">
        <img src={lumiLogo} alt="幕微" />
      </div>

      {/* Lens Flare Glow overlay */}
      <div className="muwei-brand-logo__lens-flare" />

      {/* Light Beam / Shadow Puppet Layer (Clipped to right side) */}
      <div className="muwei-brand-logo__beam">
        <img src={lumiLogo} alt="幕微" />
      </div>
    </div>
  );
}

export function GooeyFilter() {
  return (
    <svg
      className="lumi-gooey-filter-root"
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
      style={{ position: "absolute", pointerEvents: "none" }}
    >
      <defs>
        <filter id="lumi-gooey" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
          {/* Tighten blur to 3px to keep the liquid bridge sharp and prevent large blurry halos. */}
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
          {/* Tighten alpha to create a clean, organic liquid merge boundary. */}
          <feColorMatrix
            in="blur"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
            result="goo"
          />
          {/* Restore original source graphics (translucent colors, borders, shadows) atop the gooey mask */}
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
    </svg>
  );
}

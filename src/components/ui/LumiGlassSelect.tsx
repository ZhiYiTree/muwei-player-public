import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { LumiGlassSurface } from "../glass";

type Option = {
  value: string | number;
  label: string;
};

type Props = {
  value: string | number;
  onChange: (value: any) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
};

/**
 * Custom glass dropdown selector.
 * Replaces native HTML `<select>` with a premium liquid glass menu list.
 */
export function LumiGlassSelect({ value, onChange, options, placeholder, className = "" }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const clickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", clickOutside);
    return () => document.removeEventListener("mousedown", clickOutside);
  }, []);

  const activeOption = options.find((opt) => String(opt.value) === String(value));

  return (
    <div ref={ref} className={`lumi-glass-select ${isOpen ? "is-open" : ""} ${className}`}>
      <button
        type="button"
        className="lumi-glass-select__trigger"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>
          {activeOption ? activeOption.label : placeholder || "请选择"}
        </span>
        <ChevronDown size={14} className="lumi-glass-select__arrow" />
      </button>

      {isOpen && (
        <LumiGlassSurface preset="tile" lowCost className="lumi-glass-select__options-panel">
          <div className="lumi-glass-select__options-list">
            {options.map((opt) => (
              <button
                type="button"
                key={opt.value}
                className={`lumi-glass-select__option ${String(opt.value) === String(value) ? "is-selected" : ""}`}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </LumiGlassSurface>
      )}
    </div>
  );
}

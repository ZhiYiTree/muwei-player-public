import { lumiIcons, type LumiIconName } from "../../assets/lumi-icons";

export type { LumiIconName };

type Props = {
  name: LumiIconName;
  size?: number;
  className?: string;
};

export function LumiLineIcon({ name, size = 24, className = "" }: Props) {
  return (
    <img
      className={`lumi-line-icon ${className}`}
      src={lumiIcons[name]}
      alt=""
      aria-hidden="true"
      style={{ width: size, height: size }}
    />
  );
}

type Props = { label: string; options: string[]; value: string; onChange: (value: string) => void };

export function SegmentedControl({ label, options, value, onChange }: Props) {
  return <div className="field-group"><span className="field-label">{label}</span><div className="segmented" role="group" aria-label={label}>{options.map((option) => <button key={option} className={option === value ? "is-selected" : ""} onClick={() => onChange(option)}>{option}</button>)}</div></div>;
}

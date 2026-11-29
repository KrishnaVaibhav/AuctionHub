import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

/** On/off switch: an ink-outlined track with a thumb that slides across, amber when on. */
export function Toggle({
  checked,
  onChange,
  className = "",
  disabled,
  ...props
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  id?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      data-on={checked || undefined}
      onClick={() => onChange(!checked)}
      className={`switch shrink-0 ${className}`}
      {...props}
    />
  );
}

/**
 * Segmented control (a pick between a few options): a track with a solid thumb
 * that slides to the chosen option. `width` is each segment's width in px.
 * Arrow keys move the choice, as in a radio group.
 */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  width = 84,
  className = "",
  "aria-label": label,
}: {
  items: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  width?: number;
  className?: string;
  "aria-label"?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, items.findIndex((i) => i.value === value));
  const key = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + items.length) % items.length;
    onChange(items[next]!.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`seg ${className}`}
      style={{ "--seg-w": `${width}px`, "--seg-i": index } as CSSProperties}
    >
      {items.map((item, i) => (
        <button
          key={item.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          onClick={() => onChange(item.value)}
          onKeyDown={key}
          className="seg-item"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

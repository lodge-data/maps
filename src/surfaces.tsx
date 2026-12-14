import { memo, useState, useRef, type ReactNode } from "react";
/** The canvas stays mounted when a rail opens, changes sides or closes. */
export function MapLayout({
  children,
  panel,
  side = "end",
  label,
  width = 328,
}: {
  children: ReactNode;
  panel?: ReactNode;
  side?: "start" | "end";
  label: string;
  width?: number;
}) {
  const [size, setSize] = useState(Math.max(260, Math.min(500, width)));
  const drag = useRef<{ x: number; width: number } | null>(null);
  const sign = side === "start" ? 1 : -1;
  function resize(value: number) {
    setSize(Math.max(260, Math.min(500, value)));
  }
  return (
    <div className="lm-layout" data-side={side}>
      <div className="lm-stage">{children}</div>
      {panel && (
        <aside className="lm-panel" aria-label={label} style={{ width: size }}>
          <div
            className="lm-divider"
            role="separator"
            aria-label={label}
            aria-orientation="vertical"
            tabIndex={0}
            aria-valuemin={260}
            aria-valuemax={500}
            aria-valuenow={size}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                resize(size + sign * (e.key === "ArrowRight" ? 16 : -16));
              }
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = {
                x: e.clientX,
                width: e.currentTarget.parentElement!.clientWidth,
              };
            }}
            onPointerMove={(e) => {
              if (drag.current)
                resize(
                  drag.current.width + sign * (e.clientX - drag.current.x),
                );
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          />
          <div className="lm-content">{panel}</div>
        </aside>
      )}
    </div>
  );
}

export function Sections<T extends string>({
  items,
  value,
  onChange,
  label,
  renderLabel,
}: {
  renderLabel?: (item: T) => ReactNode;
  items: readonly T[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <nav className="lm-sections" aria-label={label}>
      {items.map((item) => (
        <button
          type="button"
          key={item}
          onClick={() => onChange(item)}
          aria-pressed={value === item}
        >
          {renderLabel ? renderLabel(item) : item}
        </button>
      ))}
    </nav>
  );
}

export function TimeTrack({
  start,
  end,
  at,
  onTime,
  format,
  onScrubStart,
  disabled,
  label = "Replay time",
  children,
}: {
  start: number;
  end: number;
  at: number;
  onTime: (time: number) => void;
  format: (time: number) => string;
  onScrubStart?: () => void;
  disabled?: boolean;
  label?: string;
  children?: ReactNode;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const value = Math.min(end, Math.max(start, preview ?? at));
  return (
    <div className="lm-scrub">
      {children}
      <input
        aria-label={label}
        aria-valuetext={format(value)}
        type="range"
        step="any"
        min={start}
        max={end}
        disabled={disabled || end <= start}
        value={value}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          onScrubStart?.();
          setPreview(at);
        }}
        onChange={(e) =>
          preview === null
            ? onTime(e.target.valueAsNumber)
            : setPreview(e.target.valueAsNumber)
        }
        onPointerUp={(e) => {
          setPreview(null);
          onTime(e.currentTarget.valueAsNumber);
        }}
        onPointerCancel={() => setPreview(null)}
        onLostPointerCapture={() => setPreview(null)}
      />
      {preview !== null && (
        <output className="lm-position">{format(value)}</output>
      )}
    </div>
  );
}

export function Timeline({ children }: { children: ReactNode }) {
  return <div className="lm-time">{children}</div>;
}

export type PeekValue = {
  x: number;
  y: number;
  title: string;
  detail?: ReactNode;
};
export function Peek({ value }: { value: PeekValue | null }) {
  if (!value) return null;
  return (
    <div
      className="lm-peek"
      style={{
        left: "clamp(6px," + (value.x + 14) + "px,100% - 206px)",
        top: "clamp(6px," + (value.y + 12) + "px,100% - 78px)",
      }}
    >
      <strong>{value.title}</strong>
      {value.detail && <div>{value.detail}</div>}
    </div>
  );
}

/** Counts only the events supplied by the caller within the selected range. */
export const EventDensity = memo(function EventDensity({
  times,
  start,
  end,
}: {
  times: readonly number[];
  start: number;
  end: number;
}) {
  if (!(end > start) || !times.length) return null;
  const counts = Array<number>(64).fill(0);
  let total = 0;
  for (const t of times) {
    if (!Number.isFinite(t) || t < start || t > end) continue;
    counts[Math.min(63, Math.floor((64 * (t - start)) / (end - start)))]++;
    total++;
  }
  if (!total) return null;
  const peak = Math.max(...counts);
  return (
    <div
      className="lm-density"
      role="img"
      aria-label={total + " events in selected range"}
    >
      {counts.map((n, i) => (
        <i key={i} style={{ height: n ? Math.max(2, (17 * n) / peak) : 0 }} />
      ))}
    </div>
  );
});

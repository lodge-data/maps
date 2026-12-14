import { TimeTrack } from "./surfaces.js";
export * from "./surfaces.js";
import { useEffect, useState, useRef, type ReactNode } from "react";
import type { Map as GLMap } from "maplibre-gl";
import {
  Plus,
  Minus,
  Navigation,
  Maximize,
  Box,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  X,
  Ruler,
  Pentagon,
  Check,
} from "lucide-react";
import { distance, area } from "./operations.js";
import type { Position } from "./layers.js";

export function Tool({
  name,
  children,
  onClick,
  active,
  disabled,
}: {
  name: string;
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="lm-tool"
      aria-label={name}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
      <span aria-hidden="true">{name}</span>
    </button>
  );
}

export function NavigationTools({
  map,
  onFit,
}: {
  map: GLMap;
  onFit: () => void;
}) {
  const [camera, setCamera] = useState({
    bearing: map.getBearing(),
    pitch: map.getPitch(),
  });
  useEffect(() => {
    const update = () =>
      setCamera({ bearing: map.getBearing(), pitch: map.getPitch() });
    map.on("rotate", update);
    map.on("pitch", update);
    return () => {
      map.off("rotate", update);
      map.off("pitch", update);
    };
  }, [map]);
  return (
    <div className="lm-tools">
      <Tool name="Zoom in" onClick={() => map.zoomIn()}>
        <Plus />
      </Tool>
      <Tool name="Zoom out" onClick={() => map.zoomOut()}>
        <Minus />
      </Tool>
      <Tool name="Reset north" onClick={() => map.resetNorth()}>
        <Navigation
          style={{ transform: "rotate(" + (-45 - camera.bearing) + "deg)" }}
        />
      </Tool>
      <Tool
        name="Tilt map"
        active={camera.pitch > 0}
        onClick={() => map.easeTo({ pitch: camera.pitch > 0 ? 0 : 52 })}
      >
        <Box />
      </Tool>
      <Tool name="Fit data" onClick={onFit}>
        <Maximize />
      </Tool>
    </div>
  );
}

export type Sketch = {
  mode: "distance" | "area";
  points: Position[];
  complete: boolean;
};
export function DrawingTools({
  value,
  onChange,
}: {
  value: Sketch | null;
  onChange: (value: Sketch | null) => void;
}) {
  const points = value?.points ?? [];
  const polygon = value?.mode === "area";
  const metres = points.reduce(
    (s, p, i) => (i ? s + distance(points[i - 1], p) : 0),
    0,
  );
  const size = area(points);
  const reading = polygon
    ? size < 1e6
      ? Math.round(size) + " m²"
      : (size / 1e6).toFixed(2) + " km²"
    : metres < 1000
      ? Math.round(metres) + " m"
      : (metres / 1000).toFixed(2) + " km";
  const minimum = polygon ? 3 : 2;
  return (
    <div className="lm-tools">
      {(["distance", "area"] as const).map((mode) => (
        <Tool
          key={mode}
          name={mode === "distance" ? "Measure distance" : "Draw selection"}
          active={value?.mode === mode}
          onClick={() =>
            onChange(
              value?.mode === mode
                ? null
                : { mode, points: [], complete: false },
            )
          }
        >
          {mode === "distance" ? <Ruler /> : <Pentagon />}
        </Tool>
      ))}
      {value && (
        <>
          <div className="lm-reading">
            {points.length < minimum ? "Click map to add points" : reading}
          </div>
          {!value.complete && (
            <>
              <Tool
                name="Undo point"
                disabled={!points.length}
                onClick={() =>
                  onChange({ ...value, points: points.slice(0, -1) })
                }
              >
                <Undo2 />
              </Tool>
              <Tool
                name="Finish drawing"
                disabled={points.length < minimum}
                onClick={() => onChange({ ...value, complete: true })}
              >
                <Check />
              </Tool>
            </>
          )}
          <Tool name="Clear drawing" onClick={() => onChange(null)}>
            <X />
          </Tool>
        </>
      )}
    </div>
  );
}

export function Playback({
  start,
  end,
  at,
  onTime,
  format,
  children,
}: {
  start: number;
  end: number;
  at: number;
  onTime: (at: number) => void;
  format: (n: number) => string;
  children?: ReactNode;
}) {
  const [speed, setSpeed] = useState(8);
  const [playing, setPlaying] = useState(true);
  const clock = useRef(at);
  useEffect(() => {
    clock.current = at;
  }, [at]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      handle = 0;
    const tick = (now: number) => {
      if (now - last >= 50) {
        clock.current = Math.min(
          end,
          clock.current + ((now - last) * speed) / 1000,
        );
        last = now;
        onTime(clock.current);
        if (clock.current >= end) {
          setPlaying(false);
          return;
        }
      }
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [end, playing, speed, onTime]);
  function seek(t: number) {
    clock.current = t;
    onTime(t);
  }
  return (
    <div className="lm-play">
      <Tool
        name={playing ? "Pause" : "Play"}
        onClick={() => {
          if (at >= end) seek(start);
          setPlaying(!playing);
        }}
      >
        {playing ? <Pause /> : <Play />}
      </Tool>
      <Tool name="Restart" onClick={() => seek(start)}>
        <RotateCcw />
      </Tool>
      <time>{format(at)}</time>
      <TimeTrack
        onScrubStart={() => setPlaying(false)}
        start={start}
        end={end}
        at={at}
        format={format}
        onTime={(t) => {
          setPlaying(false);
          seek(t);
        }}
      >
        {children}
      </TimeTrack>
      <select
        aria-label="Playback speed"
        value={speed}
        onChange={(e) => setSpeed(Number(e.target.value))}
      >
        {[1, 4, 8, 16, 32, 64].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
    </div>
  );
}

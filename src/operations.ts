import { TextLayer, ScatterplotLayer } from "@deck.gl/layers";
import { HeatmapLayer } from "@deck.gl/aggregation-layers";
import type { Color } from "@deck.gl/core";
import { positionAt, type Position } from "./layers.js";

const rad = Math.PI / 180;
const earth = 6371008.8;
export function distance(a: Position, b: Position) {
  const h =
    Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) *
      Math.cos(b[1] * rad) *
      Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 2 * earth * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function area(ring: Position[]) {
  if (ring.length < 3) return 0;
  return (
    (Math.abs(
      ring.reduce((sum, a, i) => {
        const b = ring[(i + 1) % ring.length];
        return (
          sum +
          (((b[0] - a[0] + 540) % 360) - 180) *
            rad *
            (Math.sin(a[1] * rad) + Math.sin(b[1] * rad))
        );
      }, 0),
    ) *
      earth ** 2) /
    2
  );
}
export function contains(ring: Position[], p: Position) {
  if (ring.length < 3) return false;
  const wrap = (d: number) => ((d + 540) % 360) - 180;
  let inside = false;
  let a = ring[ring.length - 1];
  let ax = wrap(a[0] - p[0]);
  for (const b of ring) {
    const bx = ax + wrap(b[0] - a[0]);
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      0 < ax + ((bx - ax) * (p[1] - a[1])) / (b[1] - a[1])
    )
      inside = !inside;
    a = b;
    ax = bx;
  }
  return inside;
}

/** Apportion one supplied travel interval by distance along its supplied geometry. */
export function timedPath(path: Position[], start: number, end: number) {
  if (
    path.length < 2 ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start
  )
    throw new RangeError("Provide a path and increasing times");
  const times = [0];
  for (let i = 1; i < path.length; i++)
    times.push(times[i - 1] + distance(path[i - 1], path[i]));
  const length = times[times.length - 1];
  if (!Number.isFinite(length) || length === 0)
    throw new RangeError("Invalid route length");
  return {
    path,
    times: times.map((d) => start + (d / length) * (end - start)),
  };
}

export function sample(
  track: ReturnType<typeof timedPath>,
  at: number,
  tail: number,
) {
  const { path, times } = track;
  const position = positionAt(path, times, at);
  if (!position) return null;
  if (!Number.isFinite(tail) || tail < 0)
    throw new RangeError("Invalid trail duration");
  const first = Math.max(times[0], at - tail);
  const trail = [positionAt(path, times, first)!];
  let i = 1,
    hi = times.length - 1;
  while (i < hi) {
    const mid = (i + hi) >>> 1;
    if (times[mid] <= first) i = mid + 1;
    else hi = mid;
  }
  for (; i < times.length - 1 && times[i] <= at; i++)
    if (times[i] < at) trail.push(path[i]);
  trail.push(position);
  const a = path[i - 1],
    b = path[i];
  const heading =
    Math.atan2(
      (((b[0] - a[0] + 540) % 360) - 180) * Math.cos(a[1] * rad),
      b[1] - a[1],
    ) / rad;
  return { position, heading, trail };
}

interface Point {
  position: Position;
}
export function density<T extends Point>(
  id: string,
  data: T[],
  radiusPixels = 32,
) {
  return new HeatmapLayer<T>({
    id,
    data,
    getPosition: (d) => d.position,
    radiusPixels,
    threshold: 0.08,
  });
}
export function labels<T extends Point>(
  id: string,
  data: T[],
  text: (row: T) => string,
  color: Color,
  halo: Color,
  size = 12,
  offset: [number, number] = [0, -18],
) {
  return new TextLayer<T>({
    id,
    data,
    getPosition: (d) => d.position,
    getText: text,
    getSize: size,
    getColor: color,
    fontFamily: "system-ui",
    fontWeight: 600,
    fontSettings: { sdf: true },
    characterSet: "auto",
    outlineWidth: 3,
    outlineColor: halo,
    getPixelOffset: offset,
    updateTriggers: { getText: text },
  });
}
export function fleet<T extends Point & { heading: number }>(
  id: string,
  data: T[],
  color: (d: T) => Color,
  bearing = 0,
) {
  return [
    new ScatterplotLayer<T>({
      id,
      data,
      getPosition: (d) => d.position,
      billboard: true,
      getRadius: 9,
      radiusUnits: "pixels",
      stroked: true,
      getLineColor: [255, 255, 255, 220],
      lineWidthUnits: "pixels",
      getLineWidth: 1.6,
      getFillColor: color,
      pickable: true,
      updateTriggers: { getFillColor: color },
    }),
    new TextLayer<T>({
      id: id + "-direction",
      data,
      getPosition: (d) => d.position,
      getText: () => "▲",
      getSize: 10,
      characterSet: ["▲"],
      getAngle: (d) => bearing - d.heading,
      getColor: [255, 255, 255],
      updateTriggers: { getAngle: bearing },
    }),
  ];
}

export function clusters<T extends Point>(
  data: T[],
  project: (p: Position) => { x: number; y: number },
  pixels = 42,
) {
  if (!(pixels > 0) || !Number.isFinite(pixels))
    throw new RangeError("Cluster spacing must be positive");
  const bins = new Map<string, T[]>();
  for (const row of data) {
    const { x, y } = project(row.position);
    const key = Math.floor(x / pixels) + "," + Math.floor(y / pixels);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key)!.push(row);
  }
  return Array.from(bins.values(), (members) => ({
    position: members[0].position,
    members,
  }));
}

/** Keep labels in priority order. A rejected label never removes the underlying point. */
export function visibleLabels<T extends Point>(
  data: T[],
  project: (p: Position) => { x: number; y: number },
  text: (row: T) => string,
  size = 12,
) {
  if (!(size > 0) || !Number.isFinite(size))
    throw new RangeError("Invalid font size");
  const cell = size + 6;
  const used = new Set<string>();
  return data.filter((row) => {
    const { x, y } = project(row.position);
    if (
      !Number.isSafeInteger(Math.floor(x)) ||
      !Number.isSafeInteger(Math.floor(y))
    )
      return false;
    const half = (text(row).length * size * 0.65 + 8) / 2;
    const keys: string[] = [];
    for (
      let i = Math.floor((x - half) / cell);
      i <= Math.floor((x + half) / cell);
      i++
    ) {
      const j = Math.floor(y / cell);
      keys.push(i + "," + j, i + "," + (j + 1));
    }
    if (keys.some((k) => used.has(k))) return false;
    keys.forEach((k) => used.add(k));
    return true;
  });
}

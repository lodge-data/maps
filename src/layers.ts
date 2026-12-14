import { COORDINATE_SYSTEM, type Color, type LayerProps } from "@deck.gl/core";
import { PathLayer, PolygonLayer, ScatterplotLayer } from "@deck.gl/layers";

export type Position = [number, number] | [number, number, number];

interface Marks<T> {
  id: string;
  data: readonly T[];
  color?: Color | ((row: T) => Color);
  pickable?: boolean;
  modelMatrix?: LayerProps["modelMatrix"];
  parameters?: LayerProps["parameters"];
}

const ink: Color = [24, 109, 203, 240];

function common<T>({
  id,
  data,
  color,
  pickable = true,
  modelMatrix,
  parameters,
}: Marks<T>) {
  return {
    id,
    data,
    pickable,
    modelMatrix,
    parameters,
    coordinateSystem: COORDINATE_SYSTEM.LNGLAT,
    updateTriggers: { getColor: color, getFillColor: color },
  };
}

export function assets<T extends { position: Position }>(
  options: Marks<T> & { radius?: number; outline?: Color },
): ScatterplotLayer<T> {
  const radius = options.radius ?? 5;
  return new ScatterplotLayer<T>({
    ...common(options),
    getPosition: (row) => row.position,
    getFillColor: options.color ?? ink,
    getRadius: radius,
    radiusMinPixels: radius,
    radiusUnits: "pixels",
    stroked: Boolean(options.outline),
    getLineColor: options.outline ?? [255, 255, 255],
    lineWidthUnits: "pixels",
    getLineWidth: 1.5,
  });
}

export function routes<T extends { path: Position[] }>(
  options: Marks<T> & { width?: number },
): PathLayer<T> {
  const width = options.width ?? 3;
  return new PathLayer<T>({
    ...common(options),
    getPath: (row) => row.path,
    getColor: options.color ?? ink,
    getWidth: width,
    widthMinPixels: width,
    widthUnits: "pixels",
    capRounded: true,
    jointRounded: true,
  });
}

export function zones<T extends { polygon: Position[] | Position[][] }>(
  options: Marks<T> & { outline?: Color },
): PolygonLayer<T> {
  return new PolygonLayer<T>({
    ...common(options),
    getPolygon: (row) => row.polygon,
    getFillColor: options.color ?? [24, 109, 203, 36],
    getLineColor: options.outline ?? ink,
    lineWidthUnits: "pixels",
    getLineWidth: 1,
  });
}

/** Sample an explicitly timed path. Times must be ordered and use the same unit as at. */
export function positionAt(
  path: readonly Position[],
  times: readonly number[],
  at: number,
): Position | null {
  let left = 0;
  let right = times.length - 1;
  if (
    !Number.isFinite(at) ||
    !path.length ||
    times.length !== path.length ||
    at < times[0] ||
    at > times[right]
  )
    return null;
  while (right - left > 1) {
    const mid = Math.floor((left + right) / 2);
    if (times[mid] <= at) left = mid;
    else right = mid;
  }
  const start = path[left],
    end = path[right];
  if (at === times[right]) return [...end];
  if (at === times[left]) return [...start];
  const fraction = (at - times[left]) / (times[right] - times[left]);
  if (!(fraction >= 0 && fraction <= 1)) return null;
  let dx = end[0] - start[0];
  if (Math.abs(dx) > 180) dx -= Math.sign(dx) * 360;
  let lon = start[0] + dx * fraction;
  if (Math.abs(lon) > 180) lon -= Math.sign(lon) * 360;
  const lat = start[1] + (end[1] - start[1]) * fraction;
  return start.length === 3 && end.length === 3
    ? [lon, lat, start[2] + (end[2] - start[2]) * fraction]
    : [lon, lat];
}

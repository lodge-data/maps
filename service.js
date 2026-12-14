import data from "./replay.json" with { type: "json" };
import { timedPath, sample } from "./src/operations.ts";

export const { start, end, paths, stations } = data;
export const lines = {
  Red: [245, 81, 91],
  Orange: [242, 144, 44],
  Blue: [47, 151, 251],
  Green: [23, 180, 129],
};
export const runs = data.runs.map((run) => ({
  ...run,
  group: run.line.split("-")[0],
  segments: run.segments.map((s) => ({
    ...s,
    track: timedPath(paths[run.shape].slice(s.lo, s.hi + 1), s.leave, s.arrive),
  })),
}));
export const rails = Object.entries(paths).map(([shape, path]) => ({
  shape,
  path,
  group: runs.find((r) => r.shape === shape).group,
}));
export const clock = (t) =>
  [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t) % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export function status(run, t) {
  const s = run.segments.find((item) => item.at <= t && t < item.arrive);
  if (!s) return null;
  const { position, trail, heading } = sample(
    s.track,
    Math.max(t, s.leave),
    40,
  );
  return {
    ...run,
    position,
    heading,
    path: trail,
    stop: stations[s.fromId][0],
    next: stations[s.toId][0],
    delay: s.at - s.scheduled,
    segment: s,
    stopped: t < s.leave,
  };
}
export function delays(t) {
  let total = 0;
  for (const r of runs) {
    const s = r.segments.find((x) => x.at <= t && t < x.arrive);
    if (s && s.at - s.scheduled >= 180) total++;
  }
  return total;
}

export const railColor = (row) => lines[row.group];
export const gap = (d) =>
  d >= 60
    ? "+" + Math.floor(d / 60) + " min"
    : d <= -60
      ? Math.floor(-d / 60) + " min early"
      : "On time";

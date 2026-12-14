import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { assets, routes, zones, positionAt } from "./dist/layers.js";

test("observations stay discrete and preserve selection identity", () => {
  const data = [{ position: [1, 2] }, { position: [3, 4] }];
  const points = assets({ id: "fixes", data });
  assert.equal(points.props.data, data);
  assert.equal(points.props.getPosition(data[1]), data[1].position);
  assert.equal(points.props.pickable, true);
  assert.equal(points.props.getPath, undefined);
});

test("supplied paths and polygon rings retain original vertices", () => {
  const path = [
    [1, 2],
    [3, 4],
    [5, 6],
  ];
  const lines = routes({
    id: "paths",
    data: [{ path }],
    width: 4,
    pickable: false,
  });
  assert.equal(lines.props.getPath({ path }), path);
  assert.equal(lines.props.widthMinPixels, 4);
  assert.equal(lines.props.pickable, false);
  const polygon = [
    [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
    ],
    [
      [1, 1],
      [1, 2],
      [2, 1],
      [1, 1],
    ],
  ];
  const area = zones({ id: "areas", data: [{ polygon }] });
  assert.equal(area.props.getPolygon({ polygon }), polygon);
});

test("playback respects timing, elevation, gaps outside the route and date line", () => {
  const path = [
    [179, 0, 2],
    [-179, 2, 4],
    [-178, 2, 4],
  ];
  const at = (t) => positionAt(path, [1, 3, 10], t);
  assert.deepEqual(at(2), [180, 1, 3]);
  assert.deepEqual(at(3), path[1]);
  assert.deepEqual(at(10), path[2]);
  for (const t of [0, 11, NaN]) assert.equal(at(t), null);
  assert.equal(positionAt(path, [1], 1), null);
  assert.deepEqual(positionAt(path, [1, 3, 3], 3), path[2]);
  assert.deepEqual(positionAt([path[0]], [1], 1), path[0]);
});

test("package contains only the declared modules, types and documentation", () => {
  const [pack] = JSON.parse(
    execFileSync("npm", ["pack", "--ignore-scripts", "--dry-run", "--json"], {
      encoding: "utf8",
    }),
  );
  assert.deepEqual(pack.files.map((f) => f.path).sort(), [
    "LICENSE",
    "README.md",
    "controls.css",
    "dist/cartography.d.ts",
    "dist/cartography.js",
    "dist/controls.d.ts",
    "dist/controls.js",
    "dist/index.d.ts",
    "dist/index.js",
    "dist/layers.d.ts",
    "dist/layers.js",
    "dist/operations.d.ts",
    "dist/operations.js",
    "dist/surfaces.d.ts",
    "dist/surfaces.js",
    "package.json",
  ]);
  for (const file of pack.files) {
    const text = readFileSync(file.path, "utf8");
    if (file.path.startsWith("dist/")) {
      for (const [, name] of text.matchAll(
        /(?:from |import\()["']([^"']+)["']/g,
      )) {
        assert.ok(
          [
            "./layers.js",
            "./operations.js",
            "./surfaces.js",
            "./cartography.js",
            "lucide-react",
            "@deck.gl/aggregation-layers",
            "@deck.gl/core",
            "@deck.gl/mapbox",
            "@deck.gl/layers",
            "maplibre-gl",
            "react",
            "react/jsx-runtime",
          ].includes(name),
          name,
        );
      }
    }
    assert.doesNotMatch(text, /\/Users\/|@\/|\.\.\/|\/api\/|sourceMappingURL/i);
  }
});

import {
  area,
  contains,
  distance,
  timedPath,
  sample,
  clusters,
  fleet,
  visibleLabels,
} from "./dist/operations.js";
import { basemap, cartography } from "./dist/cartography.js";

test("timing follows path lengths, preserves corners, and does not invent travel", () => {
  const track = timedPath(
    [
      [0, 0],
      [0, 1],
      [0, 3],
    ],
    100,
    130,
  );
  assert.equal(track.times[1], 110);
  assert.deepEqual(sample(track, 120, 15).trail, [
    [0, 0.5],
    [0, 1],
    [0, 2],
  ]);
  assert.equal(sample(track, 99, 15), null);
  assert.equal(sample(track, 131, 15), null);
  assert.throws(() =>
    timedPath(
      [
        [1, 1],
        [1, 1],
      ],
      1,
      2,
    ),
  );
  assert.throws(() =>
    timedPath(
      [
        [1, 1],
        [2, 2],
      ],
      2,
      1,
    ),
  );
  assert.equal(
    sample(
      timedPath(
        [
          [179, 0],
          [-179, 0],
        ],
        0,
        10,
      ),
      5,
      1,
    ).heading,
    90,
  );
});

test("measurement and selection use the same geographic coordinates", () => {
  const ring = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  assert.equal(contains(ring, [0.5, 0.5]), true);
  assert.equal(contains(ring, [0.5, 1.1]), false);
  assert.ok(Math.abs(distance(ring[0], ring[1]) - 111195) < 1);
  assert.ok(Math.abs(area(ring) / 1e6 - 12364) < 2);
  assert.equal(area(ring), area([...ring].reverse()));
});

test("clusters retain each source row and markers rotate with the camera", () => {
  const data = [0, 1, 3].map((n) => ({ position: [n, 1], heading: 90 }));
  const groups = clusters(data, ([x, y]) => ({ x, y }), 2);
  assert.deepEqual(
    groups.map((g) => g.members.length),
    [2, 1],
  );
  assert.equal(groups[0].members[1], data[1]);
  const [, arrows] = fleet("test", data, () => [255, 255, 255], 25);
  assert.equal(arrows.props.getAngle(data[0]), -65);
});

test("cartography can reuse a private vector source without network references", () => {
  for (const name of ["canvas", "carbon", "atlas"]) {
    const layers = cartography(name, "local", {
      labels: false,
      buildings: true,
    });
    assert.ok(layers.some((l) => l.type === "fill-extrusion"));
    assert.ok(!layers.some((l) => l.type === "symbol"));
    assert.ok(layers.every((l) => !l.source || l.source === "local"));
    assert.doesNotMatch(JSON.stringify(layers), /https?:/);
    assert.equal(basemap(name).version, 8);
  }
});

test("coincident labels retain the highest priority mark and preserve all source rows", () => {
  const data = [0, 2, 100].map((x) => ({ position: [x, 0], name: "Depot" }));
  const result = visibleLabels(
    data,
    ([x, y]) => ({ x, y }),
    (r) => r.name,
  );
  assert.deepEqual(result, [data[0], data[2]]);
  assert.equal(data.length, 3);
});

import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  MapLayout,
  Sections,
  TimeTrack,
  EventDensity,
  Peek,
} from "./dist/controls.js";

test("host content stays separate from the canvas and uses accessible controls", () => {
  for (const side of ["start", "end"]) {
    const html = render(
      h(
        MapLayout,
        {
          side,
          label: "Details",
          panel: h(Sections, {
            label: "Views",
            items: ["one", "two"],
            value: "two",
            renderLabel: (id) => id.toUpperCase(),
          }),
        },
        "canvas",
      ),
    );
    assert.match(html, new RegExp('data-side="' + side + '"'));
    assert.match(html, /aria-pressed="true">TWO/);
    assert.match(html, /role="separator"/);
  }
  assert.doesNotMatch(
    render(h(MapLayout, { label: "Details" }, "canvas")),
    /<aside/,
  );
  assert.match(
    render(h(Peek, { value: { title: "<script>", x: 0, y: 0 } })),
    /&lt;script&gt;/,
  );
});
test("timeline bounds and density use only supplied in-range events", () => {
  assert.match(
    render(h(TimeTrack, { start: 1, end: 1, at: 3, format: String })),
    /disabled=""/,
  );
  assert.match(
    render(
      h(EventDensity, { start: 1, end: 2, times: [0, 1, 1.5, 2, NaN, 3] }),
    ),
    /3 events/,
  );
  assert.equal(render(h(EventDensity, { start: 1, end: 2, times: [3] })), "");
});

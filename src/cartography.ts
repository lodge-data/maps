import type { StyleSpecification, LayerSpecification } from "maplibre-gl";

const themes = {
  carbon: [
    "#202734",
    "#11202c",
    "#223833",
    "#2a3443",
    "#343f50",
    "#485466",
    "#8b9aa9",
    "#c2ced9",
  ],
  canvas: [
    "#f4f2ed",
    "#c4dce6",
    "#dde7d9",
    "#eae6de",
    "#fffefa",
    "#ffffff",
    "#82868a",
    "#454f59",
  ],
  atlas: [
    "#ece7dc",
    "#91c4d7",
    "#bed7b2",
    "#dfd9cf",
    "#fffaf1",
    "#fff2be",
    "#787971",
    "#344345",
  ],
} as const;
export type Theme = keyof typeof themes;

export function cartography(
  theme: Theme,
  source: string,
  { labels = true, buildings = false } = {},
): LayerSpecification[] {
  const [land, water, park, block, street, highway, muted, ink] = themes[theme];

  const layers: LayerSpecification[] = [
    { id: "land", type: "background", paint: { "background-color": land } },
    {
      id: "parks",
      source,
      "source-layer": "park",
      type: "fill",
      paint: { "fill-color": park },
    },
    {
      id: "woods",
      source,
      "source-layer": "landcover",
      type: "fill",
      filter: ["in", "class", "wood", "grass"],
      paint: { "fill-color": park },
    },
    {
      id: "water",
      source,
      "source-layer": "water",
      type: "fill",
      paint: { "fill-color": water },
    },
    {
      id: "streams",
      source,
      "source-layer": "waterway",
      type: "line",
      paint: { "line-color": water, "line-width": 2 },
    },
    {
      id: "footprints",
      source,
      "source-layer": "building",
      type: "fill",
      minzoom: 13,
      paint: { "fill-color": block },
    },
    {
      id: "streets",
      source,
      "source-layer": "transportation",
      type: "line",
      minzoom: 10,
      filter: [
        "in",
        "class",
        "minor",
        "service",
        "tertiary",
        "secondary",
        "primary",
      ],
      paint: {
        "line-color": street,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          10,
          0.45,
          14,
          1.8,
          18,
          14,
        ],
      },
    },
    {
      id: "highways",
      source,
      "source-layer": "transportation",
      type: "line",
      filter: ["in", "class", "motorway", "trunk"],
      paint: {
        "line-color": highway,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          6,
          0.4,
          13,
          2,
          18,
          12,
        ],
      },
    },
    {
      id: "borders",
      source,
      "source-layer": "boundary",
      type: "line",
      filter: ["<=", "admin_level", 4],
      paint: {
        "line-color": muted,
        "line-opacity": 0.45,
        "line-dasharray": [3, 2],
      },
    },
  ];
  if (buildings)
    layers.push({
      id: "buildings",
      source,
      "source-layer": "building",
      type: "fill-extrusion",
      minzoom: 13,
      filter: ["has", "render_height"],
      paint: {
        "fill-extrusion-height": ["get", "render_height"],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-color": block,
        "fill-extrusion-opacity": 0.85,
      },
    });
  if (labels) {
    const text: import("maplibre-gl").SymbolLayerSpecification["layout"] = {
      "text-field": ["coalesce", ["get", "name_en"], ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
    };
    layers.push(
      {
        id: "street-names",
        source,
        "source-layer": "transportation_name",
        minzoom: 14,
        type: "symbol",
        layout: {
          ...text,
          "symbol-placement": "line",
          "text-size": 11,
          "symbol-spacing": 320,
        },
        paint: {
          "text-color": muted,
          "text-halo-color": land,
          "text-halo-width": 1,
        },
      },
      {
        id: "places",
        source,
        "source-layer": "place",
        type: "symbol",
        filter: [
          "step",
          ["zoom"],
          ["==", ["get", "class"], "country"],
          4,
          ["in", ["get", "class"], ["literal", ["state", "city"]]],
          8,
          ["in", ["get", "class"], ["literal", ["city", "town"]]],
          11,
          true,
        ],
        layout: {
          ...text,
          "text-letter-spacing": 0.08,
          "text-padding": 12,
          "text-size": ["match", ["get", "class"], "city", 15, "town", 13, 11],
          "symbol-sort-key": ["coalesce", ["get", "rank"], 20],
        },
        paint: {
          "text-color": ink,
          "text-halo-color": land,
          "text-halo-width": 1.6,
        },
      },
    );
  }
  return layers;
}

export function basemap(
  theme: Theme,
  options?: Parameters<typeof cartography>[2],
): StyleSpecification {
  const layers = cartography(theme, "world", options);
  return {
    version: 8,
    sources: {
      world: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
    },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    layers,
  };
}

# Lodge Maps

Build interactive maps in React with **MapLibre** and **deck.gl**. Plot moving objects, inspect a route and replay a day of activity. You control the data, the clock and where the controls go.

**[Explore Boston rail][replay]** · [Quick start](#quick-start) · [Layer guide](#compose-a-map) · [Releases](https://github.com/lodge-data/maps/releases) · [MIT](LICENSE)

[![Boston rail in Carbon with color-coded routes, delayed trains and a 90-minute timeline](docs/boston.png)][replay]

[replay]: https://lodgeplatform.com/a/exapp_1f69276a9ab4911ddf00c1a19a0796af49f49b4110ada857

### One morning in Boston

The [published Lodge app][replay] replays service from **7:30 to 9:00 a.m. ET on December 9, 2026**. Pick a train to compare its last arrival with the schedule. Choose **Follow train**, then drag the timeline to see where it went. Positions between recorded station events are estimates along the tracks.

The Lodge app loads 284 recorded train runs and a Boston basemap from its own project. Building detail is limited to downtown. The [local example](#run-locally) streams vector tiles through MapLibre.

| Canvas · Count nearby trains | Atlas · See where trains concentrate |
| --- | --- |
| [![Clusters with membership counts on the Canvas basemap](docs/canvas.png)](docs/canvas.png) | [![Train density across downtown Boston on the Atlas basemap](docs/atlas.png)](docs/atlas.png) |

Switch between **Trains**, **Clusters** and **Density** in **Layers**. Draw a polygon to narrow the train list to an area. [See the data sources and matching rules](#replay-data).

## Quick start

Install the versioned package from [GitHub Releases](https://github.com/lodge-data/maps/releases). npm resolves the React, MapLibre, deck.gl and Lucide peer dependencies.

```sh
npm install https://github.com/lodge-data/maps/releases/download/v0.1.0/lodge-labs-maps-0.1.0.tgz
```

With Vite, configure MapLibre’s worker once in your entry point. The map fills its parent, which must have a height.

```tsx
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { Map } from "@lodge-labs/maps";
import { assets, type Position } from "@lodge-labs/maps/layers";

setWorkerUrl(workerUrl);
const stops: { name: string; position: Position }[] = [
  { name: "Waterloo", position: [-0.1139, 51.5031] },
];

export function Stations() {
  return (
    <Map
      style={{ height: 420 }}
      initialCamera={{ center: [-0.1139, 51.5031], zoom: 13 }}
      basemap="canvas"
      layers={[assets({ id: "stops", data: stops })]}
      onSelect={({ object }) => console.log(object?.name)}
      onError={console.error}
    />
  );
}
```

The presets request tiles, styles and fonts from OpenFreeMap. Tile requests reveal the visible area. The component does not upload your layer data. You can also pass a trusted MapLibre style and host your own tiles. Preserve your providers’ attribution.

## Compose a map

- Pass layers in drawing order with distinct IDs. Reuse unchanged data arrays and replace them when records change. A color can be an RGB or RGBA byte tuple or a function of a row. Replace that function when its inputs change.
- `assets` reads a `position` in longitude, latitude and optional elevation in meters. Set `radius` in pixels and an optional `outline`.
- `routes` reads a `path` of vertices in order. Set `width` in pixels. Supply real route geometry separately from isolated observations.
- `zones` reads a `polygon` ring or an array of rings with the exterior first and holes after it.
- `positionAt(path, times, at)` interpolates along an explicitly timed route. Supply one ordered finite time per vertex in the same units as the playhead. It returns null outside the time range. Use separate paths for gaps.
- Pass additional deck.gl layers directly. Use the `/layers` export for an existing deck.gl view.
- `onReady` receives the MapLibre map for camera commands. Change `basemap` without remounting. Set `navigation` to a corner such as `bottom-left` or to `false` for external controls.

## Operations

Import these helpers from `@lodge-labs/maps/operations`. Use `fleet`, `density` and `labels` as layers. The other functions return data for your application.

- `fleet(id, rows, color, bearing)` draws directional markers. Give each row a position and heading in degrees clockwise from north. Use immutable snapshots to replace positions from a live feed. Keep your stable record key on the row for picking.
- `timedPath(path, start, end)` distributes elapsed time along one known segment by distance. `sample(track, at, tail)` returns the interpolated position, heading and trailing geometry. Represent stops explicitly and omit segments with missing times.
- `clusters(rows, project, spacing)` returns screen bins with their original members. Recompute when the camera moves. `density(id, rows, radius)` returns a GPU heatmap. `labels(id, rows, text, color, halo)` draws text above points.
- `distance` and `area` use a spherical Earth and return meters and square meters. Use `contains(ring, position)` for local polygon selections.

Import `NavigationTools`, `DrawingTools`, `Playback` and `Tool` from `@lodge-labs/maps/controls` and load `@lodge-labs/maps/controls.css`. Position them anywhere outside the map canvas. Pass the map from `onReady` to NavigationTools, and your own fit callback. DrawingTools takes a controlled sketch. Append the clicked coordinates in `onSelect` while the sketch is incomplete. Playback takes start, end and current times in seconds, an onTime callback and a format function. Style controls with --map-panel, --map-line, --map-ink and --map-accent.

Use `basemap("carbon", { buildings: true, labels: false })` from `@lodge-labs/maps/cartography` for extruded buildings and a quiet background. For self-hosted OpenMapTiles, `cartography(theme, sourceName)` returns just the drawing instructions. Supply your own glyphs and attribution. A complete MapLibre style can also supply imagery.

## Compose the workspace

[![The selected Red Line train at Wollaston with scheduled and actual arrival times](docs/inspect.png)](docs/inspect.png)

In the example, [demo.jsx](demo.jsx) owns the clock and selection. [Trains.jsx](Trains.jsx) renders the inspector and [service.js](service.js) computes positions along the tracks. Selecting another train changes the panel without replacing the map.

Import the controls stylesheet once. The map, panel and playback controls can
be used independently. Give the parent a definite height. Keep the same map
child mounted when changing the selection.

```tsx
import { MapLayout, Timeline, TimeTrack } from "@lodge-labs/maps/controls";
import "@lodge-labs/maps/controls.css";

<MapLayout side="start" label="Details" panel={selection && details}>
  {map}
  <div style={{ position: "absolute", inset: "auto 12px 32px" }}>
    <Timeline>
      <TimeTrack start={start} end={end} at={at} onTime={seek} format={formatTime} />
    </Timeline>
  </div>
</MapLayout>
```

The panel resizes by drag or arrow key and docks below a narrow canvas.
Sections accepts a renderLabel function for localized names. TimeTrack
previews a drag locally and commits once on release. Keyboard changes commit
immediately. EventDensity accepts timestamps in the same units as the track.
The host supplies the clock, formatting, selection, permitted data and actions.
Use Peek for a short pointer hint and the panel for interactive detail.

For trusted hosts integrating a custom MapLibre subclass, createMap receives
the initial map options. onMount can return a cleanup function. These and
overlayOptions are mount-time inputs. Keep tile credentials, authorization
and application-specific data adapters outside the package.

## Run locally

Use Node 22.13 or newer, npm and a browser with WebGL2. The replay is bundled. The basemap needs internet access.

```sh
git clone https://github.com/lodge-data/maps.git
cd maps
npm ci
npm run demo
```

Run `npm test` for the library and package checks, `npm run build:demo` for a production build or `npm pack` for a local tarball.

## Replay data

The demo covers 07:30–09:00 Eastern on December 9, 2026. It uses [MBTA LAMP station events](https://performancedata.mbta.com/lamp/subway-on-time-performance-v1/2026-12-09-subway-on-time-performance-v1.parquet) and [MBTA GTFS](https://cdn.mbta.com/MBTA_GTFS.zip) Winter 2027 version D published December 11. The schedule URL rotates. To reproduce the included snapshot, use the exact archived files identified in prepare.py as data.parquet and feed.zip, then run `uv run --with duckdb python prepare.py`. The demo data and preparation script are excluded from the npm package.

The replay includes Red, Orange, Blue and the four Green branches. It omits intervals without a matched trip, valid movement times, ordered geometry or endpoints within 150 meters of a shape vertex. Intervals over 20 minutes are excluded. Between stations, movement is an estimate along the track. Delay uses the most recent observed station arrival against its scheduled time. Filtered trains remain part of the network totals. The counts describe matched service only.

## License and data

Lodge Maps source code is available under the [MIT License](LICENSE).
MassDOT provides the transit data in `replay.json` under the
[MassDOT Developers License Agreement](https://www.mass.gov/doc/developers-license-agreement-11132009/download).
The example is an independent historical visualization. The replay is excluded from the installable package.
Map data, tiles and fonts remain subject to their providers’ terms.

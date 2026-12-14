import React, { StrictMode, useState, useMemo, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { Layers, PanelLeft } from "lucide-react";
import { Trains } from "./Trains.jsx";
import { Map } from "./src/index.tsx";
import { assets, routes, zones } from "./src/layers.ts";
import {
  fleet,
  visibleLabels,
  labels,
  clusters,
  density,
  contains,
} from "./src/operations.ts";
import { basemap } from "./src/cartography.ts";
import {
  NavigationTools,
  DrawingTools,
  Tool,
  Playback,
} from "./src/controls.tsx";
import {
  runs,
  gap,
  railColor,
  rails,
  start,
  end,
  clock,
  stations,
  delays,
  status,
} from "./service.js";
import "./controls.css";
import "./demo.css";

setWorkerUrl(workerUrl);
const initialCamera = { center: [-71.076, 42.353], zoom: 12 };
const counts = Array.from({ length: 90 }, (_, i) => delays(start + i * 60));
const maxCount = Math.max(...counts);

const text = (row) => row.name;
const number = (row) => row.label;
const count = (row) => String(row.members.length);
const white = [249, 251, 255],
  black = [17, 24, 33];
function Operations() {
  const [at, setAt] = useState(28800);
  const [map, setMap] = useState(null);
  const [theme, setTheme] = useState("carbon");
  const [mode, setMode] = useState("Trains");
  const [options, setOptions] = useState({
    Tracks: true,
    Stations: true,
    Trails: true,
    "Train numbers": false,
    "Place names": true,
    "3D buildings": false,
  });
  const [active, setActive] = useState(null);
  const [follow, setFollow] = useState(false);
  const [group, setGroup] = useState(null);
  const [late, setLate] = useState(false);
  const [query, setQuery] = useState("");
  const [sketch, setSketch] = useState(null);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(() => window.innerWidth > 700);
  const [error, setError] = useState(null);
  const [view, setView] = useState({ bearing: 0, zoom: 12 });
  const [hover, setHover] = useState(null);
  const [info, setInfo] = useState(false);
  const viewport = useRef(null);
  const namesOn = options["Place names"],
    buildingsOn = options["3D buildings"];
  const style = useMemo(
    () => basemap(theme, { labels: namesOn, buildings: buildingsOn }),
    [theme, namesOn, buildingsOn],
  );
  const dark = theme === "carbon";
  const ink = dark ? white : black,
    halo = dark ? black : white;
  const applicable = useMemo(
    () => rails.filter((r) => !group || r.group === group),
    [group],
  );
  const stops = useMemo(() => {
    const ids = new Set(
      runs
        .filter((r) => !group || r.group === group)
        .flatMap((r) => r.segments.flatMap((s) => [s.fromId, s.toId])),
    );
    return Array.from(ids, (id) => ({
      name: stations[id][0],
      position: stations[id][1],
    }));
  }, [group]);
  const all = useMemo(
    () =>
      runs
        .map((r) => status(r, at))
        .filter(Boolean)
        .sort((a, b) => b.delay - a.delay),
    [at],
  );
  const selected = all.find((r) => r.id === active);
  const search = query.trim().toLowerCase();
  const shown = all.filter(
    (r) =>
      (!group || r.group === group) &&
      (!late || r.delay >= 180) &&
      [r.label, r.destination, r.stop, r.next, r.line].some((v) =>
        v.toLowerCase().includes(search),
      ) &&
      !(
        sketch?.complete &&
        sketch.mode === "area" &&
        !contains(sketch.points, r.position)
      ),
  );
  useEffect(() => {
    if (!map) return;
    const move = () =>
      setView({ zoom: map.getZoom(), bearing: map.getBearing() });
    const stop = () => setFollow(false);
    map.on("move", move);
    map.on("dragstart", stop);
    return () => {
      map.off("move", move);
      map.off("dragstart", stop);
    };
  }, [map]);
  useEffect(() => {
    if (follow && selected && map) map.jumpTo({ center: selected.position });
  }, [map, follow, selected]);
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape") {
        setMenu(false);
        setInfo(false);
        setSketch(null);
        setActive(null);
        setFollow(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  function select(r) {
    setActive(r?.id ?? null);
    setFollow(false);
    setHover(null);
    if (r) {
      setOpen(true);
      setMenu(false);
      map?.easeTo({
        center: r.position,
        zoom: Math.max(map.getZoom(), 13.6),
        duration: 450,
      });
    }
  }
  function fit() {
    setFollow(false);
    const coords = applicable.flatMap((r) => r.path);
    const x = coords.map((p) => p[0]),
      y = coords.map((p) => p[1]);
    map.fitBounds(
      [
        [Math.min(...x), Math.min(...y)],
        [Math.max(...x), Math.max(...y)],
      ],
      {
        padding: Math.min(
          72,
          viewport.current.clientWidth / 5,
          viewport.current.clientHeight / 5,
        ),
      },
    );
  }
  function pick({ object, coordinate }) {
    if (sketch && !sketch.complete) {
      if (coordinate)
        setSketch({
          ...sketch,
          points: [...sketch.points, coordinate.slice(0, 2)],
        });
    } else if (object?.members) {
      map.easeTo({
        center: object.position,
        zoom: Math.min(map.getZoom() + 2, map.getMaxZoom()),
      });
    } else if (object?.segment) select(object);
    else if (!object) select(null);
  }
  const largeStops = view.zoom >= 13,
    showNames = view.zoom >= 14;
  const project = (p) => map.project(p);
  const staticLayers = useMemo(
    () => [
      options.Tracks &&
        routes({
          id: "tracks",
          data: applicable,
          color: railColor,
          width: 2.6,
          pickable: false,
        }),
      options.Stations &&
        assets({
          id: "stops",
          data: stops,
          radius: largeStops ? 3.5 : 2,
          color: halo,
          outline: ink,
          pickable: false,
        }),
    ],
    [applicable, options, largeStops, stops, ink, halo],
  );
  const bins =
    mode === "Clusters" && map
      ? clusters(shown, (p) => map.project(p), 50)
      : [];
  const groups = bins.filter((b) => b.members.length > 1);
  const points = sketch?.points ?? [];
  const layers = [
    ...staticLayers,
    map &&
      options.Stations &&
      showNames &&
      labels("names", visibleLabels(stops, project, text), text, ink, halo),
    mode === "Density" && density("density", shown, 52),
    mode === "Clusters" &&
      fleet(
        "individuals",
        bins.filter((b) => b.members.length === 1).map((b) => b.members[0]),
        railColor,
        view.bearing,
      ),
    mode === "Clusters" &&
      assets({
        id: "bins",
        data: groups,
        radius: 14,
        color: [25, 92, 154],
        outline: white,
      }),
    mode === "Clusters" &&
      labels("counts", groups, count, white, black, 12, [0, 0]),
    mode === "Trains" &&
      options.Trails &&
      routes({
        id: "trails",
        data: shown,
        color: railColor,
        width: 6,
        pickable: false,
      }),
    selected &&
      routes({
        id: "leg",
        data: [{ path: selected.segment.track.path }],
        width: 5,
        color: ink,
        pickable: false,
      }),
    selected &&
      assets({
        id: "target",
        data: [selected],
        radius: 17,
        color: [255, 255, 255, 45],
        outline: ink,
        pickable: false,
      }),
    mode === "Trains" && fleet("trains", shown, railColor, view.bearing),
    selected && fleet("selected", [selected], railColor, view.bearing),
    mode === "Trains" &&
      options["Train numbers"] &&
      map &&
      labels(
        "numbers",
        visibleLabels(shown, project, number),
        number,
        ink,
        halo,
      ),
    points.length >= 3 &&
      sketch.mode === "area" &&
      zones({
        id: "region",
        data: [{ polygon: points }],
        outline: [38, 176, 249],
        color: [38, 176, 249, 50],
        pickable: false,
      }),
    points.length >= 2 &&
      routes({
        id: "measure",
        data: [{ path: points }],
        color: [38, 176, 249],
        pickable: false,
      }),
    points.length > 0 &&
      assets({
        id: "vertices",
        data: points.map((position) => ({ position })),
        outline: white,
        pickable: false,
      }),
  ];
  return (
    <div className={"workspace " + theme + (open ? " expanded" : "")}>
      {open && (
        <Trains
          {...{
            info,
            setInfo,
            active,
            select,
            selected,
            at,
            follow,
            setFollow,
            map,
            all,
            late,
            setLate,
            group,
            setGroup,
            query,
            setQuery,
            shown,
            setSketch,
          }}
        />
      )}
      <article ref={viewport}>
        <Map
          basemap={style}
          initialCamera={initialCamera}
          navigation={false}
          layers={layers}
          onReady={setMap}
          onError={setError}
          onSelect={pick}
          onHover={({ object, x, y }) =>
            setHover(object?.segment ? { id: object.id, x, y } : null)
          }
        />
        <div className="left lm-tools">
          <Tool
            name={open ? "Hide trains" : "Show trains"}
            active={open}
            onClick={() => setOpen(!open)}
          >
            <PanelLeft />
          </Tool>
        </div>
        <div className="right">
          <div className="lm-tools">
            <Tool name="Layers" active={menu} onClick={() => setMenu(!menu)}>
              <Layers />
            </Tool>
          </div>
          {map && <NavigationTools map={map} onFit={fit} />}
          <DrawingTools
            value={sketch}
            onChange={(value) => {
              setMenu(false);
              setSketch(value);
              if (value?.complete && value.mode === "area") {
                setOpen(true);
              } else if (value) {
                select(null);
                if (window.innerWidth <= 700) setOpen(false);
              }
            }}
          />
        </div>
        {menu && (
          <section className="settings">
            <b>Basemap</b>
            <div className="choices">
              {["carbon", "canvas", "atlas"].map((t) => (
                <button
                  key={t}
                  aria-pressed={t === theme}
                  onClick={() => setTheme(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <b>Display</b>
            <div className="choices">
              {["Trains", "Clusters", "Density"].map((m) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            {Object.entries(options).map(([name, on]) => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => {
                    setOptions({ ...options, [name]: !on });
                    if (name === "3D buildings" && !on)
                      map?.easeTo({
                        pitch: 50,
                        zoom: Math.max(15, map.getZoom()),
                      });
                  }}
                />
                {name}
              </label>
            ))}
          </section>
        )}
        {hover &&
          !menu &&
          all
            .filter((t) => t.id === hover.id)
            .map((t) => (
              <div
                key={t.id}
                className="tip"
                style={{ left: hover.x, top: hover.y }}
              >
                {t.label} · {t.destination} · {gap(t.delay)}
              </div>
            ))}
        {error && (
          <button className="error" onClick={() => setError(null)}>
            {error.message} · Dismiss
          </button>
        )}
        <footer>
          <div className="ticks">
            <span>07:30</span>
            <strong>Morning replay · ET</strong>
            <span>09:00</span>
          </div>
          <Playback
            start={start}
            end={end}
            at={at}
            onTime={setAt}
            format={clock}
          >
            <div
              className="bars"
              aria-label="Trains three or more minutes late per minute"
            >
              {counts.map((n, i) => (
                <i key={i} style={{ height: (n / maxCount) * 100 + "%" }} />
              ))}
            </div>
          </Playback>
        </footer>
      </article>
    </div>
  );
}
createRoot(document.querySelector("main")).render(
  <StrictMode>
    <Operations />
  </StrictMode>,
);

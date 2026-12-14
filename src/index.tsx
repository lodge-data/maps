import { useEffect, useRef, type CSSProperties } from "react";
import { MapboxOverlay, type MapboxOverlayProps } from "@deck.gl/mapbox";
import {
  Map as GLMap,
  NavigationControl,
  type MapOptions,
  type StyleSpecification,
} from "maplibre-gl";

import { basemap as makeStyle, type Theme } from "./cartography.js";

function resolveStyle(style: MapProps["basemap"]) {
  if (typeof style !== "string") return style;
  return makeStyle(
    style === "light" ? "canvas" : style === "dark" ? "carbon" : style,
  );
}

export interface MapProps {
  createMap?: (options: MapOptions) => GLMap;
  onMount?: (map: GLMap, overlay: MapboxOverlay) => void | (() => void);
  overlayOptions?: Pick<
    MapboxOverlayProps,
    "useDevicePixels" | "pickingRadius"
  >;

  basemap: Theme | "light" | "dark" | StyleSpecification;
  initialCamera: Pick<MapOptions, "center" | "zoom" | "pitch" | "bearing">;
  layers: MapboxOverlayProps["layers"];
  navigation?:
    | false
    | "top-left"
    | "top-right"
    | "bottom-left"
    | "bottom-right";
  onHover?: MapboxOverlayProps["onHover"];
  onSelect?: MapboxOverlayProps["onClick"];
  onReady?: (map: GLMap) => void;
  onError: (error: Error) => void;
  className?: string;
  style?: CSSProperties;
}

export function Map({
  basemap,
  createMap,
  onMount,
  overlayOptions,
  initialCamera,
  layers,
  navigation = "top-right",
  onHover,
  onSelect,
  onReady,
  onError,
  className,
  style,
}: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const runtime = useRef<{ map: GLMap; overlay: MapboxOverlay } | null>(null);
  const initial = useRef({
    initialCamera,
    basemap,
    createMap,
    onMount,
    overlayOptions,
  });
  const callbacks = useRef({ onReady, onError });
  useEffect(() => {
    callbacks.current = { onReady, onError };
  }, [onReady, onError]);

  useEffect(() => {
    const host = container.current!;
    const start = initial.current;
    let map: GLMap | undefined;
    try {
      map = (start.createMap ?? ((options) => new GLMap(options)))({
        ...start.initialCamera,
        container: host,
        style: resolveStyle(start.basemap),
        attributionControl: { compact: true },
      });
      const mounted = map;
      map.on("error", (event) =>
        callbacks.current.onError(
          event.error instanceof Error
            ? event.error
            : new Error(event.error.message),
        ),
      );
      map.once("load", () => callbacks.current.onReady?.(mounted));
      const overlay = new MapboxOverlay({
        interleaved: false,
        ...start.overlayOptions,
      });
      map.addControl(overlay);
      runtime.current = { map, overlay };
      const detach = start.onMount?.(map, overlay);
      const resize = new ResizeObserver(() => mounted.resize());
      resize.observe(host);
      return () => {
        try {
          detach?.();
        } finally {
          resize.disconnect();
          runtime.current = null;
          mounted.remove();
        }
      };
    } catch (error) {
      runtime.current = null;
      map?.remove();
      callbacks.current.onError(
        error instanceof Error ? error : new Error(String(error)),
      );
    }
  }, []);

  useEffect(() => {
    const state = runtime.current;
    if (!state || basemap === initial.current.basemap) return;
    state.map.setStyle(
      resolveStyle(basemap),
      initial.current.createMap ? { diff: false } : undefined,
    );
    initial.current.basemap = basemap;
  }, [basemap]);

  useEffect(() => {
    const map = runtime.current?.map;
    if (!map || !navigation) return;
    const control = new NavigationControl({ visualizePitch: true });
    map.addControl(control, navigation);
    return () => {
      if (map.hasControl(control)) map.removeControl(control);
    };
  }, [navigation]);

  useEffect(() => {
    runtime.current?.overlay.setProps({ layers, onClick: onSelect, onHover });
  }, [layers, onSelect, onHover]);

  return (
    <div
      ref={container}
      className={className}
      style={{ width: "100%", height: "100%", minWidth: 0, ...style }}
    />
  );
}

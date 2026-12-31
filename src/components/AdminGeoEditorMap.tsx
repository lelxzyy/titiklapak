"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "@/lib/sunmor-graph";
import {
  buildCorridorPolygon,
  parsePolygonPoints,
  roundCoord,
} from "@/lib/geo-editor";

export type GeoEditorMode = "pick-point" | "polygon" | "corridor";

export interface GeoEditorZoneItem {
  id: string;
  code: string;
  name: string;
  color: string;
  polygonJson: string;
  centerLat: number;
  centerLng: number;
  isActive?: boolean | null;
}

export interface GeoEditorStandDot {
  id: string;
  code: string;
  name: string;
  lat: number;
  lng: number;
  zoneCode?: string;
}

interface AdminGeoEditorMapProps {
  /** Current interaction mode on the map canvas. */
  mode: GeoEditorMode;
  /** Location boundary polygon shown as a dashed reference frame. */
  boundaryPolygon: LatLng[];
  /** Dim the reference boundary when actively editing the boundary itself. */
  dimBoundaryReference?: boolean;
  /** Sibling zones in the current location for visual alignment. */
  zones: GeoEditorZoneItem[];
  /** Zone ID currently being edited (hidden from static sibling layer). */
  editingZoneId?: string | null;
  /** Reference booth pins in the current location (optional). */
  referenceStands?: GeoEditorStandDot[];
  /** Show or hide reference booth dots. */
  showReferenceStands?: boolean;
  /** Base map style: road (OpenStreetMap) or satellite (Esri World Imagery). */
  baseLayer?: "road" | "satellite";
  /** Active draft polygon points when mode === "polygon". */
  draftPolygon: LatLng[];
  /** Callback when draft polygon vertices are added, moved, inserted, or removed. */
  onChangeDraftPolygon?: (next: LatLng[]) => void;
  /** Active road centerline waypoints when mode === "corridor". */
  corridorPath: LatLng[];
  /** Corridor total width in meters when mode === "corridor". */
  corridorWidthMeters: number;
  /** Callback when corridor centerline waypoints change. */
  onChangeCorridorPath?: (next: LatLng[]) => void;
  /** Single picked coordinate point when mode === "pick-point". */
  pickedPoint?: LatLng | null;
  /** Label shown on picked coordinate pin. */
  pickedPointLabel?: string;
  /** Callback when a single point is clicked or dragged in pick-point mode. */
  onPickPoint?: (lat: number, lng: number) => void;
  /** Whether clicking an existing vertex deletes it (helpful on touch devices). */
  deleteVertexMode?: boolean;
  /** Color of the active polygon or corridor being drawn/edited. */
  activeColor?: string;
  /** Initial / fallback camera center. */
  center: LatLng;
  /** Initial / fallback zoom. */
  zoom?: number;
  /**
   * Camera fit/pan trigger key. Only when this string changes will the map
   * pan/fit to `focusBoundsPoints` (or `center`/`zoom`), preventing snap-back
   * while clicking or dragging vertices.
   */
  viewTriggerKey: string;
  /** Optional specific points to fit camera bounds to when `viewTriggerKey` changes. */
  focusBoundsPoints?: LatLng[] | null;
  /** Optional ARIA label. */
  ariaLabel?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function AdminGeoEditorMap({
  mode,
  boundaryPolygon,
  dimBoundaryReference = false,
  zones,
  editingZoneId = null,
  referenceStands = [],
  showReferenceStands = true,
  baseLayer = "road",
  draftPolygon,
  onChangeDraftPolygon,
  corridorPath,
  corridorWidthMeters,
  onChangeCorridorPath,
  pickedPoint = null,
  pickedPointLabel = "Titik Terpilih",
  onPickPoint,
  deleteVertexMode = false,
  activeColor = "#C7432B",
  center,
  zoom = 16,
  viewTriggerKey,
  focusBoundsPoints = null,
  ariaLabel = "Editor peta interaktif kawasan dan zona TitikLapak",
}: AdminGeoEditorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const activeBaseLayerRef = useRef<"road" | "satellite" | null>(null);
  const lastViewTriggerRef = useRef<string | null>(null);

  const [cursorCoords, setCursorCoords] = useState<LatLng | null>(null);

  // Refs to avoid recreating Leaflet map or stale closures on rapid clicks/drags
  const stateRef = useRef({
    mode,
    draftPolygon,
    corridorPath,
    deleteVertexMode,
    onChangeDraftPolygon,
    onChangeCorridorPath,
    onPickPoint,
  });

  useEffect(() => {
    stateRef.current = {
      mode,
      draftPolygon,
      corridorPath,
      deleteVertexMode,
      onChangeDraftPolygon,
      onChangeCorridorPath,
      onPickPoint,
    };
  }, [
    mode,
    draftPolygon,
    corridorPath,
    deleteVertexMode,
    onChangeDraftPolygon,
    onChangeCorridorPath,
    onPickPoint,
  ]);

  const cameraDataRef = useRef({
    center,
    zoom,
    boundaryPolygon,
    focusBoundsPoints,
  });

  useEffect(() => {
    cameraDataRef.current = {
      center,
      zoom,
      boundaryPolygon,
      focusBoundsPoints,
    };
  }, [center, zoom, boundaryPolygon, focusBoundsPoints]);

  const layersRef = useRef<{
    boundary: L.LayerGroup;
    zones: L.LayerGroup;
    stands: L.LayerGroup;
    draftShape: L.LayerGroup;
    handles: L.LayerGroup;
    picked: L.LayerGroup;
  } | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initCenter = cameraDataRef.current.center;
    const initZoom = cameraDataRef.current.zoom;

    const map = L.map(containerRef.current, {
      center: initCenter,
      zoom: initZoom,
      zoomControl: false,
      doubleClickZoom: false,
      attributionControl: true,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const layers = {
      boundary: L.layerGroup().addTo(map),
      zones: L.layerGroup().addTo(map),
      stands: L.layerGroup().addTo(map),
      draftShape: L.layerGroup().addTo(map),
      handles: L.layerGroup().addTo(map),
      picked: L.layerGroup().addTo(map),
    };

    mapRef.current = map;
    layersRef.current = layers;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      const {
        mode: currMode,
        draftPolygon: currPoly,
        corridorPath: currCorridor,
        deleteVertexMode: currDel,
        onChangeDraftPolygon: setPoly,
        onChangeCorridorPath: setCorridor,
        onPickPoint: pickPt,
      } = stateRef.current;

      const lat = roundCoord(e.latlng.lat);
      const lng = roundCoord(e.latlng.lng);

      if (currMode === "pick-point") {
        pickPt?.(lat, lng);
        return;
      }

      // While in delete-vertex mode, clicking empty map should NOT accidentally add a vertex
      if (currDel) return;

      if (currMode === "polygon") {
        setPoly?.([...currPoly, [lat, lng]]);
      } else if (currMode === "corridor") {
        setCorridor?.([...currCorridor, [lat, lng]]);
      }
    };

    const handleMouseMove = (e: L.LeafletMouseEvent) => {
      setCursorCoords([roundCoord(e.latlng.lat, 5), roundCoord(e.latlng.lng, 5)]);
    };

    const handleMouseOut = () => setCursorCoords(null);

    map.on("click", handleMapClick);
    map.on("mousemove", handleMouseMove);
    map.on("mouseout", handleMouseOut);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      map.off("click", handleMapClick);
      map.off("mousemove", handleMouseMove);
      map.off("mouseout", handleMouseOut);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      activeBaseLayerRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Switch tile base layer (Road OSM vs Satellite Esri World Imagery)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeBaseLayerRef.current === baseLayer) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const nextTile =
      baseLayer === "satellite"
        ? L.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            {
              attribution: "Tiles &copy; Esri &mdash; World Imagery",
              maxNativeZoom: 19,
              maxZoom: 20,
            }
          )
        : L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
            maxNativeZoom: 19,
            maxZoom: 20,
          });

    nextTile.addTo(map);
    nextTile.bringToBack();
    tileLayerRef.current = nextTile;
    activeBaseLayerRef.current = baseLayer;
  }, [baseLayer]);

  // Cursor style reflects active tool cleanly
  useEffect(() => {
    if (!containerRef.current) return;
    if (deleteVertexMode) {
      containerRef.current.style.cursor = "not-allowed";
    } else if (
      mode === "polygon" ||
      mode === "corridor" ||
      mode === "pick-point"
    ) {
      containerRef.current.style.cursor = "crosshair";
    } else {
      containerRef.current.style.cursor = "";
    }
  }, [mode, deleteVertexMode]);

  // Camera movement strictly gated by viewTriggerKey (zero zoom oscillation / snap-back)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (viewTriggerKey === lastViewTriggerRef.current) return;
    lastViewTriggerRef.current = viewTriggerKey;

    const {
      center: targetCenter,
      zoom: targetZoom,
      boundaryPolygon: bPoly,
      focusBoundsPoints: focusPts,
    } = cameraDataRef.current;

    const ptsToFit =
      focusPts && focusPts.length >= 2
        ? focusPts
        : bPoly.length >= 3
        ? bPoly
        : null;

    if (ptsToFit) {
      const bounds = L.latLngBounds(ptsToFit as L.LatLngExpression[]);
      if (bounds.isValid()) {
        map.fitBounds(bounds, {
          padding: [36, 36],
          maxZoom: 18,
          animate: true,
        });
        return;
      }
    }

    map.setView(targetCenter, targetZoom, { animate: true });
  }, [viewTriggerKey]);

  // Render static reference layers: Location Boundary & Sibling Zones
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.boundary.clearLayers();
    layers.zones.clearLayers();

    if (boundaryPolygon.length >= 3) {
      L.polygon(boundaryPolygon, {
        color: dimBoundaryReference ? "#17352B" : "#C7432B",
        weight: dimBoundaryReference ? 2 : 2.5,
        dashArray: dimBoundaryReference ? "4 6" : "8 6",
        opacity: dimBoundaryReference ? 0.4 : 0.85,
        fillColor: "#FBF3DF",
        fillOpacity: dimBoundaryReference ? 0.04 : 0.1,
        interactive: false,
      }).addTo(layers.boundary);
    }

    for (const zone of zones) {
      if (editingZoneId && zone.id === editingZoneId) continue;
      const poly = parsePolygonPoints(zone.polygonJson);
      if (poly.length < 3) continue;
      const isInactive = zone.isActive === false;
      const zColor = zone.color || "#17624A";

      const leafletPoly = L.polygon(poly, {
        color: zColor,
        weight: isInactive ? 1.5 : 2,
        dashArray: isInactive ? "4 4" : undefined,
        opacity: isInactive ? 0.45 : 0.85,
        fillColor: zColor,
        fillOpacity: isInactive ? 0.06 : 0.18,
        interactive: false,
      }).addTo(layers.zones);

      leafletPoly.bindTooltip(
        `${escapeHtml(zone.code)}${isInactive ? " (Nonaktif)" : ""}`,
        {
          direction: "center",
          permanent: true,
          interactive: false,
          className:
            "bg-[#17352B]/90 text-[#FBF3DF] font-black text-[9.5px] px-1.5 py-0.5 rounded-full border border-[#FFFDF7] shadow-sm pointer-events-none",
        }
      );
    }
  }, [boundaryPolygon, dimBoundaryReference, zones, editingZoneId]);

  // Render reference booths as unobtrusive pins so admin can see where stalls sit
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.stands.clearLayers();
    if (!showReferenceStands || referenceStands.length === 0) return;

    for (const stand of referenceStands) {
      const marker = L.circleMarker([stand.lat, stand.lng], {
        radius: 4.5,
        color: "#17352B",
        weight: 1.5,
        fillColor: "#F2A81D",
        fillOpacity: 0.9,
        interactive: mode === "pick-point",
      }).addTo(layers.stands);

      if (mode === "pick-point") {
        marker.bindTooltip(
          `${escapeHtml(stand.code)} · ${escapeHtml(stand.name)}`,
          { direction: "top", offset: [0, -4] }
        );
      }
    }
  }, [referenceStands, showReferenceStands, mode]);

  // Render active draft shape + draggable vertex & midpoint handles
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.draftShape.clearLayers();
    layers.handles.clearLayers();

    if (mode === "polygon") {
      const pts = draftPolygon;

      // Live polygon or polyline preview
      let livePolygonLayer: L.Polygon | null = null;
      let liveLineLayer: L.Polyline | null = null;

      if (pts.length >= 3) {
        livePolygonLayer = L.polygon(pts, {
          color: activeColor,
          weight: 3,
          fillColor: activeColor,
          fillOpacity: 0.28,
          interactive: false,
        }).addTo(layers.draftShape);
      } else if (pts.length === 2) {
        liveLineLayer = L.polyline(pts, {
          color: activeColor,
          weight: 3,
          dashArray: "6 5",
          interactive: false,
        }).addTo(layers.draftShape);
      }

      // Midpoint "+" handles to insert new bends between consecutive vertices
      if (pts.length >= 2 && !deleteVertexMode) {
        const edgeCount = pts.length >= 3 ? pts.length : pts.length - 1;
        for (let i = 0; i < edgeCount; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const midLat = roundCoord((a[0] + b[0]) / 2);
          const midLng = roundCoord((a[1] + b[1]) / 2);

          const midIcon = L.divIcon({
            className: "admin-geo-mid-handle",
            html: `<div title="Klik atau geser untuk tambah belokan" style="width:16px;height:16px;border-radius:9999px;background:#FFFDF7;color:#17352B;border:1.5px solid #17352B;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;opacity:0.88;box-shadow:0 1px 3px rgba(0,0,0,0.3);cursor:copy;">+</div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          });

          const midMarker = L.marker([midLat, midLng], {
            icon: midIcon,
            draggable: true,
            zIndexOffset: 450,
          }).addTo(layers.handles);

          let draggedMid = false;

          midMarker.on("dragstart", () => {
            draggedMid = true;
          });

          midMarker.on("drag", (ev) => {
            const ll = (ev.target as L.Marker).getLatLng();
            const preview = [
              ...pts.slice(0, i + 1),
              [roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng,
              ...pts.slice(i + 1),
            ];
            livePolygonLayer?.setLatLngs(preview);
            liveLineLayer?.setLatLngs(preview);
          });

          midMarker.on("dragend", (ev) => {
            const ll = (ev.target as L.Marker).getLatLng();
            const next = [
              ...stateRef.current.draftPolygon.slice(0, i + 1),
              [roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng,
              ...stateRef.current.draftPolygon.slice(i + 1),
            ];
            stateRef.current.onChangeDraftPolygon?.(next);
          });

          midMarker.on("click", (ev) => {
            L.DomEvent.stopPropagation(ev);
            if (draggedMid) {
              draggedMid = false;
              return;
            }
            const next = [
              ...stateRef.current.draftPolygon.slice(0, i + 1),
              [midLat, midLng] as LatLng,
              ...stateRef.current.draftPolygon.slice(i + 1),
            ];
            stateRef.current.onChangeDraftPolygon?.(next);
          });
        }
      }

      // Draggable numbered vertex handles
      pts.forEach((pt, idx) => {
        const bg = deleteVertexMode ? "#C7432B" : "#17352B";
        const border = deleteVertexMode ? "#FFFDF7" : "#F2A81D";
        const vertexIcon = L.divIcon({
          className: "admin-geo-vertex-handle",
          html: `<div title="${
            deleteVertexMode
              ? "Klik untuk hapus titik ini"
              : "Geser untuk atur sudut · Klik kanan untuk hapus"
          }" style="width:22px;height:22px;border-radius:9999px;background:${bg};color:#FFFDF7;border:2px solid ${border};display:flex;align-items:center;justify-content:center;font-family:Poppins,sans-serif;font-size:10px;font-weight:900;box-shadow:0 2px 4px rgba(0,0,0,0.35);cursor:${
            deleteVertexMode ? "pointer" : "grab"
          };">${deleteVertexMode ? "×" : idx + 1}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });

        const marker = L.marker(pt, {
          icon: vertexIcon,
          draggable: !deleteVertexMode,
          zIndexOffset: 700,
        }).addTo(layers.handles);

        marker.on("drag", (ev) => {
          const ll = (ev.target as L.Marker).getLatLng();
          const preview = pts.map((p, k) =>
            k === idx ? ([roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng) : p
          );
          livePolygonLayer?.setLatLngs(preview);
          liveLineLayer?.setLatLngs(preview);
        });

        marker.on("dragend", (ev) => {
          const ll = (ev.target as L.Marker).getLatLng();
          const next = stateRef.current.draftPolygon.map((p, k) =>
            k === idx ? ([roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng) : p
          );
          stateRef.current.onChangeDraftPolygon?.(next);
        });

        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (stateRef.current.deleteVertexMode) {
            const next = stateRef.current.draftPolygon.filter(
              (_, k) => k !== idx
            );
            stateRef.current.onChangeDraftPolygon?.(next);
          }
        });

        marker.on("contextmenu", (ev) => {
          L.DomEvent.stopPropagation(ev);
          L.DomEvent.preventDefault(ev.originalEvent);
          const next = stateRef.current.draftPolygon.filter(
            (_, k) => k !== idx
          );
          stateRef.current.onChangeDraftPolygon?.(next);
        });
      });
    } else if (mode === "corridor") {
      const path = corridorPath;
      const buffered =
        path.length >= 2
          ? buildCorridorPolygon(path, corridorWidthMeters)
          : [];

      let liveBufferedPoly: L.Polygon | null = null;
      let liveCenterLine: L.Polyline | null = null;

      if (buffered.length >= 3) {
        liveBufferedPoly = L.polygon(buffered, {
          color: activeColor,
          weight: 2.5,
          fillColor: activeColor,
          fillOpacity: 0.28,
          interactive: false,
        }).addTo(layers.draftShape);
      }

      if (path.length >= 2) {
        liveCenterLine = L.polyline(path, {
          color: "#F2A81D",
          weight: 3.5,
          dashArray: "7 6",
          interactive: false,
        }).addTo(layers.draftShape);
      }

      // Midpoint "+" handles along centerline segments to follow street curves
      if (path.length >= 2 && !deleteVertexMode) {
        for (let i = 0; i < path.length - 1; i++) {
          const a = path[i];
          const b = path[i + 1];
          const midLat = roundCoord((a[0] + b[0]) / 2);
          const midLng = roundCoord((a[1] + b[1]) / 2);

          const midIcon = L.divIcon({
            className: "admin-geo-mid-handle",
            html: `<div title="Klik atau geser untuk tambah belokan jalan" style="width:16px;height:16px;border-radius:9999px;background:#FFFDF7;color:#17352B;border:1.5px solid #17352B;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;opacity:0.9;box-shadow:0 1px 3px rgba(0,0,0,0.3);cursor:copy;">+</div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          });

          const midMarker = L.marker([midLat, midLng], {
            icon: midIcon,
            draggable: true,
            zIndexOffset: 450,
          }).addTo(layers.handles);

          let draggedMid = false;
          midMarker.on("dragstart", () => {
            draggedMid = true;
          });
          midMarker.on("drag", (ev) => {
            const ll = (ev.target as L.Marker).getLatLng();
            const previewPath = [
              ...path.slice(0, i + 1),
              [roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng,
              ...path.slice(i + 1),
            ];
            liveCenterLine?.setLatLngs(previewPath);
            const nextBuf = buildCorridorPolygon(
              previewPath,
              corridorWidthMeters
            );
            if (nextBuf.length >= 3) liveBufferedPoly?.setLatLngs(nextBuf);
          });
          midMarker.on("dragend", (ev) => {
            const ll = (ev.target as L.Marker).getLatLng();
            const next = [
              ...stateRef.current.corridorPath.slice(0, i + 1),
              [roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng,
              ...stateRef.current.corridorPath.slice(i + 1),
            ];
            stateRef.current.onChangeCorridorPath?.(next);
          });
          midMarker.on("click", (ev) => {
            L.DomEvent.stopPropagation(ev);
            if (draggedMid) {
              draggedMid = false;
              return;
            }
            const next = [
              ...stateRef.current.corridorPath.slice(0, i + 1),
              [midLat, midLng] as LatLng,
              ...stateRef.current.corridorPath.slice(i + 1),
            ];
            stateRef.current.onChangeCorridorPath?.(next);
          });
        }
      }

      // Draggable centerline waypoints
      path.forEach((pt, idx) => {
        const bg = deleteVertexMode ? "#C7432B" : "#F2A81D";
        const text = deleteVertexMode ? "#FFFDF7" : "#17352B";
        const nodeIcon = L.divIcon({
          className: "admin-geo-corridor-node",
          html: `<div title="${
            deleteVertexMode
              ? "Klik untuk hapus titik jalur"
              : "Geser titik jalur · Klik kanan untuk hapus"
          }" style="width:22px;height:22px;border-radius:9999px;background:${bg};color:${text};border:2px solid #17352B;display:flex;align-items:center;justify-content:center;font-family:Poppins,sans-serif;font-size:10px;font-weight:900;box-shadow:0 2px 4px rgba(0,0,0,0.35);cursor:${
            deleteVertexMode ? "pointer" : "grab"
          };">${deleteVertexMode ? "×" : idx + 1}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });

        const marker = L.marker(pt, {
          icon: nodeIcon,
          draggable: !deleteVertexMode,
          zIndexOffset: 700,
        }).addTo(layers.handles);

        marker.on("drag", (ev) => {
          const ll = (ev.target as L.Marker).getLatLng();
          const previewPath = path.map((p, k) =>
            k === idx ? ([roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng) : p
          );
          liveCenterLine?.setLatLngs(previewPath);
          const nextBuf = buildCorridorPolygon(
            previewPath,
            corridorWidthMeters
          );
          if (nextBuf.length >= 3) liveBufferedPoly?.setLatLngs(nextBuf);
        });

        marker.on("dragend", (ev) => {
          const ll = (ev.target as L.Marker).getLatLng();
          const next = stateRef.current.corridorPath.map((p, k) =>
            k === idx ? ([roundCoord(ll.lat), roundCoord(ll.lng)] as LatLng) : p
          );
          stateRef.current.onChangeCorridorPath?.(next);
        });

        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (stateRef.current.deleteVertexMode) {
            const next = stateRef.current.corridorPath.filter(
              (_, k) => k !== idx
            );
            stateRef.current.onChangeCorridorPath?.(next);
          }
        });

        marker.on("contextmenu", (ev) => {
          L.DomEvent.stopPropagation(ev);
          L.DomEvent.preventDefault(ev.originalEvent);
          const next = stateRef.current.corridorPath.filter(
            (_, k) => k !== idx
          );
          stateRef.current.onChangeCorridorPath?.(next);
        });
      });
    }
  }, [
    mode,
    draftPolygon,
    corridorPath,
    corridorWidthMeters,
    activeColor,
    deleteVertexMode,
  ]);

  // Render picked single point marker (pick-point mode)
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.picked.clearLayers();
    if (mode !== "pick-point" || !pickedPoint) return;

    const pinIcon = L.divIcon({
      className: "admin-geo-picked-pin",
      html: `
        <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;inset:0;border-radius:9999px;background:#C7432B;opacity:0.3;"></div>
          <div style="position:relative;width:16px;height:16px;border-radius:9999px;background:#C7432B;border:2.5px solid #FFFDF7;box-shadow:0 0 0 2px #17352B;cursor:grab;"></div>
        </div>
      `,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const marker = L.marker(pickedPoint, {
      icon: pinIcon,
      draggable: true,
      zIndexOffset: 900,
    })
      .bindTooltip(escapeHtml(pickedPointLabel), {
        direction: "top",
        offset: [0, -10],
        permanent: true,
      })
      .addTo(layers.picked);

    marker.on("dragend", (ev) => {
      const ll = (ev.target as L.Marker).getLatLng();
      stateRef.current.onPickPoint?.(roundCoord(ll.lat), roundCoord(ll.lng));
    });
  }, [mode, pickedPoint, pickedPointLabel]);

  return (
    <div className="relative isolate z-0 w-full h-full min-h-[340px]">
      <div
        ref={containerRef}
        className="w-full h-full isolate relative z-0"
        aria-label={ariaLabel}
      />
      {cursorCoords && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-[400] rounded-full bg-[#17352B]/90 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FBF3DF] border border-[#FFFDF7]/50 shadow">
          {cursorCoords[0].toFixed(5)}, {cursorCoords[1].toFixed(5)}
        </div>
      )}
    </div>
  );
}

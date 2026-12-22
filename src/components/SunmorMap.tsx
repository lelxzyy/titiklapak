"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "@/lib/sunmor-graph";

export interface MapLocation {
  id: string;
  slug: string;
  name: string;
  city: string;
  description: string;
  centerLat: number;
  centerLng: number;
  defaultZoom: number;
  boundaryJson: string;
}

export interface MapZone {
  id: string;
  code: string;
  name: string;
  description: string;
  color: string;
  polygonJson: string;
  centerLat: number;
  centerLng: number;
  locationId?: string | null;
}

export interface MapStand {
  id: string;
  code: string;
  name: string;
  ownerName: string;
  description: string;
  image: string;
  lat: number;
  lng: number;
  openDays: string;
  openTime: string;
  closeTime: string;
  manualStatus: string;
  statusNote?: string | null;
  category: { id: string; name: string; slug: string };
  zone: { id: string; code: string; name: string };
  location?: { id: string; slug: string; name: string } | null;
  minPrice?: number | null;
  availableCount?: number;
  computedStatus: {
    status: string;
    label: string;
    shortLabel: string;
    colorHex: string;
    isOpenNow: boolean;
    scheduleSummary: string;
    updatedAgo: string;
  };
  products: Array<{
    id: string;
    name: string;
    price: number;
    stockQty: number;
    stockStatus: string;
  }>;
}

interface SunmorMapProps {
  boundaryPolygon: LatLng[];
  zones: MapZone[];
  stands: MapStand[];
  selectedStandCode?: string | null;
  userPosition?: LatLng | null;
  routeCoords?: LatLng[];
  pickLocationMode?: boolean;
  onSelectStand?: (stand: MapStand) => void;
  onMapClick?: (lat: number, lng: number) => void;
  centerOverride?: LatLng | null;
  zoom?: number;
  interactive?: boolean;
}

export default function SunmorMap({
  boundaryPolygon,
  zones,
  stands,
  selectedStandCode,
  userPosition,
  routeCoords = [],
  pickLocationMode = false,
  onSelectStand,
  onMapClick,
  centerOverride,
  zoom = 16,
  interactive = true,
}: SunmorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const hasFitRouteForRef = useRef<string | null>(null);
  const layersRef = useRef<{
    boundary: L.LayerGroup;
    zones: L.LayerGroup;
    route: L.LayerGroup;
    stands: L.LayerGroup;
    user: L.LayerGroup;
  } | null>(null);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: centerOverride ?? [-7.7705, 110.3837],
      zoom,
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      attributionControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 20,
    }).addTo(map);

    const layers = {
      boundary: L.layerGroup().addTo(map),
      zones: L.layerGroup().addTo(map),
      route: L.layerGroup().addTo(map),
      stands: L.layerGroup().addTo(map),
      user: L.layerGroup().addTo(map),
    };

    mapRef.current = map;
    layersRef.current = layers;

    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Update map click handler
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handler = (e: L.LeafletMouseEvent) => {
      if (onMapClick) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
    };
  }, [onMapClick]);

  // Cursor style when picking location
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.style.cursor = pickLocationMode ? "crosshair" : "";
  }, [pickLocationMode]);

  // Pan to centerOverride when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !centerOverride) return;
    map.setView(centerOverride, Math.max(map.getZoom(), 17), {
      animate: true,
    });
  }, [centerOverride]);

  // Render Boundary & Zones
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.boundary.clearLayers();
    layers.zones.clearLayers();

    if (boundaryPolygon.length >= 3) {
      L.polygon(boundaryPolygon, {
        color: "#E72B2B",
        weight: 3,
        dashArray: "8 6",
        fillColor: "#F5EBDD",
        fillOpacity: 0.14,
      }).addTo(layers.boundary);
    }

    for (const zone of zones) {
      try {
        const poly = JSON.parse(zone.polygonJson) as LatLng[];
        if (poly.length >= 3) {
          const polygon = L.polygon(poly, {
            color: zone.color || "#171717",
            weight: 2,
            fillColor: zone.color || "#E99A45",
            fillOpacity: 0.14,
          }).addTo(layers.zones);

          polygon.bindTooltip(zone.code, {
            direction: "center",
            permanent: false,
            className:
              "bg-[#171717] text-[#F5EBDD] font-bold text-[10px] px-2 py-0.5 rounded-full border border-[#171717]",
          });
        }
      } catch {
        continue;
      }
    }
  }, [boundaryPolygon, zones]);

  // Render Stand Markers
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.stands.clearLayers();

    for (const stand of stands) {
      const isSelected = stand.code === selectedStandCode;
      const statusColor = stand.computedStatus.colorHex;
      const bg = isSelected ? "#E72B2B" : "#FFF9F0";
      const text = isSelected ? "#FFF9F0" : "#171717";
      const scale = isSelected ? "transform: scale(1.16);" : "";

      const html = `
        <div style="display:inline-flex;align-items:center;gap:4px;background:${bg};color:${text};border:2px solid #171717;border-radius:9999px;padding:3px 8px;font-family:Poppins,sans-serif;font-size:10px;font-weight:800;letter-spacing:0.03em;box-shadow:2px 2px 0 #171717;white-space:nowrap;${scale}">
          <span style="width:7px;height:7px;border-radius:9999px;background:${statusColor};border:1px solid #171717;display:inline-block;"></span>
          <span>${stand.code}</span>
        </div>
      `;

      const icon = L.divIcon({
        className: "smart-stand-marker",
        html,
        iconSize: [74, 26],
        iconAnchor: [37, 13],
      });

      const marker = L.marker([stand.lat, stand.lng], {
        icon,
        zIndexOffset: isSelected ? 900 : 100,
      }).addTo(layers.stands);

      marker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (onSelectStand) {
          onSelectStand(stand);
        }
      });
    }
  }, [stands, selectedStandCode, onSelectStand]);

  // Render User Position Marker
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.user.clearLayers();
    if (!userPosition) return;

    const html = `
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <div class="user-gps-pulse" style="position:absolute;inset:0;border-radius:9999px;background:#E72B2B;opacity:0.4;"></div>
        <div style="position:relative;width:16px;height:16px;border-radius:9999px;background:#E72B2B;border:2.5px solid #FFF9F0;box-shadow:0 0 0 2px #171717;"></div>
      </div>
    `;

    const userIcon = L.divIcon({
      className: "smart-user-marker",
      html,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    L.marker(userPosition, { icon: userIcon, zIndexOffset: 1000 })
      .bindTooltip("YOU ARE HERE!", {
        permanent: false,
        direction: "top",
      })
      .addTo(layers.user);
  }, [userPosition]);

  // Render Pedestrian Route Polyline
  useEffect(() => {
    const layers = layersRef.current;
    const map = mapRef.current;
    if (!layers || !map) return;

    layers.route.clearLayers();
    if (routeCoords.length < 2) {
      hasFitRouteForRef.current = null;
      return;
    }

    // Outer black outline for crisp editorial contrast
    L.polyline(routeCoords, {
      color: "#171717",
      weight: 8,
      opacity: 0.9,
      lineJoin: "round",
      lineCap: "round",
    }).addTo(layers.route);

    // Inner vibrant red pedestrian path
    const routeLine = L.polyline(routeCoords, {
      color: "#E72B2B",
      weight: 4.5,
      opacity: 1,
      dashArray: "10 8",
      lineJoin: "round",
      lineCap: "round",
    }).addTo(layers.route);

    const routeKey = selectedStandCode ?? "__route__";
    if (hasFitRouteForRef.current !== routeKey) {
      hasFitRouteForRef.current = routeKey;
      map.fitBounds(routeLine.getBounds(), { padding: [55, 55], maxZoom: 17 });
    }
  }, [routeCoords, selectedStandCode]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[260px] isolate relative z-0"
      aria-label="Interactive Sunmor UGM Map"
    />
  );
}

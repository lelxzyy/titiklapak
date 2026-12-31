"use client";

import React, { useEffect, useRef, useState } from "react";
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
  isSample?: boolean | null;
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
  extraBoundaries?: LatLng[][];
  zones: MapZone[];
  stands: MapStand[];
  selectedStandCode?: string | null;
  routeStopOrder?: Record<string, number>;
  userPosition?: LatLng | null;
  routeCoords?: LatLng[];
  pickLocationMode?: boolean;
  onSelectStand?: (stand: MapStand) => void;
  onMapClick?: (lat: number, lng: number) => void;
  centerOverride?: LatLng | null;
  zoomOverride?: number | null;
  fitBoundsTrigger?: string | number | null;
  disableMobileCenterOffset?: boolean;
  zoom?: number;
  interactive?: boolean;
  youAreHereLabel?: string;
  clusterBoothUnit?: string;
  mapAriaLabel?: string;
}

export default function SunmorMap({
  boundaryPolygon,
  extraBoundaries = [],
  zones,
  stands,
  selectedStandCode,
  routeStopOrder = {},
  userPosition,
  routeCoords = [],
  pickLocationMode = false,
  onSelectStand,
  onMapClick,
  centerOverride,
  zoomOverride = null,
  fitBoundsTrigger = null,
  disableMobileCenterOffset = false,
  zoom = 16,
  interactive = true,
  youAreHereLabel = "Kamu di sini",
  clusterBoothUnit = "booth",
  mapAriaLabel = "Peta interaktif Sunmor Jogja",
}: SunmorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const hasFitRouteForRef = useRef<string | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const onSelectStandRef = useRef(onSelectStand);
  const boundaryDataRef = useRef({ boundaryPolygon, extraBoundaries });
  const lastFitTriggerRef = useRef<string | number | null>(null);
  const lastViewKeyRef = useRef<string | null>(null);
  const initialMapConfigRef = useRef({
    center: centerOverride ?? ([-7.7711, 110.3841] as LatLng),
    zoom,
    interactive,
  });
  const [currentZoom, setCurrentZoom] = useState<number>(zoom);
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
    const {
      center: initCenter,
      zoom: initZoom,
      interactive: initInteractive,
    } = initialMapConfigRef.current;

    const map = L.map(containerRef.current, {
      center: initCenter,
      zoom: initZoom,
      zoomControl: false,
      dragging: initInteractive,
      scrollWheelZoom: initInteractive,
      doubleClickZoom: initInteractive,
      attributionControl: true,
    });

    if (initInteractive) {
      L.control.zoom({ position: "bottomright" }).addTo(map);
    }

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxNativeZoom: 19,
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

    const handleClick = (e: L.LeafletMouseEvent) => {
      onMapClickRef.current?.(e.latlng.lat, e.latlng.lng);
    };
    map.on("click", handleClick);

    const handleZoom = () => setCurrentZoom(map.getZoom());
    map.on("zoomend", handleZoom);

    // Ukuran kontainer berubah saat panel dibuka/ditutup atau HP diputar
    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(containerRef.current);

    return () => {
      map.off("click", handleClick);
      map.off("zoomend", handleZoom);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Sinkronkan ref callback & boundary terbaru sebelum efek kamera berjalan
  useEffect(() => {
    onMapClickRef.current = onMapClick;
    onSelectStandRef.current = onSelectStand;
    boundaryDataRef.current = { boundaryPolygon, extraBoundaries };
  }, [onMapClick, onSelectStand, boundaryPolygon, extraBoundaries]);

  // Cursor style when picking location
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.style.cursor = pickLocationMode ? "crosshair" : "";
  }, [pickLocationMode]);

  const centerLatVal = centerOverride?.[0] ?? null;
  const centerLngVal = centerOverride?.[1] ?? null;

  // Sesuaikan kamera hanya saat trigger/koordinat benar-benar berubah (cegah loop zoom saat mengetik/re-render)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const triggerChanged =
      fitBoundsTrigger !== null &&
      fitBoundsTrigger !== undefined &&
      fitBoundsTrigger !== lastFitTriggerRef.current;

    if (triggerChanged) {
      lastFitTriggerRef.current = fitBoundsTrigger;
      const { boundaryPolygon: poly, extraBoundaries: extras } =
        boundaryDataRef.current;
      const allPolys =
        extras.length > 0 ? extras : poly.length >= 3 ? [poly] : [];
      const flatPoints = allPolys.flat();
      if (flatPoints.length >= 3) {
        const bounds = L.latLngBounds(flatPoints as L.LatLngExpression[]);
        if (bounds.isValid()) {
          if (centerLatVal !== null && centerLngVal !== null) {
            lastViewKeyRef.current = `${centerLatVal}:${centerLngVal}:${zoomOverride ?? ""}`;
          }
          const isMobile = window.innerWidth < 1024;
          map.fitBounds(bounds, {
            paddingTopLeft: isMobile ? [24, 64] : [36, 36],
            paddingBottomRight: isMobile ? [24, 40] : [36, 36],
            maxZoom: extras.length > 1 ? 13 : 17,
            animate: true,
          });
          return;
        }
      }
    }

    if (fitBoundsTrigger === null || fitBoundsTrigger === undefined) {
      lastFitTriggerRef.current = null;
    }

    if (centerLatVal !== null && centerLngVal !== null) {
      const viewKey = `${centerLatVal}:${centerLngVal}:${zoomOverride ?? ""}`;
      if (viewKey === lastViewKeyRef.current) return;
      lastViewKeyRef.current = viewKey;
      const isMobile = window.innerWidth < 1024;
      const target: LatLng =
        !disableMobileCenterOffset &&
        isMobile &&
        (!zoomOverride || zoomOverride >= 16)
          ? [centerLatVal - 0.00045, centerLngVal]
          : [centerLatVal, centerLngVal];
      const nextZoom = zoomOverride ?? Math.max(map.getZoom(), 17);
      map.setView(target, nextZoom, {
        animate: true,
      });
    }
  }, [fitBoundsTrigger, centerLatVal, centerLngVal, zoomOverride, disableMobileCenterOffset]);

  // Render Boundary & Zones
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.boundary.clearLayers();
    layers.zones.clearLayers();

    const boundariesToRender =
      extraBoundaries.length > 0
        ? extraBoundaries
        : boundaryPolygon.length >= 3
        ? [boundaryPolygon]
        : [];

    for (const poly of boundariesToRender) {
      if (poly.length >= 3) {
        L.polygon(poly, {
          color: "#C7432B",
          weight: 3,
          dashArray: "8 6",
          fillColor: "#FBF3DF",
          fillOpacity: 0.14,
        }).addTo(layers.boundary);
      }
    }

    for (const zone of zones) {
      try {
        const poly = JSON.parse(zone.polygonJson) as LatLng[];
        if (poly.length >= 3) {
          const polygon = L.polygon(poly, {
            color: zone.color || "#17352B",
            weight: 2,
            fillColor: zone.color || "#F2A81D",
            fillOpacity: 0.14,
          }).addTo(layers.zones);

          polygon.bindTooltip(zone.code, {
            direction: "center",
            permanent: false,
            className:
              "bg-[#17352B] text-[#FBF3DF] font-bold text-[10px] px-2 py-0.5 rounded-full border border-[#17352B]",
          });
        }
      } catch {
        continue;
      }
    }
  }, [boundaryPolygon, extraBoundaries, zones]);

  // Render Stand Markers dengan clustering piksel layar saat zoom jauh
  // agar marker tidak bertumpuk di HP maupun tampilan seluruh kawasan.
  useEffect(() => {
    const layers = layersRef.current;
    const map = mapRef.current;
    if (!layers || !map) return;

    layers.stands.clearLayers();

    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const shouldCluster =
      stands.length > 2 &&
      !pickLocationMode &&
      (currentZoom <= 15 || (isMobile && currentZoom <= 16));
    const clusterRadiusPx =
      currentZoom <= 13 ? 64 : currentZoom <= 15 ? (isMobile ? 56 : 44) : 40;

    const pinnedStands: MapStand[] = [];
    const clusterCandidates: MapStand[] = [];

    for (const stand of stands) {
      const isSelected = stand.code === selectedStandCode;
      const stopOrder = routeStopOrder[stand.code];
      if (!shouldCluster || isSelected || stopOrder) {
        pinnedStands.push(stand);
      } else {
        clusterCandidates.push(stand);
      }
    }

    const renderSingleStand = (stand: MapStand) => {
      const isSelected = stand.code === selectedStandCode;
      const stopOrder = routeStopOrder[stand.code];
      const statusColor = stand.computedStatus.colorHex;
      const bg = isSelected || stopOrder ? "#C7432B" : "#FFFDF7";
      const text = isSelected || stopOrder ? "#FFFDF7" : "#17352B";
      const scale = isSelected ? "transform: scale(1.14);" : "";

      const orderBadge = stopOrder
        ? `<span style="width:15px;height:15px;border-radius:9999px;background:#17352B;color:#FFFDF7;font-size:9px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;">${stopOrder}</span>`
        : `<span style="width:7px;height:7px;border-radius:9999px;background:${statusColor};border:1px solid #17352B;display:inline-block;"></span>`;

      const safeCode = stand.code
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

      const html = `
        <div style="display:inline-flex;align-items:center;gap:4px;background:${bg};color:${text};border:2px solid #17352B;border-radius:9999px;padding:3px 8px;font-family:Poppins,sans-serif;font-size:10px;font-weight:800;letter-spacing:0.03em;box-shadow:2px 2px 0 #17352B;white-space:nowrap;${scale}">
          ${orderBadge}
          <span>${safeCode}</span>
        </div>
      `;

      const icon = L.divIcon({
        className: "smart-stand-marker",
        html,
        iconSize: [82, 26],
        iconAnchor: [41, 13],
      });

      const marker = L.marker([stand.lat, stand.lng], {
        icon,
        zIndexOffset: isSelected ? 900 : stopOrder ? 700 : 120,
      }).addTo(layers.stands);

      marker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        onSelectStandRef.current?.(stand);
      });
    };

    if (clusterCandidates.length > 0) {
      const clusters: Array<{ centerPx: L.Point; items: MapStand[] }> = [];

      for (const stand of clusterCandidates) {
        const pt = map.latLngToLayerPoint([stand.lat, stand.lng]);
        let matched = false;
        for (const c of clusters) {
          if (pt.distanceTo(c.centerPx) <= clusterRadiusPx) {
            c.items.push(stand);
            matched = true;
            break;
          }
        }
        if (!matched) {
          clusters.push({ centerPx: pt, items: [stand] });
        }
      }

      for (const c of clusters) {
        if (c.items.length === 1) {
          renderSingleStand(c.items[0]);
          continue;
        }
        const avgLat =
          c.items.reduce((sum, s) => sum + s.lat, 0) / c.items.length;
        const avgLng =
          c.items.reduce((sum, s) => sum + s.lng, 0) / c.items.length;
        const openCount = c.items.filter(
          (s) => s.computedStatus.isOpenNow
        ).length;
        const dotColor = openCount > 0 ? "#17624A" : "#F2A81D";

        const safeUnit = clusterBoothUnit
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

        const html = `
          <div style="display:inline-flex;align-items:center;gap:5px;background:#17352B;color:#FBF3DF;border:2px solid #FFFDF7;border-radius:9999px;padding:4px 9px;font-family:Poppins,sans-serif;font-size:11px;font-weight:800;box-shadow:0 3px 0 rgba(23,53,43,0.45),0 0 0 2px #17352B;white-space:nowrap;">
            <span style="width:7px;height:7px;border-radius:9999px;background:${dotColor};display:inline-block;"></span>
            <span>${c.items.length} ${safeUnit}</span>
          </div>
        `;

        const clusterIcon = L.divIcon({
          className: "smart-stand-marker",
          html,
          iconSize: [78, 28],
          iconAnchor: [39, 14],
        });

        const clusterMarker = L.marker([avgLat, avgLng], {
          icon: clusterIcon,
          zIndexOffset: 240,
        }).addTo(layers.stands);

        clusterMarker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          const bounds = L.latLngBounds(
            c.items.map((s) => [s.lat, s.lng] as L.LatLngExpression)
          );
          if (bounds.isValid()) {
            map.fitBounds(bounds, {
              padding: [52, 52],
              maxZoom: Math.max(currentZoom + 2, 17),
              animate: true,
            });
          } else {
            map.setView([avgLat, avgLng], Math.min(currentZoom + 2, 18), {
              animate: true,
            });
          }
        });
      }
    }

    for (const stand of pinnedStands) {
      renderSingleStand(stand);
    }
  }, [stands, selectedStandCode, routeStopOrder, currentZoom, pickLocationMode, clusterBoothUnit]);

  // Render User Position Marker
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;

    layers.user.clearLayers();
    if (!userPosition) return;

    const html = `
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <div class="user-gps-pulse" style="position:absolute;inset:0;border-radius:9999px;background:#C7432B;opacity:0.4;"></div>
        <div style="position:relative;width:16px;height:16px;border-radius:9999px;background:#C7432B;border:2.5px solid #FFFDF7;box-shadow:0 0 0 2px #17352B;"></div>
      </div>
    `;

    const userIcon = L.divIcon({
      className: "smart-user-marker",
      html,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    L.marker(userPosition, { icon: userIcon, zIndexOffset: 1000 })
      .bindTooltip(youAreHereLabel, {
        permanent: false,
        direction: "top",
      })
      .addTo(layers.user);
  }, [userPosition, youAreHereLabel]);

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
      color: "#17352B",
      weight: 8,
      opacity: 0.9,
      lineJoin: "round",
      lineCap: "round",
    }).addTo(layers.route);

    // Inner vibrant red pedestrian path
    const routeLine = L.polyline(routeCoords, {
      color: "#C7432B",
      weight: 4.5,
      opacity: 1,
      dashArray: "10 8",
      lineJoin: "round",
      lineCap: "round",
    }).addTo(layers.route);

    const routeKey = selectedStandCode ?? "__route__";
    if (hasFitRouteForRef.current !== routeKey) {
      hasFitRouteForRef.current = routeKey;
      const isMobile = window.innerWidth < 1024;
      map.fitBounds(routeLine.getBounds(), {
        paddingTopLeft: isMobile ? [28, 96] : [55, 55],
        paddingBottomRight: isMobile ? [28, 210] : [55, 55],
        maxZoom: 17,
      });
    }
  }, [routeCoords, selectedStandCode]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[260px] isolate relative z-0"
      aria-label={mapAriaLabel}
    />
  );
}

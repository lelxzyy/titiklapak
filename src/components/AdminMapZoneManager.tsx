"use client";

import React, { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Edit3,
  Eraser,
  Layers,
  LocateFixed,
  MapPin,
  Pentagon,
  Plus,
  Power,
  RotateCcw,
  Route,
  Save,
  Square,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type { LatLng } from "@/lib/sunmor-graph";
import type {
  GeoEditorMode,
  GeoEditorStandDot,
} from "@/components/AdminGeoEditorMap";
import {
  buildCorridorPolygon,
  buildSquarePolygon,
  computePolygonAreaSqm,
  computePolygonCentroid,
  formatPolygonJson,
  parsePolygonPoints,
  polygonsOverlap,
  roundCoord,
  suggestNextZoneCode,
  ZONE_COLOR_PRESETS,
} from "@/lib/geo-editor";
import { useLanguage } from "@/lib/i18n";

const AdminGeoEditorMap = dynamic(
  () => import("@/components/AdminGeoEditorMap"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[380px] flex items-center justify-center bg-[#FBF3DF] text-xs font-bold text-[#17352B]/70">
        Memuat editor peta interaktif...
      </div>
    ),
  }
);

export interface AdminLocationItem {
  id: string;
  slug: string;
  name: string;
  city: string;
  description?: string;
  centerLat: number;
  centerLng: number;
  defaultZoom?: number;
  boundaryJson?: string;
  isActive?: boolean | null;
  _count: { stands: number; zones: number };
}

export interface AdminZoneItem {
  id: string;
  code: string;
  name: string;
  description: string;
  color: string;
  polygonJson: string;
  centerLat: number;
  centerLng: number;
  locationId: string | null;
  isActive?: boolean | null;
  location?: { name: string; slug: string } | null;
  _count: { stands: number };
}

export interface AdminStandRef {
  id: string;
  code: string;
  name: string;
  lat: number;
  lng: number;
  location: { id: string; slug: string; name: string } | null;
  zone: { id: string; code: string; name: string; locationId: string | null };
}

export interface AdminConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface AdminMapZoneManagerProps {
  locations: AdminLocationItem[];
  zones: AdminZoneItem[];
  stands: AdminStandRef[];
  fallbackBoundary?: { id: string; name: string; polygonJson: string } | null;
  onReload: () => Promise<void>;
  notify: (
    msg: string,
    undo?: { label: string; run: () => Promise<void> }
  ) => void;
  recordLog: (summary: string) => void;
  onOpenConfirm: (dialog: AdminConfirmRequest) => void;
}

type LeftWorkspaceTab = "zones" | "boundary" | "edit-location";
type MapTaskTarget =
  | "new-location-pin"
  | "edit-location-pin"
  | "new-zone"
  | "edit-zone"
  | "edit-boundary";
type ShapeTool = "polygon" | "corridor";

function formatAreaLabel(sqm: number): string {
  if (sqm <= 0) return "0 m²";
  if (sqm >= 10_000) return `${(sqm / 10_000).toFixed(2)} ha`;
  return `${sqm.toLocaleString("id-ID")} m²`;
}

export function AdminMapZoneManager({
  locations,
  zones,
  stands,
  fallbackBoundary = null,
  onReload,
  notify,
  recordLog,
  onOpenConfirm,
}: AdminMapZoneManagerProps) {
  const { t, lang } = useLanguage();

  // Selected location & synchronized filters
  const [selectedLocSlug, setSelectedLocSlug] = useState<string>(
    locations[0]?.slug ?? "sunmor-ugm"
  );
  const [zoneFilterMode, setZoneFilterMode] = useState<"selected" | "all">(
    "selected"
  );
  const [leftTab, setLeftTab] = useState<LeftWorkspaceTab>("zones");

  // Map view controls
  const [baseLayer, setBaseLayer] = useState<"road" | "satellite">("road");
  const [showRefStands, setShowRefStands] = useState(true);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [focusBoundsOverride, setFocusBoundsOverride] = useState<
    LatLng[] | null
  >(null);

  // Active map editing context
  const [mapTask, setMapTask] = useState<MapTaskTarget>("new-zone");
  const [shapeTool, setShapeTool] = useState<ShapeTool>("polygon");
  const [deleteVertexMode, setDeleteVertexMode] = useState(false);

  // New location form state
  const [showNewLocForm, setShowNewLocForm] = useState(false);
  const [savingNewLoc, setSavingNewLoc] = useState(false);
  const [newLoc, setNewLoc] = useState({
    name: "",
    city: "Yogyakarta",
    description: "",
    centerLat: "",
    centerLng: "",
    defaultZoom: "16",
  });

  const initialLocation = locations[0] ?? null;

  // Edit existing location form state
  const [savingEditLoc, setSavingEditLoc] = useState(false);
  const [editLocForm, setEditLocForm] = useState(() => ({
    id: initialLocation?.id ?? "",
    name: initialLocation?.name ?? "",
    city: initialLocation?.city ?? "",
    description: initialLocation?.description ?? "",
    centerLat: initialLocation ? String(initialLocation.centerLat) : "",
    centerLng: initialLocation ? String(initialLocation.centerLng) : "",
    defaultZoom: String(initialLocation?.defaultZoom ?? 16),
  }));

  // New zone form + draft shape state
  const [showNewZoneForm, setShowNewZoneForm] = useState(false);
  const [savingNewZone, setSavingNewZone] = useState(false);
  const [newZone, setNewZone] = useState(() => {
    const locZones = initialLocation
      ? zones.filter((z) => z.locationId === initialLocation.id)
      : [];
    const nextCode = initialLocation
      ? suggestNextZoneCode(
          initialLocation.name || initialLocation.slug,
          locZones.map((z) => z.code),
          zones.map((z) => z.code)
        )
      : "";
    return {
      code: nextCode,
      name: "",
      description: "",
      locationId: initialLocation?.id ?? "",
      color: "#C7432B",
    };
  });
  const [newZonePoly, setNewZonePoly] = useState<LatLng[]>([]);
  const [newZonePolyHistory, setNewZonePolyHistory] = useState<LatLng[][]>([]);
  const [newZoneCorridor, setNewZoneCorridor] = useState<LatLng[]>([]);
  const [newZoneCorridorHistory, setNewZoneCorridorHistory] = useState<
    LatLng[][]
  >([]);
  const [newZoneCorridorWidth, setNewZoneCorridorWidth] = useState(16);
  const [showNewZoneJson, setShowNewZoneJson] = useState(false);
  const [newZoneJsonDraft, setNewZoneJsonDraft] = useState("");
  const [newZoneJsonError, setNewZoneJsonError] = useState<string | null>(null);

  // Edit existing zone state (metadata + shape on live map)
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [savingEditZone, setSavingEditZone] = useState(false);
  const [editZoneForm, setEditZoneForm] = useState({
    name: "",
    description: "",
    color: "#C7432B",
  });
  const [editZonePoly, setEditZonePoly] = useState<LatLng[]>([]);
  const [editZonePolyHistory, setEditZonePolyHistory] = useState<LatLng[][]>(
    []
  );
  const [editZoneCorridor, setEditZoneCorridor] = useState<LatLng[]>([]);
  const [editZoneCorridorHistory, setEditZoneCorridorHistory] = useState<
    LatLng[][]
  >([]);
  const [editZoneCorridorWidth, setEditZoneCorridorWidth] = useState(16);
  const [showEditZoneJson, setShowEditZoneJson] = useState(false);
  const [editZoneJsonDraft, setEditZoneJsonDraft] = useState("");
  const [editZoneJsonError, setEditZoneJsonError] = useState<string | null>(
    null
  );

  // Per-location boundary editor state
  const [savingBoundary, setSavingBoundary] = useState(false);
  const [boundaryPoly, setBoundaryPoly] = useState<LatLng[]>(() =>
    parsePolygonPoints(
      initialLocation?.boundaryJson || fallbackBoundary?.polygonJson || ""
    )
  );
  const [boundaryPolyHistory, setBoundaryPolyHistory] = useState<LatLng[][]>(
    []
  );
  const [boundaryCorridor, setBoundaryCorridor] = useState<LatLng[]>([]);
  const [boundaryCorridorHistory, setBoundaryCorridorHistory] = useState<
    LatLng[][]
  >([]);
  const [boundaryCorridorWidth, setBoundaryCorridorWidth] = useState(32);
  const [showBoundaryJson, setShowBoundaryJson] = useState(false);
  const [boundaryJsonDraft, setBoundaryJsonDraft] = useState(() => {
    const pts = parsePolygonPoints(
      initialLocation?.boundaryJson || fallbackBoundary?.polygonJson || ""
    );
    return pts.length > 0 ? formatPolygonJson(pts) : "";
  });
  const [boundaryJsonError, setBoundaryJsonError] = useState<string | null>(
    null
  );

  const selectedLocation = useMemo(
    () =>
      locations.find((l) => l.slug === selectedLocSlug) ??
      locations[0] ??
      null,
    [locations, selectedLocSlug]
  );

  const syncForLocation = useCallback(
    (loc: AdminLocationItem) => {
      setEditLocForm({
        id: loc.id,
        name: loc.name,
        city: loc.city,
        description: loc.description ?? "",
        centerLat: String(loc.centerLat),
        centerLng: String(loc.centerLng),
        defaultZoom: String(loc.defaultZoom ?? 16),
      });

      const parsedBoundary = parsePolygonPoints(
        loc.boundaryJson || fallbackBoundary?.polygonJson || ""
      );
      setBoundaryPoly(parsedBoundary);
      setBoundaryPolyHistory([]);
      setBoundaryCorridor([]);
      setBoundaryCorridorHistory([]);
      setBoundaryJsonDraft(
        parsedBoundary.length > 0 ? formatPolygonJson(parsedBoundary) : ""
      );
      setBoundaryJsonError(null);

      const locZones = zones.filter((z) => z.locationId === loc.id);
      const nextCode = suggestNextZoneCode(
        loc.name || loc.slug,
        locZones.map((z) => z.code),
        zones.map((z) => z.code)
      );
      setNewZone((prev) => ({
        ...prev,
        locationId: loc.id,
        code: prev.name.trim() ? prev.code : nextCode,
      }));
      // Reset draft geometry from previous area so coordinates never leak across locations
      if (loc.id !== selectedLocation?.id) {
        setNewZonePoly([]);
        setNewZonePolyHistory([]);
        setNewZoneCorridor([]);
        setNewZoneCorridorHistory([]);
        setNewZoneJsonDraft("");
        setNewZoneJsonError(null);
      }
    },
    [fallbackBoundary?.polygonJson, zones, selectedLocation?.id]
  );

  // Zones belonging to selected location
  const locationZones = useMemo(
    () =>
      selectedLocation
        ? zones.filter((z) => z.locationId === selectedLocation.id)
        : zones,
    [zones, selectedLocation]
  );

  const visibleZoneList = useMemo(
    () => (zoneFilterMode === "all" ? zones : locationZones),
    [zoneFilterMode, zones, locationZones]
  );

  // Reference stands in selected location for map context
  const referenceStands: GeoEditorStandDot[] = useMemo(() => {
    if (!selectedLocation) return [];
    return stands
      .filter(
        (s) =>
          s.location?.id === selectedLocation.id ||
          s.zone.locationId === selectedLocation.id
      )
      .map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        zoneCode: s.zone.code,
      }));
  }, [stands, selectedLocation]);

  // Saved boundary polygon of selected location (for map frame)
  const savedLocationBoundary = useMemo(() => {
    const raw =
      selectedLocation?.boundaryJson || fallbackBoundary?.polygonJson || "";
    return parsePolygonPoints(raw);
  }, [selectedLocation?.boundaryJson, fallbackBoundary?.polygonJson]);

  // Effective polygon for current new-zone / edit-zone / boundary task
  const effectiveNewZonePolygon = useMemo(() => {
    if (mapTask === "new-zone" && shapeTool === "corridor") {
      return buildCorridorPolygon(newZoneCorridor, newZoneCorridorWidth);
    }
    return newZonePoly;
  }, [
    mapTask,
    shapeTool,
    newZoneCorridor,
    newZoneCorridorWidth,
    newZonePoly,
  ]);

  const effectiveEditZonePolygon = useMemo(() => {
    if (mapTask === "edit-zone" && shapeTool === "corridor") {
      return buildCorridorPolygon(editZoneCorridor, editZoneCorridorWidth);
    }
    return editZonePoly;
  }, [
    mapTask,
    shapeTool,
    editZoneCorridor,
    editZoneCorridorWidth,
    editZonePoly,
  ]);

  const effectiveBoundaryPolygon = useMemo(() => {
    if (mapTask === "edit-boundary" && shapeTool === "corridor") {
      return buildCorridorPolygon(boundaryCorridor, boundaryCorridorWidth);
    }
    return boundaryPoly;
  }, [
    mapTask,
    shapeTool,
    boundaryCorridor,
    boundaryCorridorWidth,
    boundaryPoly,
  ]);

  // Detect overlap with sibling active zones in the same location
  const overlappingZoneCodes = useMemo(() => {
    let targetPoly: LatLng[] = [];
    let excludeId: string | null = null;
    let targetLocId: string | null = selectedLocation?.id ?? null;

    if (mapTask === "new-zone") {
      targetPoly = effectiveNewZonePolygon;
      targetLocId = newZone.locationId || selectedLocation?.id || null;
    } else if (mapTask === "edit-zone" && editingZoneId) {
      targetPoly = effectiveEditZonePolygon;
      excludeId = editingZoneId;
      const zObj = zones.find((z) => z.id === editingZoneId);
      targetLocId = zObj?.locationId ?? selectedLocation?.id ?? null;
    } else {
      return [];
    }

    if (targetPoly.length < 3) return [];

    const siblingZones = zones.filter(
      (z) =>
        z.isActive !== false &&
        z.id !== excludeId &&
        (!targetLocId || z.locationId === targetLocId)
    );

    const hits: string[] = [];
    for (const sib of siblingZones) {
      const sibPoly = parsePolygonPoints(sib.polygonJson);
      if (sibPoly.length >= 3 && polygonsOverlap(targetPoly, sibPoly)) {
        hits.push(sib.code);
      }
    }
    return hits;
  }, [
    mapTask,
    effectiveNewZonePolygon,
    effectiveEditZonePolygon,
    editingZoneId,
    newZone.locationId,
    selectedLocation?.id,
    zones,
  ]);

  // Select a location card cleanly
  const handleSelectLocation = useCallback(
    (loc: AdminLocationItem) => {
      setSelectedLocSlug(loc.slug);
      syncForLocation(loc);
      setFocusBoundsOverride(null);
      setRecenterNonce((n) => n + 1);
      setDeleteVertexMode(false);
      if (editingZoneId) {
        const edited = zones.find((z) => z.id === editingZoneId);
        if (edited && edited.locationId !== loc.id) {
          setEditingZoneId(null);
          if (mapTask === "edit-zone") setMapTask("new-zone");
        }
      }
    },
    [editingZoneId, zones, mapTask, syncForLocation]
  );

  // Switch left workspace tabs smoothly
  const openZonesTab = useCallback(() => {
    setLeftTab("zones");
    setDeleteVertexMode(false);
    if (editingZoneId) {
      setMapTask("edit-zone");
    } else if (showNewZoneForm) {
      setMapTask("new-zone");
    } else {
      setMapTask("new-zone");
    }
  }, [editingZoneId, showNewZoneForm]);

  const openBoundaryTab = useCallback(() => {
    if (selectedLocation) {
      const parsedBoundary = parsePolygonPoints(
        selectedLocation.boundaryJson || fallbackBoundary?.polygonJson || ""
      );
      setBoundaryPoly(parsedBoundary);
      setBoundaryPolyHistory([]);
      setBoundaryCorridor([]);
      setBoundaryCorridorHistory([]);
      setBoundaryJsonDraft(
        parsedBoundary.length > 0 ? formatPolygonJson(parsedBoundary) : ""
      );
      setBoundaryJsonError(null);
    }
    setLeftTab("boundary");
    setEditingZoneId(null);
    setMapTask("edit-boundary");
    setShapeTool("polygon");
    setDeleteVertexMode(false);
    setFocusBoundsOverride(null);
    setRecenterNonce((n) => n + 1);
  }, [selectedLocation, fallbackBoundary?.polygonJson]);

  const openEditLocationTab = useCallback(
    (loc?: AdminLocationItem) => {
      const target = loc ?? selectedLocation;
      if (target) {
        setSelectedLocSlug(target.slug);
        syncForLocation(target);
      }
      setLeftTab("edit-location");
      setEditingZoneId(null);
      setMapTask("edit-location-pin");
      setDeleteVertexMode(false);
      setFocusBoundsOverride(null);
      setRecenterNonce((n) => n + 1);
    },
    [selectedLocation, syncForLocation]
  );

  // Start creating a new zone
  const handleStartNewZone = useCallback(() => {
    setLeftTab("zones");
    setEditingZoneId(null);
    setShowNewZoneForm(true);
    setMapTask("new-zone");
    setShapeTool("polygon");
    setDeleteVertexMode(false);
    const targetLoc = selectedLocation;
    if (targetLoc) {
      const locZones = zones.filter((z) => z.locationId === targetLoc.id);
      const nextCode = suggestNextZoneCode(
        targetLoc.name || targetLoc.slug,
        locZones.map((z) => z.code),
        zones.map((z) => z.code)
      );
      setNewZone((prev) => ({
        ...prev,
        locationId: targetLoc.id,
        code: prev.code.trim() || nextCode,
      }));
    }
  }, [selectedLocation, zones]);

  // Start editing an existing zone (both metadata & polygon shape on map)
  const handleStartEditZone = useCallback(
    (zone: AdminZoneItem) => {
      // Switch to zone's location if viewing another location
      if (zone.locationId) {
        const parentLoc = locations.find((l) => l.id === zone.locationId);
        if (parentLoc && parentLoc.slug !== selectedLocSlug) {
          setSelectedLocSlug(parentLoc.slug);
          syncForLocation(parentLoc);
        }
      }
      const pts = parsePolygonPoints(zone.polygonJson);
      setLeftTab("zones");
      setShowNewZoneForm(false);
      setEditingZoneId(zone.id);
      setEditZoneForm({
        name: zone.name,
        description: zone.description ?? "",
        color: zone.color || "#C7432B",
      });
      setEditZonePoly(pts);
      setEditZonePolyHistory([]);
      setEditZoneCorridor([]);
      setEditZoneCorridorHistory([]);
      setEditZoneJsonDraft(pts.length > 0 ? formatPolygonJson(pts) : "");
      setEditZoneJsonError(null);
      setShowEditZoneJson(false);
      setMapTask("edit-zone");
      setShapeTool("polygon");
      setDeleteVertexMode(false);
      setFocusBoundsOverride(pts.length >= 3 ? pts : null);
      setRecenterNonce((n) => n + 1);
    },
    [locations, selectedLocSlug, syncForLocation]
  );

  const handleCancelEditZone = useCallback(() => {
    setEditingZoneId(null);
    setDeleteVertexMode(false);
    setFocusBoundsOverride(null);
    setMapTask("new-zone");
  }, []);

  // Active shape getters & setters for unified map canvas toolbar
  const activeDraftPolygon = useMemo(() => {
    if (mapTask === "edit-zone") return editZonePoly;
    if (mapTask === "edit-boundary") return boundaryPoly;
    return newZonePoly;
  }, [mapTask, editZonePoly, boundaryPoly, newZonePoly]);

  const activeCorridorPath = useMemo(() => {
    if (mapTask === "edit-zone") return editZoneCorridor;
    if (mapTask === "edit-boundary") return boundaryCorridor;
    return newZoneCorridor;
  }, [mapTask, editZoneCorridor, boundaryCorridor, newZoneCorridor]);

  const activeCorridorWidth = useMemo(() => {
    if (mapTask === "edit-zone") return editZoneCorridorWidth;
    if (mapTask === "edit-boundary") return boundaryCorridorWidth;
    return newZoneCorridorWidth;
  }, [
    mapTask,
    editZoneCorridorWidth,
    boundaryCorridorWidth,
    newZoneCorridorWidth,
  ]);

  const setActiveCorridorWidth = useCallback(
    (w: number) => {
      if (mapTask === "edit-zone") setEditZoneCorridorWidth(w);
      else if (mapTask === "edit-boundary") setBoundaryCorridorWidth(w);
      else setNewZoneCorridorWidth(w);
    },
    [mapTask]
  );

  const handleChangeActivePolygon = useCallback(
    (next: LatLng[]) => {
      if (mapTask === "edit-zone") {
        setEditZonePolyHistory((h) => [...h.slice(-24), editZonePoly]);
        setEditZonePoly(next);
        setEditZoneJsonDraft(next.length > 0 ? formatPolygonJson(next) : "");
        setEditZoneJsonError(null);
      } else if (mapTask === "edit-boundary") {
        setBoundaryPolyHistory((h) => [...h.slice(-24), boundaryPoly]);
        setBoundaryPoly(next);
        setBoundaryJsonDraft(next.length > 0 ? formatPolygonJson(next) : "");
        setBoundaryJsonError(null);
      } else {
        // Auto-open new zone form if admin starts clicking on the map
        if (!showNewZoneForm && leftTab === "zones") {
          setShowNewZoneForm(true);
          if (selectedLocation) {
            const locZones = zones.filter(
              (z) => z.locationId === selectedLocation.id
            );
            const nextCode = suggestNextZoneCode(
              selectedLocation.name || selectedLocation.slug,
              locZones.map((z) => z.code),
              zones.map((z) => z.code)
            );
            setNewZone((prev) => ({
              ...prev,
              locationId: prev.locationId || selectedLocation.id,
              code: prev.code.trim() || nextCode,
            }));
          }
        }
        setNewZonePolyHistory((h) => [...h.slice(-24), newZonePoly]);
        setNewZonePoly(next);
        setNewZoneJsonDraft(next.length > 0 ? formatPolygonJson(next) : "");
        setNewZoneJsonError(null);
      }
    },
    [
      mapTask,
      editZonePoly,
      boundaryPoly,
      newZonePoly,
      showNewZoneForm,
      leftTab,
      selectedLocation,
      zones,
    ]
  );

  const handleChangeActiveCorridor = useCallback(
    (next: LatLng[]) => {
      if (mapTask === "edit-zone") {
        setEditZoneCorridorHistory((h) => [...h.slice(-24), editZoneCorridor]);
        setEditZoneCorridor(next);
        const buffered = buildCorridorPolygon(next, editZoneCorridorWidth);
        if (buffered.length >= 3) {
          setEditZoneJsonDraft(formatPolygonJson(buffered));
          setEditZoneJsonError(null);
        }
      } else if (mapTask === "edit-boundary") {
        setBoundaryCorridorHistory((h) => [...h.slice(-24), boundaryCorridor]);
        setBoundaryCorridor(next);
        const buffered = buildCorridorPolygon(next, boundaryCorridorWidth);
        if (buffered.length >= 3) {
          setBoundaryJsonDraft(formatPolygonJson(buffered));
          setBoundaryJsonError(null);
        }
      } else {
        if (!showNewZoneForm && leftTab === "zones") {
          setShowNewZoneForm(true);
          if (selectedLocation) {
            const locZones = zones.filter(
              (z) => z.locationId === selectedLocation.id
            );
            const nextCode = suggestNextZoneCode(
              selectedLocation.name || selectedLocation.slug,
              locZones.map((z) => z.code),
              zones.map((z) => z.code)
            );
            setNewZone((prev) => ({
              ...prev,
              locationId: prev.locationId || selectedLocation.id,
              code: prev.code.trim() || nextCode,
            }));
          }
        }
        setNewZoneCorridorHistory((h) => [...h.slice(-24), newZoneCorridor]);
        setNewZoneCorridor(next);
        const buffered = buildCorridorPolygon(next, newZoneCorridorWidth);
        if (buffered.length >= 3) {
          setNewZoneJsonDraft(formatPolygonJson(buffered));
          setNewZoneJsonError(null);
        }
      }
    },
    [
      mapTask,
      editZoneCorridor,
      editZoneCorridorWidth,
      boundaryCorridor,
      boundaryCorridorWidth,
      newZoneCorridor,
      newZoneCorridorWidth,
      showNewZoneForm,
      leftTab,
      selectedLocation,
      zones,
    ]
  );

  // Convert active corridor into editable polygon vertices (for obstacle fine-tuning!)
  const handleConvertCorridorToPolygon = useCallback(() => {
    const buffered = buildCorridorPolygon(
      activeCorridorPath,
      activeCorridorWidth
    );
    if (buffered.length < 3) {
      notify(
        lang === "en"
          ? "Click at least 2 points along the road first."
          : "Klik minimal 2 titik mengikuti alur jalan terlebih dahulu."
      );
      return;
    }
    handleChangeActivePolygon(buffered);
    if (mapTask === "edit-zone") setEditZoneCorridor([]);
    else if (mapTask === "edit-boundary") setBoundaryCorridor([]);
    else setNewZoneCorridor([]);
    setShapeTool("polygon");
    setDeleteVertexMode(false);
    notify(
      lang === "en"
        ? `Converted to ${buffered.length}-vertex polygon. Drag any corner to avoid obstacles.`
        : `Koridor diubah ke poligon (${buffered.length} titik). Geser sudut mana pun untuk menghindari rintangan.`
    );
  }, [
    activeCorridorPath,
    activeCorridorWidth,
    handleChangeActivePolygon,
    mapTask,
    notify,
    lang,
  ]);

  // Quick square generator centered on current location (fallback helper)
  const handleGenerateQuickSquare = useCallback(
    (halfMeters: number) => {
      const centerLat = selectedLocation?.centerLat ?? -7.7705;
      const centerLng = selectedLocation?.centerLng ?? 110.3837;
      const sq = buildSquarePolygon(centerLat, centerLng, halfMeters);
      handleChangeActivePolygon(sq);
      setShapeTool("polygon");
      setDeleteVertexMode(false);
      notify(
        lang === "en"
          ? "Quick box generated. Drag corners or (+) midpoints to adjust shape."
          : "Kotak cepat dibuat di pusat kawasan. Geser sudut atau (+) untuk menyesuaikan bentuk."
      );
    },
    [selectedLocation, handleChangeActivePolygon, notify, lang]
  );

  // Undo last vertex/corridor edit
  const canUndoActive = useMemo(() => {
    if (shapeTool === "corridor") {
      if (mapTask === "edit-zone") return editZoneCorridorHistory.length > 0;
      if (mapTask === "edit-boundary")
        return boundaryCorridorHistory.length > 0;
      return newZoneCorridorHistory.length > 0;
    }
    if (mapTask === "edit-zone") return editZonePolyHistory.length > 0;
    if (mapTask === "edit-boundary") return boundaryPolyHistory.length > 0;
    return newZonePolyHistory.length > 0;
  }, [
    shapeTool,
    mapTask,
    editZoneCorridorHistory.length,
    boundaryCorridorHistory.length,
    newZoneCorridorHistory.length,
    editZonePolyHistory.length,
    boundaryPolyHistory.length,
    newZonePolyHistory.length,
  ]);

  const handleUndoActive = useCallback(() => {
    if (shapeTool === "corridor") {
      if (mapTask === "edit-zone" && editZoneCorridorHistory.length > 0) {
        const prev =
          editZoneCorridorHistory[editZoneCorridorHistory.length - 1];
        setEditZoneCorridorHistory((h) => h.slice(0, -1));
        setEditZoneCorridor(prev);
      } else if (
        mapTask === "edit-boundary" &&
        boundaryCorridorHistory.length > 0
      ) {
        const prev =
          boundaryCorridorHistory[boundaryCorridorHistory.length - 1];
        setBoundaryCorridorHistory((h) => h.slice(0, -1));
        setBoundaryCorridor(prev);
      } else if (newZoneCorridorHistory.length > 0) {
        const prev = newZoneCorridorHistory[newZoneCorridorHistory.length - 1];
        setNewZoneCorridorHistory((h) => h.slice(0, -1));
        setNewZoneCorridor(prev);
      }
      return;
    }

    if (mapTask === "edit-zone" && editZonePolyHistory.length > 0) {
      const prev = editZonePolyHistory[editZonePolyHistory.length - 1];
      setEditZonePolyHistory((h) => h.slice(0, -1));
      setEditZonePoly(prev);
      setEditZoneJsonDraft(prev.length > 0 ? formatPolygonJson(prev) : "");
    } else if (mapTask === "edit-boundary" && boundaryPolyHistory.length > 0) {
      const prev = boundaryPolyHistory[boundaryPolyHistory.length - 1];
      setBoundaryPolyHistory((h) => h.slice(0, -1));
      setBoundaryPoly(prev);
      setBoundaryJsonDraft(prev.length > 0 ? formatPolygonJson(prev) : "");
    } else if (newZonePolyHistory.length > 0) {
      const prev = newZonePolyHistory[newZonePolyHistory.length - 1];
      setNewZonePolyHistory((h) => h.slice(0, -1));
      setNewZonePoly(prev);
      setNewZoneJsonDraft(prev.length > 0 ? formatPolygonJson(prev) : "");
    }
  }, [
    shapeTool,
    mapTask,
    editZoneCorridorHistory,
    boundaryCorridorHistory,
    newZoneCorridorHistory,
    editZonePolyHistory,
    boundaryPolyHistory,
    newZonePolyHistory,
  ]);

  // Clear active shape points
  const handleClearActive = useCallback(() => {
    setDeleteVertexMode(false);
    if (shapeTool === "corridor") {
      handleChangeActiveCorridor([]);
    } else {
      handleChangeActivePolygon([]);
    }
  }, [shapeTool, handleChangeActiveCorridor, handleChangeActivePolygon]);

  // Restore saved polygon (for edit-zone or edit-boundary)
  const handleResetToSaved = useCallback(() => {
    setDeleteVertexMode(false);
    setShapeTool("polygon");
    if (mapTask === "edit-zone" && editingZoneId) {
      const existing = zones.find((z) => z.id === editingZoneId);
      if (existing) {
        const pts = parsePolygonPoints(existing.polygonJson);
        handleChangeActivePolygon(pts);
        setEditZoneCorridor([]);
      }
    } else if (mapTask === "edit-boundary") {
      handleChangeActivePolygon(savedLocationBoundary);
      setBoundaryCorridor([]);
    }
  }, [
    mapTask,
    editingZoneId,
    zones,
    savedLocationBoundary,
    handleChangeActivePolygon,
  ]);

  // Pick-point callback for location center
  const handlePickLocationPoint = useCallback(
    (lat: number, lng: number) => {
      const latStr = roundCoord(lat, 6).toFixed(6);
      const lngStr = roundCoord(lng, 6).toFixed(6);
      if (mapTask === "edit-location-pin") {
        setEditLocForm((prev) => ({
          ...prev,
          centerLat: latStr,
          centerLng: lngStr,
        }));
        notify(`Titik pusat kawasan diperbarui: ${latStr}, ${lngStr}`);
      } else {
        setShowNewLocForm(true);
        setNewLoc((prev) => ({
          ...prev,
          centerLat: latStr,
          centerLng: lngStr,
        }));
        notify(`Titik kawasan baru diisi: ${latStr}, ${lngStr}`);
      }
    },
    [mapTask, notify]
  );

  // Apply raw JSON edit in advanced mode
  const handleApplyRawJson = useCallback(
    (target: "new-zone" | "edit-zone" | "edit-boundary", raw: string) => {
      const setErr =
        target === "new-zone"
          ? setNewZoneJsonError
          : target === "edit-zone"
          ? setEditZoneJsonError
          : setBoundaryJsonError;
      const setDraft =
        target === "new-zone"
          ? setNewZoneJsonDraft
          : target === "edit-zone"
          ? setEditZoneJsonDraft
          : setBoundaryJsonDraft;

      setDraft(raw);
      const trimmed = raw.trim();
      if (!trimmed) {
        setErr("Masukkan minimal 3 titik koordinat [[lat, lng], ...].");
        return;
      }
      const pts = parsePolygonPoints(trimmed);
      if (pts.length < 3) {
        setErr(
          lang === "en"
            ? "Invalid JSON or fewer than 3 valid [lat, lng] coordinates."
            : "Format JSON belum valid atau kurang dari 3 titik [lat, lng]."
        );
        return;
      }
      setErr(null);
      setShapeTool("polygon");
      if (target === "new-zone") {
        setNewZonePoly(pts);
      } else if (target === "edit-zone") {
        setEditZonePoly(pts);
      } else {
        setBoundaryPoly(pts);
      }
    },
    [lang]
  );

  // ---------------- CRUD HANDLERS ----------------

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    const lat = Number(newLoc.centerLat);
    const lng = Number(newLoc.centerLng);
    const zoom = Number(newLoc.defaultZoom || "16");
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      notify(
        lang === "en"
          ? "Click the map or enter valid Latitude and Longitude."
          : "Klik peta atau masukkan Latitude & Longitude yang valid."
      );
      return;
    }

    setSavingNewLoc(true);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newLoc.name.trim(),
          city: newLoc.city.trim(),
          description: newLoc.description.trim(),
          centerLat: lat,
          centerLng: lng,
          defaultZoom: zoom,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.location) {
        recordLog(`Kawasan baru ditambahkan: ${json.location.name}`);
        setNewLoc({
          name: "",
          city: "Yogyakarta",
          description: "",
          centerLat: "",
          centerLng: "",
          defaultZoom: "16",
        });
        setShowNewLocForm(false);
        setSelectedLocSlug(json.location.slug);
        syncForLocation({
          ...json.location,
          _count: { stands: 0, zones: 0 },
        });
        setLeftTab("boundary");
        setMapTask("edit-boundary");
        setShapeTool("polygon");
        setFocusBoundsOverride(null);
        setRecenterNonce((n) => n + 1);
        notify(
          `${t("aToastAreaAdded", { name: json.location.name })} Silakan sesuaikan batas kawasannya di peta.`
        );
        await onReload();
      } else {
        notify(json.error || t("aToastAreaAddFail"));
      }
    } finally {
      setSavingNewLoc(false);
    }
  }

  async function handleSaveEditLocation(e: React.FormEvent) {
    e.preventDefault();
    if (!editLocForm.id) return;
    const lat = Number(editLocForm.centerLat);
    const lng = Number(editLocForm.centerLng);
    const zoom = Number(editLocForm.defaultZoom || "16");
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      notify("Koordinat pusat kawasan tidak valid.");
      return;
    }

    setSavingEditLoc(true);
    try {
      const res = await fetch(`/api/locations/${editLocForm.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editLocForm.name.trim(),
          city: editLocForm.city.trim(),
          description: editLocForm.description.trim(),
          centerLat: lat,
          centerLng: lng,
          defaultZoom: zoom,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        recordLog(`Info kawasan diperbarui: ${editLocForm.name.trim()}`);
        notify(`Informasi kawasan "${editLocForm.name.trim()}" disimpan.`);
        await onReload();
      } else {
        notify(json.error || "Gagal menyimpan info kawasan.");
      }
    } finally {
      setSavingEditLoc(false);
    }
  }

  async function toggleLocationActive(
    locId: string,
    locName: string,
    nextActive: boolean,
    skipUndo = false
  ) {
    const res = await fetch(`/api/locations/${locId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextActive }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(json.error || "Gagal mengubah status kawasan.");
      return;
    }
    recordLog(
      `Kawasan "${locName}" ${nextActive ? "diaktifkan" : "dinonaktifkan"}`
    );
    notify(
      nextActive
        ? `Kawasan "${locName}" kembali aktif di publik.`
        : `Kawasan "${locName}" dinonaktifkan dari publik.`,
      !skipUndo
        ? {
            label: lang === "en" ? "Undo" : "Urungkan",
            run: async () => {
              await toggleLocationActive(locId, locName, !nextActive, true);
            },
          }
        : undefined
    );
    await onReload();
  }

  function requestToggleLocationActive(loc: AdminLocationItem) {
    const currentlyActive = loc.isActive !== false;
    if (!currentlyActive) {
      void toggleLocationActive(loc.id, loc.name, true);
      return;
    }
    const activeCount = locations.filter((l) => l.isActive !== false).length;
    if (activeCount <= 1) {
      notify("Minimal harus ada 1 kawasan Sunmor yang aktif.");
      return;
    }
    onOpenConfirm({
      title: `Nonaktifkan ${loc.name}?`,
      message: `Kawasan "${loc.name}" (${loc._count.zones} zona, ${loc._count.stands} booth) akan disembunyikan sementara dari Beranda, Katalog, Peta, Budget Hunter, Quest, dan Titi AI tanpa menghapus datanya.`,
      confirmLabel: "Ya, Nonaktifkan",
      danger: true,
      onConfirm: () => toggleLocationActive(loc.id, loc.name, false),
    });
  }

  function requestDeleteLocation(loc: AdminLocationItem) {
    if (locations.length <= 1) {
      notify("Minimal harus tersisa 1 kawasan di sistem.");
      return;
    }
    const otherActive = locations.filter(
      (l) => l.id !== loc.id && l.isActive !== false
    ).length;
    if (otherActive === 0) {
      notify(
        "Aktifkan kawasan lain terlebih dahulu sebelum menghapus satu-satunya kawasan aktif."
      );
      return;
    }
    const hasChildren = loc._count.stands > 0 || loc._count.zones > 0;
    onOpenConfirm({
      title: `Hapus Kawasan ${loc.name}?`,
      message: hasChildren
        ? `PERINGATAN: Kawasan "${loc.name}" masih memiliki ${loc._count.zones} zona dan ${loc._count.stands} booth. Menghapusnya akan menghapus PERMANEN seluruh zona, booth, produk, bookmark, dan stempel di dalamnya. Gunakan "Nonaktifkan" jika hanya ingin menyembunyikan sementara.`
        : `Kawasan "${loc.name}" belum memiliki zona maupun booth dan akan dihapus permanen.`,
      confirmLabel: hasChildren
        ? "Ya, Hapus Kawasan & Booth"
        : "Ya, Hapus Permanen",
      danger: true,
      onConfirm: async () => {
        const res = await fetch(`/api/locations/${loc.id}?force=true`, {
          method: "DELETE",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify(json.error || "Gagal menghapus kawasan.");
          return;
        }
        recordLog(
          `Kawasan "${loc.name}" dihapus permanen (${json.deletedZones ?? 0} zona, ${json.deletedStands ?? 0} booth)`
        );
        if (selectedLocSlug === loc.slug) {
          const fallback = locations.find((l) => l.id !== loc.id);
          if (fallback) {
            setSelectedLocSlug(fallback.slug);
            syncForLocation(fallback);
          }
        }
        notify(`Kawasan "${loc.name}" berhasil dihapus.`);
        await onReload();
      },
    });
  }

  async function handleCreateZone(e: React.FormEvent) {
    e.preventDefault();
    const targetLoc =
      locations.find((l) => l.id === newZone.locationId) ?? selectedLocation;
    if (!targetLoc) {
      notify("Pilih kawasan tujuan terlebih dahulu.");
      return;
    }

    const finalPoly = effectiveNewZonePolygon;
    if (finalPoly.length < 3) {
      notify(
        shapeTool === "corridor"
          ? "Klik minimal 2 titik jalur jalan di peta agar area koridor zona terbentuk."
          : "Klik minimal 3 titik di peta untuk menggambar bentuk area zona."
      );
      return;
    }

    const centroid = computePolygonCentroid(finalPoly) ?? [
      targetLoc.centerLat,
      targetLoc.centerLng,
    ];

    setSavingNewZone(true);
    try {
      const res = await fetch("/api/zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newZone.code.trim().toUpperCase(),
          name: newZone.name.trim(),
          description: newZone.description.trim(),
          color: newZone.color,
          locationId: targetLoc.id,
          centerLat: centroid[0],
          centerLng: centroid[1],
          polygonJson: formatPolygonJson(finalPoly),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.zone) {
        recordLog(`Zona baru ditambahkan: ${json.zone.code} (${json.zone.name})`);
        setNewZonePoly([]);
        setNewZonePolyHistory([]);
        setNewZoneCorridor([]);
        setNewZoneCorridorHistory([]);
        setNewZoneJsonDraft("");
        setNewZoneJsonError(null);
        setShowNewZoneForm(false);
        setNewZone((prev) => ({
          ...prev,
          code: "",
          name: "",
          description: "",
        }));
        setSelectedLocSlug(targetLoc.slug);
        notify(
          `Zona "${json.zone.code}" (${finalPoly.length} titik) berhasil ditambahkan.`
        );
        await onReload();
      } else {
        notify(json.error || "Gagal menambahkan zona baru.");
      }
    } finally {
      setSavingNewZone(false);
    }
  }

  async function handleSaveEditZone(e: React.FormEvent) {
    e.preventDefault();
    if (!editingZoneId) return;

    const finalPoly = effectiveEditZonePolygon;
    if (finalPoly.length < 3) {
      notify("Bentuk zona minimal harus memiliki 3 titik koordinat.");
      return;
    }

    const centroid = computePolygonCentroid(finalPoly);
    setSavingEditZone(true);
    try {
      const res = await fetch(`/api/zones/${editingZoneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editZoneForm.name.trim(),
          description: editZoneForm.description.trim(),
          color: editZoneForm.color,
          polygonJson: formatPolygonJson(finalPoly),
          ...(centroid
            ? { centerLat: centroid[0], centerLng: centroid[1] }
            : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        recordLog(`Zona & bentuk area diperbarui: ${editZoneForm.name.trim()}`);
        notify(t("aToastZoneUpdated"));
        setEditingZoneId(null);
        setFocusBoundsOverride(null);
        setMapTask("new-zone");
        await onReload();
      } else {
        notify(json.error || t("dConnectionError"));
      }
    } finally {
      setSavingEditZone(false);
    }
  }

  async function toggleZoneActive(
    zoneId: string,
    zoneCode: string,
    nextActive: boolean,
    skipUndo = false
  ) {
    const res = await fetch(`/api/zones/${zoneId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextActive }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(json.error || "Gagal mengubah status zona.");
      return;
    }
    recordLog(`Zona "${zoneCode}" ${nextActive ? "diaktifkan" : "dinonaktifkan"}`);
    notify(
      nextActive
        ? `Zona "${zoneCode}" kembali aktif di publik.`
        : `Zona "${zoneCode}" dinonaktifkan dari publik.`,
      !skipUndo
        ? {
            label: lang === "en" ? "Undo" : "Urungkan",
            run: async () => {
              await toggleZoneActive(zoneId, zoneCode, !nextActive, true);
            },
          }
        : undefined
    );
    await onReload();
  }

  function requestToggleZoneActive(zone: AdminZoneItem) {
    const currentlyActive = zone.isActive !== false;
    if (!currentlyActive) {
      void toggleZoneActive(zone.id, zone.code, true);
      return;
    }
    const activeCount = zones.filter((z) => z.isActive !== false).length;
    if (activeCount <= 1) {
      notify("Minimal harus ada 1 zona Sunmor yang aktif.");
      return;
    }
    onOpenConfirm({
      title: `Nonaktifkan Zona ${zone.code}?`,
      message: `Zona "${zone.code} (${zone.name})" dan ${zone._count.stands} booth di dalamnya akan disembunyikan sementara dari Beranda, Katalog, Peta, Budget Hunter, Quest, dan Titi AI tanpa menghapus datanya.`,
      confirmLabel: "Ya, Nonaktifkan",
      danger: true,
      onConfirm: () => toggleZoneActive(zone.id, zone.code, false),
    });
  }

  function requestDeleteZone(zone: AdminZoneItem) {
    if (zones.length <= 1) {
      notify("Minimal harus tersisa 1 zona di sistem.");
      return;
    }
    const otherActive = zones.filter(
      (z) => z.id !== zone.id && z.isActive !== false
    ).length;
    if (otherActive === 0) {
      notify(
        "Aktifkan zona lain terlebih dahulu sebelum menghapus satu-satunya zona aktif."
      );
      return;
    }
    const hasStands = zone._count.stands > 0;
    onOpenConfirm({
      title: `Hapus Zona ${zone.code}?`,
      message: hasStands
        ? `PERINGATAN: Zona "${zone.code} (${zone.name})" masih memiliki ${zone._count.stands} booth. Menghapus zona ini akan menghapus PERMANEN seluruh booth, produk, bookmark, dan stempel di dalamnya. Gunakan "Nonaktifkan" jika hanya ingin menyembunyikannya sementara.`
        : `Zona "${zone.code} (${zone.name})" belum memiliki booth dan akan dihapus permanen.`,
      confirmLabel: hasStands ? "Ya, Hapus Zona & Booth" : "Ya, Hapus Permanen",
      danger: true,
      onConfirm: async () => {
        const res = await fetch(`/api/zones/${zone.id}?force=true`, {
          method: "DELETE",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify(json.error || "Gagal menghapus zona.");
          return;
        }
        if (editingZoneId === zone.id) {
          setEditingZoneId(null);
          setMapTask("new-zone");
        }
        recordLog(
          `Zona "${zone.code}" dihapus permanen (${json.deletedStands ?? 0} booth)`
        );
        notify(`Zona "${zone.code}" berhasil dihapus.`);
        await onReload();
      },
    });
  }

  function requestSaveLocationBoundary(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedLocation) return;
    const finalPoly = effectiveBoundaryPolygon;
    if (finalPoly.length < 3) {
      notify(
        "Batas kawasan minimal harus terdiri dari 3 titik koordinat pada peta."
      );
      return;
    }

    const areaLabel = formatAreaLabel(computePolygonAreaSqm(finalPoly));
    onOpenConfirm({
      title: `Simpan Batas Kawasan ${selectedLocation.name}?`,
      message: `Poligon batas kawasan "${selectedLocation.name}" (${finalPoly.length} titik, ~${areaLabel}) akan langsung diterapkan pada peta publik.`,
      confirmLabel: "Ya, Simpan Batas Kawasan",
      onConfirm: async () => {
        setSavingBoundary(true);
        try {
          const res = await fetch(`/api/locations/${selectedLocation.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              boundaryJson: formatPolygonJson(finalPoly),
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok) {
            recordLog(
              `Batas kawasan "${selectedLocation.name}" diperbarui (${finalPoly.length} titik)`
            );
            notify(
              `Batas kawasan "${selectedLocation.name}" berhasil disimpan!`
            );
            await onReload();
          } else {
            notify(json.error || t("aToastBoundaryFail"));
          }
        } finally {
          setSavingBoundary(false);
        }
      },
    });
  }

  // ---------------- COMPUTED PROPS FOR MAP CANVAS ----------------

  const editorMapMode: GeoEditorMode = useMemo(() => {
    if (mapTask === "new-location-pin" || mapTask === "edit-location-pin") {
      return "pick-point";
    }
    return shapeTool;
  }, [mapTask, shapeTool]);

  const activePickedPoint: LatLng | null = useMemo(() => {
    const rawLat =
      mapTask === "edit-location-pin"
        ? editLocForm.centerLat
        : newLoc.centerLat;
    const rawLng =
      mapTask === "edit-location-pin"
        ? editLocForm.centerLng
        : newLoc.centerLng;
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (
      rawLat.trim() !== "" &&
      rawLng.trim() !== "" &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return [lat, lng];
    }
    return null;
  }, [
    mapTask,
    editLocForm.centerLat,
    editLocForm.centerLng,
    newLoc.centerLat,
    newLoc.centerLng,
  ]);

  const activeShapeColor = useMemo(() => {
    if (mapTask === "edit-zone") return editZoneForm.color || "#C7432B";
    if (mapTask === "edit-boundary") return "#C7432B";
    return newZone.color || "#C7432B";
  }, [mapTask, editZoneForm.color, newZone.color]);

  const activeEffectivePolygon = useMemo(() => {
    if (mapTask === "edit-zone") return effectiveEditZonePolygon;
    if (mapTask === "edit-boundary") return effectiveBoundaryPolygon;
    if (mapTask === "new-zone") return effectiveNewZonePolygon;
    return [];
  }, [
    mapTask,
    effectiveEditZonePolygon,
    effectiveBoundaryPolygon,
    effectiveNewZonePolygon,
  ]);

  const activeAreaSqm = useMemo(
    () => computePolygonAreaSqm(activeEffectivePolygon),
    [activeEffectivePolygon]
  );

  const activeCentroid = useMemo(
    () => computePolygonCentroid(activeEffectivePolygon),
    [activeEffectivePolygon]
  );

  const mapContextBanner = useMemo(() => {
    if (mapTask === "new-location-pin") {
      return {
        badge: "PILIH TITIK KAWASAN BARU",
        color: "bg-[#C7432B] text-[#FFFDF7]",
        hint: "Geser peta ke daerah mana pun lalu klik (atau seret pin) untuk mengisi koordinat pusat kawasan baru.",
      };
    }
    if (mapTask === "edit-location-pin") {
      return {
        badge: `UBAH PUSAT: ${selectedLocation?.name ?? ""}`,
        color: "bg-[#17352B] text-[#FBF3DF]",
        hint: "Klik peta atau seret pin merah untuk memindahkan titik pusat kamera kawasan ini.",
      };
    }
    if (mapTask === "edit-boundary") {
      return {
        badge: `EDIT BATAS KAWASAN: ${selectedLocation?.name ?? ""}`,
        color: "bg-[#C7432B] text-[#FFFDF7]",
        hint:
          shapeTool === "corridor"
            ? "Klik mengikuti alur jalan utama kawasan, atur lebar (meter), lalu klik 'Jadi Poligon' bila perlu atur sudut."
            : "Klik peta untuk menambah sudut batas, seret titik angka untuk atur bentuk, seret (+) untuk buat belokan, klik kanan titik untuk hapus.",
      };
    }
    if (mapTask === "edit-zone") {
      const z = zones.find((item) => item.id === editingZoneId);
      return {
        badge: `EDIT BENTUK ZONA: ${z?.code ?? ""}`,
        color: "bg-[#17624A] text-white",
        hint:
          shapeTool === "corridor"
            ? "Klik jalur tengah jalan untuk membentuk ulang zona ini secara melengkung mengikuti jalan."
            : "Seret titik angka untuk hindari rintangan, seret (+) untuk tambah belokan, atau klik kanan titik untuk hapus.",
      };
    }
    return {
      badge: `GAMBAR ZONA BARU · ${selectedLocation?.name ?? ""}`,
      color: "bg-[#17624A] text-white",
      hint:
        shapeTool === "corridor"
          ? "Mode Koridor Jalan: klik beberapa titik mengikuti jalan (lurus/berkelok), lalu atur lebar zona dalam meter."
          : "Mode Poligon Bebas: klik mengelilingi area lapak & rintangan (min. 3 titik). Geser titik (+) untuk membuat belokan halus.",
    };
  }, [mapTask, shapeTool, selectedLocation?.name, zones, editingZoneId]);

  const mapCenter: LatLng = useMemo(
    () =>
      selectedLocation
        ? [selectedLocation.centerLat, selectedLocation.centerLng]
        : [-7.770327, 110.384622],
    [selectedLocation]
  );

  const viewTriggerKey = `${selectedLocation?.slug ?? "init"}:${editingZoneId ?? "none"}:${recenterNonce}`;

  return (
    <div className="space-y-6">
      {/* SECTION 1: KAWASAN PASAR */}
      <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-black uppercase">
              {t("aAreas", { n: locations.length })}
            </h2>
            <span className="rounded-full border border-[#17352B]/30 bg-[#FBF3DF] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#17352B]">
              {locations.filter((l) => l.isActive !== false).length} Aktif
              {locations.some((l) => l.isActive === false) &&
                ` · ${locations.filter((l) => l.isActive === false).length} Nonaktif`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#17352B]/70 hidden sm:inline">
              Pilih kartu kawasan untuk sinkronisasi peta, zona, dan batas area.
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !showNewLocForm;
                setShowNewLocForm(next);
                if (next) {
                  setMapTask("new-location-pin");
                  setDeleteVertexMode(false);
                } else if (leftTab === "boundary") {
                  setMapTask("edit-boundary");
                } else if (editingZoneId) {
                  setMapTask("edit-zone");
                } else {
                  setMapTask("new-zone");
                }
              }}
              className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full border-[1.5px] border-[#17352B] text-xs font-extrabold uppercase cursor-pointer transition-colors ${
                showNewLocForm
                  ? "bg-[#17352B] text-[#FBF3DF]"
                  : "bg-[#C7432B] text-[#FFFDF7] hover:bg-[#a93622]"
              }`}
            >
              {showNewLocForm ? (
                <>
                  <X className="w-3.5 h-3.5" /> Tutup Form
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" /> {t("aAddLocation")}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Form Tambah Kawasan Baru */}
        {showNewLocForm && (
          <form
            onSubmit={handleCreateLocation}
            className="rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-black uppercase text-[#17352B]">
                Tambah Kawasan Sunmor / Pasar Baru
              </p>
              <button
                type="button"
                onClick={() => {
                  setMapTask("new-location-pin");
                  setDeleteVertexMode(false);
                  notify(
                    "Klik peta di bawah untuk mengisi Latitude & Longitude kawasan baru."
                  );
                }}
                className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full border border-[#17352B] text-[10px] font-extrabold uppercase cursor-pointer ${
                  mapTask === "new-location-pin"
                    ? "bg-[#C7432B] text-[#FFFDF7]"
                    : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                }`}
              >
                <Crosshair className="w-3 h-3" />
                {mapTask === "new-location-pin"
                  ? "Mode Pilih Titik Aktif"
                  : "Pilih Titik di Peta"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label
                  htmlFor="new-loc-name"
                  className="block text-[10.5px] font-extrabold uppercase mb-1"
                >
                  Nama Kawasan *
                </label>
                <input
                  id="new-loc-name"
                  name="newLocName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="mis. Alun-Alun Kidul"
                  value={newLoc.name}
                  onChange={(e) =>
                    setNewLoc((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                />
              </div>
              <div>
                <label
                  htmlFor="new-loc-city"
                  className="block text-[10.5px] font-extrabold uppercase mb-1"
                >
                  Kota / Area *
                </label>
                <input
                  id="new-loc-city"
                  name="newLocCity"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="mis. Kota Yogyakarta"
                  value={newLoc.city}
                  onChange={(e) =>
                    setNewLoc((prev) => ({ ...prev, city: e.target.value }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                />
              </div>
              <div>
                <label
                  htmlFor="new-loc-lat"
                  className="block text-[10.5px] font-extrabold uppercase mb-1"
                >
                  Latitude Pusat *
                </label>
                <input
                  id="new-loc-lat"
                  name="newLocLat"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  required
                  placeholder="-7.811900"
                  value={newLoc.centerLat}
                  onFocus={() => setMapTask("new-location-pin")}
                  onChange={(e) =>
                    setNewLoc((prev) => ({
                      ...prev,
                      centerLat: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="new-loc-lng"
                  className="block text-[10.5px] font-extrabold uppercase mb-1"
                >
                  Longitude Pusat *
                </label>
                <input
                  id="new-loc-lng"
                  name="newLocLng"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  required
                  placeholder="110.363200"
                  value={newLoc.centerLng}
                  onFocus={() => setMapTask("new-location-pin")}
                  onChange={(e) =>
                    setNewLoc((prev) => ({
                      ...prev,
                      centerLng: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="new-loc-zoom"
                  className="block text-[10.5px] font-extrabold uppercase mb-1"
                >
                  Zoom Default
                </label>
                <input
                  id="new-loc-zoom"
                  name="newLocZoom"
                  type="number"
                  min={12}
                  max={19}
                  value={newLoc.defaultZoom}
                  onChange={(e) =>
                    setNewLoc((prev) => ({
                      ...prev,
                      defaultZoom: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor="new-loc-desc"
                  className="block text-[10.5px] font-extrabold uppercase mb-1"
                >
                  Deskripsi Singkat (Opsional)
                </label>
                <input
                  id="new-loc-desc"
                  name="newLocDesc"
                  type="text"
                  maxLength={500}
                  placeholder="mis. Koridor kuliner & olahraga pagi di sekitar Alun-Alun Kidul."
                  value={newLoc.description}
                  onChange={(e) =>
                    setNewLoc((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={savingNewLoc}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-5 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] hover:bg-[#17624A] text-xs font-extrabold uppercase cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingNewLoc ? "Menyimpan..." : "Simpan Kawasan Baru"}
              </button>
            </div>
          </form>
        )}

        {/* Daftar Kartu Kawasan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {locations.map((loc) => {
            const selected = selectedLocation?.slug === loc.slug;
            const active = loc.isActive !== false;
            const bCount = parsePolygonPoints(loc.boundaryJson).length;
            return (
              <div
                key={loc.id}
                className={`rounded-xl border-[1.5px] p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                  selected
                    ? "bg-[#17352B] text-[#FBF3DF] border-[#17352B] shadow-[3px_3px_0_#F2A81D]"
                    : active
                    ? "bg-[#FBF3DF] text-[#17352B] border-[#17352B]"
                    : "bg-[#FBF3DF]/60 text-[#17352B]/80 border-dashed border-[#17352B]/60"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectLocation(loc)}
                  className="text-left w-full cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-[10px] font-extrabold uppercase truncate ${
                        selected ? "text-[#F2A81D]" : "text-[#C7432B]"
                      }`}
                    >
                      {loc.city}
                    </p>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase shrink-0 ${
                        active
                          ? "bg-[#dff2e4] text-[#11603f] border-[#17624A]"
                          : "bg-[#f8e2dc] text-[#8d2c19] border-[#C7432B]"
                      }`}
                    >
                      {active ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <p className="text-xs font-black uppercase mt-1">{loc.name}</p>
                  <p
                    className={`text-[11px] font-semibold mt-1 ${
                      selected ? "text-[#FBF3DF]/80" : "text-[#17352B]/70"
                    }`}
                  >
                    {t("aZoneStandCount", {
                      zones: loc._count.zones,
                      stands: loc._count.stands,
                    })}{" "}
                    · {bCount} titik batas
                  </p>
                </button>

                <div
                  className={`pt-2.5 border-t flex flex-wrap items-center justify-between gap-1.5 ${
                    selected ? "border-[#FBF3DF]/20" : "border-[#17352B]/15"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditLocationTab(loc)}
                      className="inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D] px-2.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3 h-3 shrink-0" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestToggleLocationActive(loc)}
                      className={`inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] px-2.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                        active
                          ? "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                          : "bg-[#17624A] text-white hover:bg-[#0e4634]"
                      }`}
                    >
                      <Power className="w-3 h-3 shrink-0" />
                      <span>{active ? "Nonaktifkan" : "Aktifkan"}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => requestDeleteLocation(loc)}
                    aria-label={`Hapus kawasan ${loc.name}`}
                    title={`Hapus kawasan ${loc.name}`}
                    className="inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[#17352B] hover:bg-[#C7432B] hover:text-[#FFFDF7] px-2.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3 h-3 shrink-0" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: STUDIO ZONA, BATAS & PETA INTERAKTIF */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT PANEL (5 cols): Tabs for Zones / Boundary / Edit Location */}
        <div className="xl:col-span-5 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 sm:p-5 space-y-4">
          {/* Sub-tab switcher scoped to selected location */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#17352B]/15 pb-3">
            <button
              type="button"
              onClick={openZonesTab}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#17352B] text-[10.5px] font-extrabold uppercase cursor-pointer transition-colors ${
                leftTab === "zones"
                  ? "bg-[#17352B] text-[#FBF3DF]"
                  : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
              }`}
            >
              <Pentagon className="w-3.5 h-3.5" />
              Zona ({locationZones.length})
            </button>
            <button
              type="button"
              onClick={openBoundaryTab}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#17352B] text-[10.5px] font-extrabold uppercase cursor-pointer transition-colors ${
                leftTab === "boundary"
                  ? "bg-[#C7432B] text-[#FFFDF7]"
                  : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
              }`}
            >
              <Route className="w-3.5 h-3.5" />
              Batas Kawasan
            </button>
            <button
              type="button"
              onClick={() => openEditLocationTab()}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#17352B] text-[10.5px] font-extrabold uppercase cursor-pointer transition-colors ${
                leftTab === "edit-location"
                  ? "bg-[#17352B] text-[#FBF3DF]"
                  : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              Info Kawasan
            </button>
          </div>

          {/* SUB-TAB A: ZONES MANAGEMENT */}
          {leftTab === "zones" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black uppercase">
                    Zona {selectedLocation?.name ?? "Kawasan"}
                  </h3>
                  <p className="text-[11px] font-semibold text-[#17352B]/70">
                    {locationZones.filter((z) => z.isActive !== false).length}{" "}
                    aktif dari {locationZones.length} zona di kawasan ini
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    id="zone-list-filter"
                    name="zoneListFilter"
                    aria-label="Filter tampilan daftar zona"
                    value={zoneFilterMode}
                    onChange={(e) =>
                      setZoneFilterMode(
                        e.target.value === "all" ? "all" : "selected"
                      )
                    }
                    className="h-8 pl-2.5 pr-7 rounded-full border border-[#17352B] bg-[#FBF3DF] text-[10.5px] font-bold cursor-pointer"
                  >
                    <option value="selected">
                      Kawasan Ini ({locationZones.length})
                    </option>
                    <option value="all">Semua Kawasan ({zones.length})</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      showNewZoneForm
                        ? setShowNewZoneForm(false)
                        : handleStartNewZone()
                    }
                    className={`inline-flex items-center gap-1 h-8 px-3 rounded-full border border-[#17352B] text-[10.5px] font-extrabold uppercase cursor-pointer ${
                      showNewZoneForm
                        ? "bg-[#17352B] text-[#FBF3DF]"
                        : "bg-[#C7432B] text-[#FFFDF7] hover:bg-[#a93622]"
                    }`}
                  >
                    {showNewZoneForm ? (
                      <>
                        <X className="w-3 h-3" /> Batal
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" /> Zona Baru
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* FORM BUAT ZONA BARU (DENGAN EDITOR POLIGON / KORIDOR JALAN) */}
              {showNewZoneForm && (
                <form
                  onSubmit={handleCreateZone}
                  className="rounded-xl border-[1.5px] border-[#17624A] bg-[#FBF3DF] p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase text-[#17624A]">
                      + Buat Zona Baru (Gambar di Peta)
                    </span>
                    <span className="rounded-full bg-[#FFFDF7] border border-[#17352B]/30 px-2 py-0.5 text-[10px] font-extrabold">
                      {effectiveNewZonePolygon.length} titik
                      {effectiveNewZonePolygon.length >= 3 &&
                        ` · ${formatAreaLabel(computePolygonAreaSqm(effectiveNewZonePolygon))}`}
                    </span>
                  </div>

                  {/* Step 1: Pilih Metode Gambar */}
                  <div className="space-y-1.5">
                    <p className="text-[10.5px] font-extrabold uppercase text-[#17352B]/80">
                      1. Pilih Cara Menggambar Bentuk Zona di Peta
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMapTask("new-zone");
                          setShapeTool("polygon");
                          setDeleteVertexMode(false);
                        }}
                        className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border border-[#17352B] py-2 px-1.5 text-[10px] font-extrabold cursor-pointer transition-colors ${
                          mapTask === "new-zone" && shapeTool === "polygon"
                            ? "bg-[#17624A] text-white"
                            : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                        }`}
                      >
                        <Pentagon className="w-3.5 h-3.5" />
                        <span>Poligon Bebas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMapTask("new-zone");
                          setShapeTool("corridor");
                          setDeleteVertexMode(false);
                        }}
                        className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border border-[#17352B] py-2 px-1.5 text-[10px] font-extrabold cursor-pointer transition-colors ${
                          mapTask === "new-zone" && shapeTool === "corridor"
                            ? "bg-[#17624A] text-white"
                            : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                        }`}
                      >
                        <Route className="w-3.5 h-3.5" />
                        <span>Koridor Jalan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMapTask("new-zone");
                          handleGenerateQuickSquare(45);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D] py-2 px-1.5 text-[10px] font-extrabold cursor-pointer transition-colors"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Kotak Cepat</span>
                      </button>
                    </div>
                  </div>

                  {/* Overlap warning if intersecting sibling zone */}
                  {mapTask === "new-zone" && overlappingZoneCodes.length > 0 && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#F2A81D] bg-[#FFF3CD] px-2.5 py-2 text-[11px] font-bold text-[#17352B]">
                      <AlertTriangle className="w-4 h-4 text-[#B55D1C] shrink-0 mt-0.5" />
                      <span>
                        Area bersinggungan dengan zona aktif:{" "}
                        <strong>{overlappingZoneCodes.join(", ")}</strong>. Geser
                        sudut titik di peta bila ingin tidak tumpang tindih.
                      </span>
                    </div>
                  )}

                  {/* Step 2: Identitas Zona */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="new-zone-code"
                        className="block text-[10px] font-extrabold uppercase mb-1"
                      >
                        Kode Zona *
                      </label>
                      <input
                        id="new-zone-code"
                        name="newZoneCode"
                        type="text"
                        required
                        maxLength={16}
                        placeholder="mis. ZONA-E"
                        value={newZone.code}
                        onChange={(e) =>
                          setNewZone((prev) => ({
                            ...prev,
                            code: e.target.value.toUpperCase(),
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-black uppercase"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="new-zone-name"
                        className="block text-[10px] font-extrabold uppercase mb-1"
                      >
                        Nama Zona *
                      </label>
                      <input
                        id="new-zone-name"
                        name="newZoneName"
                        type="text"
                        required
                        maxLength={100}
                        placeholder="mis. Zona E — Kuliner Selatan"
                        value={newZone.name}
                        onChange={(e) =>
                          setNewZone((prev) => ({
                            ...prev,
                            name: e.target.value,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="new-zone-location"
                      className="block text-[10px] font-extrabold uppercase mb-1"
                    >
                      Kawasan Tujuan *
                    </label>
                    <select
                      id="new-zone-location"
                      name="newZoneLocation"
                      value={newZone.locationId || selectedLocation?.id || ""}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const matched = locations.find((l) => l.id === nextId);
                        if (matched) handleSelectLocation(matched);
                        setNewZone((prev) => ({ ...prev, locationId: nextId }));
                      }}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} ({loc.city})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="new-zone-desc"
                      className="block text-[10px] font-extrabold uppercase mb-1"
                    >
                      Keterangan Koridor / Patokan (Opsional)
                    </label>
                    <input
                      id="new-zone-desc"
                      name="newZoneDesc"
                      type="text"
                      maxLength={400}
                      placeholder="mis. Sisi utara tikungan depan parkiran utama"
                      value={newZone.description}
                      onChange={(e) =>
                        setNewZone((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs"
                    />
                  </div>

                  {/* Color swatches + custom color picker */}
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase mb-1.5">
                      Warna Zona di Peta
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ZONE_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          title={preset.label}
                          aria-label={`Pilih warna ${preset.label}`}
                          onClick={() =>
                            setNewZone((prev) => ({
                              ...prev,
                              color: preset.hex,
                            }))
                          }
                          style={{ backgroundColor: preset.hex }}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer flex items-center justify-center transition-transform ${
                            newZone.color.toLowerCase() ===
                            preset.hex.toLowerCase()
                              ? "border-[#17352B] scale-110 ring-2 ring-[#F2A81D]"
                              : "border-[#FFFDF7]"
                          }`}
                        >
                          {newZone.color.toLowerCase() ===
                            preset.hex.toLowerCase() && (
                            <Check className="w-3 h-3 text-white" />
                          )}
                        </button>
                      ))}
                      <input
                        id="new-zone-color"
                        name="newZoneColor"
                        type="color"
                        aria-label="Pilih warna kustom zona baru"
                        value={newZone.color}
                        onChange={(e) =>
                          setNewZone((prev) => ({
                            ...prev,
                            color: e.target.value,
                          }))
                        }
                        className="h-7 w-9 rounded-md border border-[#17352B] bg-[#FFFDF7] p-0.5 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Collapsible Advanced JSON */}
                  <div className="border-t border-[#17352B]/15 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !showNewZoneJson;
                        setShowNewZoneJson(next);
                        if (next && effectiveNewZonePolygon.length > 0) {
                          setNewZoneJsonDraft(
                            formatPolygonJson(effectiveNewZonePolygon)
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#17352B]/75 hover:text-[#17352B] cursor-pointer"
                    >
                      {showNewZoneJson ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      Mode Lanjutan: Koordinat JSON Poligon
                    </button>
                    {showNewZoneJson && (
                      <div className="mt-2 space-y-1">
                        <textarea
                          id="new-zone-json"
                          name="newZoneJson"
                          rows={3}
                          placeholder="[[-7.7705, 110.3837], ...]"
                          value={newZoneJsonDraft}
                          onChange={(e) =>
                            handleApplyRawJson("new-zone", e.target.value)
                          }
                          className="w-full p-2 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-[10.5px] font-mono"
                        />
                        {newZoneJsonError && (
                          <p className="text-[10.5px] font-bold text-[#C7432B]">
                            {newZoneJsonError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={
                      savingNewZone || effectiveNewZonePolygon.length < 3
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#17624A] text-white hover:bg-[#0e4634] text-xs font-extrabold uppercase cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingNewZone
                      ? "Menyimpan Zona..."
                      : effectiveNewZonePolygon.length < 3
                      ? "Gambar Bentuk Zona di Peta Dulu"
                      : `Simpan Zona Baru (${effectiveNewZonePolygon.length} Titik)`}
                  </button>
                </form>
              )}

              {/* FORM EDIT ZONA AKTIF (DIPIN DI ATAS DAFTAR AGAR TOMBOL SIMPAN SELALU TERLIHAT) */}
              {editingZoneId &&
                (() => {
                  const zone = zones.find((item) => item.id === editingZoneId);
                  if (!zone) return null;
                  return (
                    <form
                      key={zone.id}
                      onSubmit={handleSaveEditZone}
                      className="rounded-xl border-2 border-[#17624A] bg-[#FBF3DF] p-3.5 space-y-3 shadow-[3px_3px_0_#17352B]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-[#17352B]"
                            style={{ backgroundColor: editZoneForm.color }}
                          />
                          <span className="text-xs font-black uppercase">
                            Edit Zona {zone.code}
                          </span>
                        </div>
                        <span className="rounded-full bg-[#dff2e4] text-[#11603f] border border-[#17624A] px-2 py-0.5 text-[10px] font-extrabold">
                          {effectiveEditZonePolygon.length} titik ·{" "}
                          {formatAreaLabel(
                            computePolygonAreaSqm(effectiveEditZonePolygon)
                          )}
                        </span>
                      </div>

                      <p className="text-[11px] font-semibold text-[#17624A] bg-[#FFFDF7] rounded-lg border border-[#17624A]/30 px-2.5 py-1.5">
                        Bentuk zona sedang aktif di peta sebelah kanan. Geser
                        sudut/titik (+) untuk menyesuaikan rintangan, atau pakai
                        mode <strong>Koridor Jalan</strong> untuk gambar ulang.
                      </p>

                      {overlappingZoneCodes.length > 0 && (
                        <div className="flex items-start gap-2 rounded-lg border border-[#F2A81D] bg-[#FFF3CD] px-2.5 py-1.5 text-[11px] font-bold text-[#17352B]">
                          <AlertTriangle className="w-4 h-4 text-[#B55D1C] shrink-0 mt-0.5" />
                          <span>
                            Bersinggungan dengan:{" "}
                            <strong>{overlappingZoneCodes.join(", ")}</strong>
                          </span>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor={`edit-zone-name-${zone.id}`}
                          className="block text-[10px] font-extrabold uppercase mb-1"
                        >
                          Nama Zona *
                        </label>
                        <input
                          id={`edit-zone-name-${zone.id}`}
                          name="editZoneName"
                          type="text"
                          required
                          minLength={2}
                          maxLength={100}
                          value={editZoneForm.name}
                          onChange={(e) =>
                            setEditZoneForm((prev) => ({
                              ...prev,
                              name: e.target.value,
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-zone-desc-${zone.id}`}
                          className="block text-[10px] font-extrabold uppercase mb-1"
                        >
                          Keterangan Koridor
                        </label>
                        <input
                          id={`edit-zone-desc-${zone.id}`}
                          name="editZoneDesc"
                          type="text"
                          maxLength={400}
                          placeholder="Patokan atau deskripsi area zona"
                          value={editZoneForm.description}
                          onChange={(e) =>
                            setEditZoneForm((prev) => ({
                              ...prev,
                              description: e.target.value,
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {ZONE_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.hex}
                            type="button"
                            title={preset.label}
                            onClick={() =>
                              setEditZoneForm((prev) => ({
                                ...prev,
                                color: preset.hex,
                              }))
                            }
                            style={{ backgroundColor: preset.hex }}
                            className={`w-6 h-6 rounded-full border-2 cursor-pointer flex items-center justify-center ${
                              editZoneForm.color.toLowerCase() ===
                              preset.hex.toLowerCase()
                                ? "border-[#17352B] ring-2 ring-[#F2A81D]"
                                : "border-[#FFFDF7]"
                            }`}
                          >
                            {editZoneForm.color.toLowerCase() ===
                              preset.hex.toLowerCase() && (
                              <Check className="w-3 h-3 text-white" />
                            )}
                          </button>
                        ))}
                        <input
                          id={`edit-zone-color-${zone.id}`}
                          name="editZoneColor"
                          type="color"
                          aria-label={`Warna zona ${zone.code}`}
                          value={editZoneForm.color}
                          onChange={(e) =>
                            setEditZoneForm((prev) => ({
                              ...prev,
                              color: e.target.value,
                            }))
                          }
                          className="h-7 w-9 rounded-md border border-[#17352B] bg-[#FFFDF7] p-0.5 cursor-pointer"
                        />
                      </div>

                      {/* Advanced JSON toggle for edited zone */}
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !showEditZoneJson;
                            setShowEditZoneJson(next);
                            if (next && effectiveEditZonePolygon.length > 0) {
                              setEditZoneJsonDraft(
                                formatPolygonJson(effectiveEditZonePolygon)
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#17352B]/75 hover:text-[#17352B] cursor-pointer"
                        >
                          {showEditZoneJson ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          Mode Lanjutan: JSON Koordinat
                        </button>
                        {showEditZoneJson && (
                          <div className="mt-1.5 space-y-1">
                            <textarea
                              id={`edit-zone-json-${zone.id}`}
                              name="editZoneJson"
                              rows={3}
                              value={editZoneJsonDraft}
                              onChange={(e) =>
                                handleApplyRawJson("edit-zone", e.target.value)
                              }
                              className="w-full p-2 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-[10.5px] font-mono"
                            />
                            {editZoneJsonError && (
                              <p className="text-[10.5px] font-bold text-[#C7432B]">
                                {editZoneJsonError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={
                            savingEditZone ||
                            effectiveEditZonePolygon.length < 3
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full border border-[#17352B] bg-[#17352B] text-[#FBF3DF] hover:bg-[#17624A] text-[11px] font-extrabold uppercase cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingEditZone
                            ? "Menyimpan..."
                            : "Simpan Perubahan"}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEditZone}
                          className="h-9 px-3.5 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D] text-[11px] font-extrabold uppercase cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    </form>
                  );
                })()}

              {/* DAFTAR ZONA (DENGAN EDIT BENTUK & METADATA) */}
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {visibleZoneList.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#17352B]/50 bg-[#FBF3DF]/60 p-5 text-center space-y-2">
                    <p className="text-xs font-bold text-[#17352B]">
                      Belum ada zona di kawasan ini.
                    </p>
                    <button
                      type="button"
                      onClick={handleStartNewZone}
                      className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full border border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-[11px] font-extrabold uppercase cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Buat Zona Pertama
                    </button>
                  </div>
                ) : (
                  visibleZoneList
                    .filter((z) => z.id !== editingZoneId)
                    .map((zone) => {
                      const active = zone.isActive !== false;
                      const polyPts = parsePolygonPoints(zone.polygonJson);

                      return (
                      <div
                        key={zone.id}
                        className={`rounded-xl border-[1.5px] p-3 space-y-2 ${
                          active
                            ? "bg-[#FBF3DF] border-[#17352B]"
                            : "bg-[#FBF3DF]/60 border-dashed border-[#17352B]/60 opacity-85"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="w-3 h-3 rounded-full border border-[#17352B] shrink-0"
                                style={{ backgroundColor: zone.color }}
                              />
                              <span className="text-xs font-black">
                                {zone.code}
                              </span>
                              {zone.location?.name && (
                                <span className="text-[10px] font-bold text-[#17352B]/65 truncate">
                                  · {zone.location.name}
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${
                                  active
                                    ? "bg-[#dff2e4] text-[#11603f] border-[#17624A]"
                                    : "bg-[#f8e2dc] text-[#8d2c19] border-[#C7432B]"
                                }`}
                              >
                                {active ? "Aktif" : "Nonaktif"}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-[#17352B] mt-0.5">
                              {zone.name}
                            </p>
                            {zone.description && (
                              <p className="text-[11px] text-[#17352B]/70 line-clamp-1 mt-0.5">
                                {zone.description}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[11px] font-extrabold text-[#17352B]">
                              {zone._count.stands} {t("dStandWord")}
                            </p>
                            <p className="text-[10px] font-semibold text-[#17352B]/65">
                              {polyPts.length} titik
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#17352B]/15 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEditZone(zone)}
                              className="inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] bg-[#17352B] text-[#FBF3DF] hover:bg-[#17624A] px-3 text-[10px] font-extrabold uppercase cursor-pointer transition-colors"
                            >
                              <Edit3 className="w-3 h-3 shrink-0" />
                              <span>Edit Bentuk & Info</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => requestToggleZoneActive(zone)}
                              className={`inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] px-2.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                                active
                                  ? "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                                  : "bg-[#17624A] text-white hover:bg-[#0e4634]"
                              }`}
                            >
                              <Power className="w-3 h-3 shrink-0" />
                              <span>{active ? "Nonaktifkan" : "Aktifkan"}</span>
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => requestDeleteZone(zone)}
                            aria-label={`Hapus zona ${zone.code}`}
                            className="inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[#17352B] hover:bg-[#C7432B] hover:text-[#FFFDF7] px-2.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB B: PER-LOCATION BOUNDARY VISUAL EDITOR */}
          {leftTab === "boundary" && selectedLocation && (
            <form onSubmit={requestSaveLocationBoundary} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black uppercase">
                    Batas Kawasan: {selectedLocation.name}
                  </h3>
                  <p className="text-[11px] font-semibold text-[#17352B]/70">
                    {selectedLocation.city} · Terhubung langsung ke peta publik
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                    effectiveBoundaryPolygon.length >= 3
                      ? "bg-[#dff2e4] text-[#11603f]"
                      : "bg-[#f8e2dc] text-[#8d2c19]"
                  }`}
                >
                  {effectiveBoundaryPolygon.length >= 3
                    ? `${effectiveBoundaryPolygon.length} titik · ${formatAreaLabel(computePolygonAreaSqm(effectiveBoundaryPolygon))}`
                    : "Min. 3 titik"}
                </span>
              </div>

              <div className="rounded-xl border border-[#17352B]/25 bg-[#FBF3DF] p-3 space-y-2.5">
                <p className="text-[11px] font-semibold text-[#17352B]">
                  Geser titik sudut di peta sebelah kanan untuk mengubah batas
                  luar kawasan <strong>{selectedLocation.name}</strong>, atau
                  gunakan <strong>Koridor Jalan</strong> bila kawasan mengikuti
                  ruas jalan panjang.
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMapTask("edit-boundary");
                      setShapeTool("polygon");
                      setDeleteVertexMode(false);
                    }}
                    className={`flex flex-col items-center gap-0.5 rounded-lg border border-[#17352B] py-2 px-1.5 text-[10px] font-extrabold cursor-pointer ${
                      shapeTool === "polygon"
                        ? "bg-[#C7432B] text-[#FFFDF7]"
                        : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                    }`}
                  >
                    <Pentagon className="w-3.5 h-3.5" />
                    <span>Poligon Bebas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMapTask("edit-boundary");
                      setShapeTool("corridor");
                      setDeleteVertexMode(false);
                    }}
                    className={`flex flex-col items-center gap-0.5 rounded-lg border border-[#17352B] py-2 px-1.5 text-[10px] font-extrabold cursor-pointer ${
                      shapeTool === "corridor"
                        ? "bg-[#C7432B] text-[#FFFDF7]"
                        : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                    }`}
                  >
                    <Route className="w-3.5 h-3.5" />
                    <span>Koridor Jalan</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToSaved}
                    className="flex flex-col items-center gap-0.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D] py-2 px-1.5 text-[10px] font-extrabold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Tersimpan</span>
                  </button>
                </div>
              </div>

              {/* Collapsible Advanced JSON */}
              <div className="rounded-xl border border-[#17352B]/20 bg-[#FBF3DF]/60 p-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !showBoundaryJson;
                    setShowBoundaryJson(next);
                    if (next && effectiveBoundaryPolygon.length > 0) {
                      setBoundaryJsonDraft(
                        formatPolygonJson(effectiveBoundaryPolygon)
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#17352B] cursor-pointer"
                >
                  {showBoundaryJson ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  Mode Lanjutan: Edit Koordinat JSON
                </button>
                {showBoundaryJson && (
                  <div className="mt-2.5 space-y-1.5">
                    <label
                      htmlFor="admin-boundary-poly"
                      className="block text-[10px] font-bold uppercase text-[#17352B]/70"
                    >
                      Array Koordinat [[lat, lng], ...]
                    </label>
                    <textarea
                      id="admin-boundary-poly"
                      name="boundaryPolygonJson"
                      rows={5}
                      value={boundaryJsonDraft}
                      onChange={(e) =>
                        handleApplyRawJson("edit-boundary", e.target.value)
                      }
                      className="w-full p-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-[10.5px] font-mono"
                    />
                    {boundaryJsonError && (
                      <p className="text-[10.5px] font-bold text-[#C7432B]">
                        {boundaryJsonError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={savingBoundary || effectiveBoundaryPolygon.length < 3}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] px-5 py-2.5 text-xs font-extrabold uppercase cursor-pointer hover:bg-[#C7432B] disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingBoundary
                  ? "Menyimpan Batas..."
                  : `Simpan Batas ${selectedLocation.name}`}
              </button>
            </form>
          )}

          {/* SUB-TAB C: EDIT EXISTING LOCATION METADATA */}
          {leftTab === "edit-location" && selectedLocation && (
            <form onSubmit={handleSaveEditLocation} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black uppercase">
                    Edit Info Kawasan
                  </h3>
                  <p className="text-[11px] font-semibold text-[#17352B]/70">
                    Slug:{" "}
                    <span className="font-mono">{selectedLocation.slug}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openBoundaryTab}
                  className="inline-flex items-center gap-1 h-7 px-3 rounded-full border border-[#17352B] bg-[#FBF3DF] hover:bg-[#F2A81D] text-[10px] font-extrabold uppercase cursor-pointer"
                >
                  <Route className="w-3 h-3" /> Edit Batas di Peta
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="edit-loc-name"
                    className="block text-[10px] font-extrabold uppercase mb-1"
                  >
                    Nama Kawasan *
                  </label>
                  <input
                    id="edit-loc-name"
                    name="editLocName"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={editLocForm.name}
                    onChange={(e) =>
                      setEditLocForm((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-loc-city"
                    className="block text-[10px] font-extrabold uppercase mb-1"
                  >
                    Kota / Kabupaten *
                  </label>
                  <input
                    id="edit-loc-city"
                    name="editLocCity"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={editLocForm.city}
                    onChange={(e) =>
                      setEditLocForm((prev) => ({
                        ...prev,
                        city: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-loc-desc"
                  className="block text-[10px] font-extrabold uppercase mb-1"
                >
                  Deskripsi Kawasan
                </label>
                <textarea
                  id="edit-loc-desc"
                  name="editLocDesc"
                  rows={2}
                  maxLength={500}
                  value={editLocForm.description}
                  onChange={(e) =>
                    setEditLocForm((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className="w-full p-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="edit-loc-lat"
                    className="block text-[10px] font-extrabold uppercase mb-1"
                  >
                    Latitude Pusat *
                  </label>
                  <input
                    id="edit-loc-lat"
                    name="editLocLat"
                    type="number"
                    step="any"
                    min={-90}
                    max={90}
                    required
                    value={editLocForm.centerLat}
                    onFocus={() => setMapTask("edit-location-pin")}
                    onChange={(e) =>
                      setEditLocForm((prev) => ({
                        ...prev,
                        centerLat: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-loc-lng"
                    className="block text-[10px] font-extrabold uppercase mb-1"
                  >
                    Longitude Pusat *
                  </label>
                  <input
                    id="edit-loc-lng"
                    name="editLocLng"
                    type="number"
                    step="any"
                    min={-180}
                    max={180}
                    required
                    value={editLocForm.centerLng}
                    onFocus={() => setMapTask("edit-location-pin")}
                    onChange={(e) =>
                      setEditLocForm((prev) => ({
                        ...prev,
                        centerLng: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-loc-zoom"
                    className="block text-[10px] font-extrabold uppercase mb-1"
                  >
                    Zoom Default
                  </label>
                  <input
                    id="edit-loc-zoom"
                    name="editLocZoom"
                    type="number"
                    min={10}
                    max={20}
                    required
                    value={editLocForm.defaultZoom}
                    onChange={(e) =>
                      setEditLocForm((prev) => ({
                        ...prev,
                        defaultZoom: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMapTask("edit-location-pin");
                    notify(
                      "Klik peta atau geser pin merah untuk mengubah titik pusat kawasan."
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#17352B] text-[11px] font-extrabold uppercase cursor-pointer ${
                    mapTask === "edit-location-pin"
                      ? "bg-[#F2A81D] text-[#17352B]"
                      : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" /> Pilih di Peta
                </button>
                <button
                  type="submit"
                  disabled={savingEditLoc}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] hover:bg-[#17624A] text-xs font-extrabold uppercase cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingEditLoc ? "Menyimpan..." : "Simpan Info Kawasan"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* RIGHT PANEL (7 cols, sticky): INTERACTIVE MAP STUDIO */}
        <div className="xl:col-span-7 xl:sticky xl:top-20 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 space-y-3">
          {/* Contextual Active Mode Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${mapContextBanner.color}`}
              >
                {mapContextBanner.badge}
              </span>
              {activeEffectivePolygon.length >= 3 &&
                editorMapMode !== "pick-point" && (
                  <span className="rounded-full border border-[#17352B]/25 bg-[#FBF3DF] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#17352B]">
                    {activeEffectivePolygon.length} titik ·{" "}
                    {formatAreaLabel(activeAreaSqm)}
                  </span>
                )}
            </div>

            {/* Layer & Camera Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center rounded-full border border-[#17352B] bg-[#FBF3DF] p-0.5 text-[10px] font-extrabold">
                <button
                  type="button"
                  onClick={() => setBaseLayer("road")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    baseLayer === "road"
                      ? "bg-[#17352B] text-[#FBF3DF]"
                      : "text-[#17352B]"
                  }`}
                >
                  <Layers className="w-3 h-3" /> Jalan
                </button>
                <button
                  type="button"
                  onClick={() => setBaseLayer("satellite")}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    baseLayer === "satellite"
                      ? "bg-[#17352B] text-[#FBF3DF]"
                      : "text-[#17352B]"
                  }`}
                >
                  Satelit
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowRefStands((v) => !v)}
                title="Tampilkan atau sembunyikan posisi booth sebagai acuan"
                className={`h-7 px-2.5 rounded-full border border-[#17352B] text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                  showRefStands
                    ? "bg-[#F2A81D] text-[#17352B]"
                    : "bg-[#FFFDF7] text-[#17352B]/70"
                }`}
              >
                Booth ({referenceStands.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setFocusBoundsOverride(null);
                  setRecenterNonce((n) => n + 1);
                }}
                title="Pusatkan ulang peta ke kawasan terpilih"
                className="inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] px-2.5 text-[10px] font-extrabold uppercase cursor-pointer"
              >
                <LocateFixed className="w-3 h-3" /> Pusatkan
              </button>
            </div>
          </div>

          <p className="text-[11px] font-semibold text-[#17352B]/80 bg-[#FBF3DF] rounded-xl border border-[#17352B]/20 px-3 py-2">
            {mapContextBanner.hint}
          </p>

          {/* Drawing Toolbar (visible when drawing/editing polygons or corridors) */}
          {editorMapMode !== "pick-point" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#17352B]/25 bg-[#FBF3DF]/80 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center rounded-full border border-[#17352B] bg-[#FFFDF7] p-0.5 text-[10px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => {
                      setShapeTool("polygon");
                      setDeleteVertexMode(false);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer ${
                      shapeTool === "polygon"
                        ? "bg-[#17352B] text-[#FBF3DF]"
                        : "text-[#17352B]"
                    }`}
                  >
                    <Pentagon className="w-3 h-3" /> Poligon
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShapeTool("corridor");
                      setDeleteVertexMode(false);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer ${
                      shapeTool === "corridor"
                        ? "bg-[#17352B] text-[#FBF3DF]"
                        : "text-[#17352B]"
                    }`}
                  >
                    <Route className="w-3 h-3" /> Koridor Jalan
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!canUndoActive}
                  onClick={handleUndoActive}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] text-[10px] font-extrabold uppercase cursor-pointer disabled:opacity-40"
                >
                  <Undo2 className="w-3 h-3" /> Undo
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteVertexMode((v) => !v)}
                  title="Aktifkan lalu klik titik mana saja untuk menghapusnya (berguna di layar sentuh)"
                  className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-[#17352B] text-[10px] font-extrabold uppercase cursor-pointer ${
                    deleteVertexMode
                      ? "bg-[#C7432B] text-[#FFFDF7]"
                      : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                  }`}
                >
                  <Eraser className="w-3 h-3" />{" "}
                  {deleteVertexMode ? "Selesai Hapus" : "Hapus Titik"}
                </button>

                <button
                  type="button"
                  onClick={handleClearActive}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] text-[10px] font-extrabold uppercase cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Bersihkan
                </button>

                {(mapTask === "edit-zone" || mapTask === "edit-boundary") && (
                  <button
                    type="button"
                    onClick={handleResetToSaved}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] text-[10px] font-extrabold uppercase cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>

              {/* Corridor Width Controls */}
              {shapeTool === "corridor" && (
                <div className="flex flex-wrap items-center gap-2 pt-1 sm:pt-0 w-full sm:w-auto border-t sm:border-t-0 border-[#17352B]/15">
                  <label
                    htmlFor="corridor-width-range"
                    className="text-[10px] font-extrabold uppercase text-[#17352B]"
                  >
                    Lebar: {activeCorridorWidth} m
                  </label>
                  <input
                    id="corridor-width-range"
                    name="corridorWidthMeters"
                    type="range"
                    min={6}
                    max={60}
                    step={2}
                    value={activeCorridorWidth}
                    onChange={(e) =>
                      setActiveCorridorWidth(Number(e.target.value))
                    }
                    className="w-24 accent-[#17624A] cursor-pointer"
                  />
                  <div className="inline-flex items-center gap-1">
                    {[10, 16, 24, 36].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setActiveCorridorWidth(preset)}
                        className={`h-6 px-2 rounded-full border border-[#17352B] text-[9.5px] font-extrabold cursor-pointer ${
                          activeCorridorWidth === preset
                            ? "bg-[#17624A] text-white"
                            : "bg-[#FFFDF7] text-[#17352B]"
                        }`}
                      >
                        {preset}m
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={activeCorridorPath.length < 2}
                    onClick={handleConvertCorridorToPolygon}
                    title="Ubah hasil koridor menjadi titik poligon agar bisa atur tiap sudut di sekitar rintangan"
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-[#17352B] bg-[#F2A81D] text-[#17352B] hover:bg-[#17352B] hover:text-[#FBF3DF] text-[10px] font-extrabold uppercase cursor-pointer disabled:opacity-40"
                  >
                    → Haluskan Sudut (Poligon)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Map Canvas */}
          <div className="relative isolate z-0 h-[400px] sm:h-[460px] xl:h-[520px] rounded-2xl border-[1.5px] border-[#17352B] overflow-hidden">
            <AdminGeoEditorMap
              mode={editorMapMode}
              boundaryPolygon={savedLocationBoundary}
              dimBoundaryReference={mapTask === "edit-boundary"}
              zones={locationZones}
              editingZoneId={mapTask === "edit-zone" ? editingZoneId : null}
              referenceStands={referenceStands}
              showReferenceStands={showRefStands}
              baseLayer={baseLayer}
              draftPolygon={activeDraftPolygon}
              onChangeDraftPolygon={handleChangeActivePolygon}
              corridorPath={activeCorridorPath}
              corridorWidthMeters={activeCorridorWidth}
              onChangeCorridorPath={handleChangeActiveCorridor}
              pickedPoint={activePickedPoint}
              pickedPointLabel={
                mapTask === "edit-location-pin"
                  ? `Pusat ${selectedLocation?.name ?? "Kawasan"}`
                  : "Titik Kawasan Baru"
              }
              onPickPoint={handlePickLocationPoint}
              deleteVertexMode={deleteVertexMode}
              activeColor={activeShapeColor}
              center={mapCenter}
              zoom={selectedLocation?.defaultZoom ?? 16}
              viewTriggerKey={viewTriggerKey}
              focusBoundsPoints={focusBoundsOverride}
            />
          </div>

          {/* Bottom Legend & Auto-Centroid Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-semibold text-[#17352B]/75">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0 border-t-2 border-dashed border-[#C7432B]" />
                Batas Kawasan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F2A81D] border border-[#17352B]" />
                Booth Terdaftar
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-[#17352B] text-[#FFFDF7] text-[8px] font-black inline-flex items-center justify-center border border-[#F2A81D]">
                  1
                </span>
                Geser Sudut · Klik Kanan Hapus
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-[#FFFDF7] text-[#17352B] text-[9px] font-black inline-flex items-center justify-center border border-[#17352B]">
                  +
                </span>
                Geser untuk Belokan
              </span>
            </div>
            {activeCentroid && editorMapMode !== "pick-point" && (
              <span className="font-mono text-[10px] font-bold text-[#17352B]">
                Pusat: {activeCentroid[0].toFixed(5)},{" "}
                {activeCentroid[1].toFixed(5)}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

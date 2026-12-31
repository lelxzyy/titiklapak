"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import { formatIDR, WEEKDAY_OPTIONS, parseOpenDays, formatOpenDaysSelection } from "@/lib/stand-status";
import type { MapLocation, MapStand, MapZone } from "@/components/SunmorMap";
import type { LatLng } from "@/lib/sunmor-graph";
import { isDataImageUrl, safeImageSrc } from "@/lib/validators";
import {
  ShieldCheck,
  Store,
  Users,
  Map as MapIcon,
  Tag,
  CheckCircle,
  Star,
  Trash2,
  Plus,
  Save,
  User,
  Search,
  Eye,
  X,
  RotateCcw,
  AlertTriangle,
  History,
  Phone,
  Mail,
  MapPin,
  Clock,
  ExternalLink,
  Power,
  LocateFixed,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { useLanguage, type DictKey } from "@/lib/i18n";

const SunmorMap = dynamic(() => import("@/components/SunmorMap"), {
  ssr: false,
});

const EMPTY_PREVIEW_STANDS: MapStand[] = [];

interface AdminStand {
  id: string;
  code: string;
  name: string;
  ownerName: string;
  description: string;
  image: string;
  manualStatus: string;
  statusNote: string | null;
  statusUpdatedAt: string;
  openDays: string;
  openTime: string;
  closeTime: string;
  isFeatured: boolean;
  isVerified: boolean;
  isSample: boolean | null;
  visitCount: number;
  createdAt: string;
  lat: number;
  lng: number;
  category: { id: string; name: string; slug: string };
  zone: { id: string; code: string; name: string; locationId: string | null };
  location: { id: string; slug: string; name: string } | null;
  merchant: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
    isVerified: boolean;
  } | null;
  products: Array<{
    id: string;
    name: string;
    price: number;
    stockQty: number;
    stockStatus: string;
  }>;
  computedStatus: {
    status: string;
    updatedAgo: string;
    isOpenNow: boolean;
    scheduleSummary: string;
  };
}

interface AdminOverview {
  stats: {
    totalStands: number;
    openStands: number;
    activeScheduledStands: number;
    unverifiedStands: number;
    totalProducts: number;
    soldOutProducts: number;
    totalMerchants: number;
    totalVisits: number;
  };
  stands: AdminStand[];
  products: Array<{
    id: string;
    name: string;
    price: number;
    stockQty: number;
    stockStatus: string;
    stand: { code: string; name: string };
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    phone: string | null;
    isVerified: boolean;
    _count: { stands: number };
  }>;
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    image: string;
    accentColor: string;
    isActive?: boolean | null;
    _count: { stands: number };
  }>;
  zones: Array<{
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
  }>;
  locations?: Array<{
    id: string;
    slug: string;
    name: string;
    city: string;
    centerLat: number;
    centerLng: number;
    defaultZoom?: number;
    boundaryJson?: string;
    isActive?: boolean | null;
    _count: { stands: number; zones: number };
  }>;
  boundary: {
    id: string;
    name: string;
    polygonJson: string;
  } | null;
}

type AdminTab = "stands" | "users" | "categories" | "map";
type StandQueueFilter = "all" | "pending" | "approved" | "real" | "sample";
type StockFilter = "all" | "AVAILABLE" | "LIMITED_STOCK" | "SOLD_OUT";

interface AuditEntry {
  id: string;
  time: string;
  summary: string;
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  reasonInput?: {
    label: string;
    placeholder: string;
  };
  onConfirm: (reason?: string) => Promise<void> | void;
}

function validatePolygonInput(raw: string, lang: "id" | "en"): {
  valid: boolean;
  points: LatLng[];
  message: string;
} {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 3) {
      return {
        valid: false,
        points: [],
        message:
          lang === "en"
            ? "Polygon needs at least 3 [lat, lng] coordinates."
            : "Poligon minimal berisi 3 titik koordinat [lat, lng].",
      };
    }
    const points: LatLng[] = [];
    for (const pt of parsed) {
      if (
        !Array.isArray(pt) ||
        pt.length < 2 ||
        typeof pt[0] !== "number" ||
        typeof pt[1] !== "number" ||
        Number.isNaN(pt[0]) ||
        Number.isNaN(pt[1]) ||
        pt[0] < -90 ||
        pt[0] > 90 ||
        pt[1] < -180 ||
        pt[1] > 180
      ) {
        return {
          valid: false,
          points: [],
          message:
            lang === "en"
              ? "Every coordinate must be valid [lat, lng] numbers."
              : "Setiap titik wajib berupa pasangan angka [lat, lng] yang valid.",
        };
      }
      points.push([pt[0], pt[1]]);
    }
    return {
      valid: true,
      points,
      message:
        lang === "en"
          ? `Valid polygon (${points.length} vertices)`
          : `Valid: ${points.length} titik koordinat`,
    };
  } catch {
    return {
      valid: false,
      points: [],
      message:
        lang === "en"
          ? "Invalid JSON format."
          : "Format JSON belum valid.",
    };
  }
}

export default function AdminDashboardPage() {
  const { t, lang, categoryName } = useLanguage();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<AdminTab>("stands");
  const [toast, setToast] = useState<string | null>(null);
  const [undoAction, setUndoAction] = useState<{
    label: string;
    run: () => Promise<void>;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Confirm modal & session change log
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmReason, setConfirmReason] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [showAuditLog, setShowAuditLog] = useState(false);

  // Stands filter & search + review drawer
  const [standFilter, setStandFilter] = useState<StandQueueFilter>("all");
  const [standSearch, setStandSearch] = useState("");
  const [reviewStandCode, setReviewStandCode] = useState<string | null>(null);
  const [savingReviewEdit, setSavingReviewEdit] = useState(false);
  const [editStandForm, setEditStandForm] = useState({
    name: "",
    ownerName: "",
    description: "",
    categoryId: "",
    zoneId: "",
    openDays: "Sunday",
    openTime: "06:00",
    closeTime: "12:00",
    statusNote: "",
  });

  // Tab 3 Product search & filter
  const [productSearch, setProductSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");

  // New Category form
  const [newCat, setNewCat] = useState({
    name: "",
    image: "/images/bakso-bakar.jpg",
    accentColor: "#F2A81D",
  });

  // Boundary edit & preview state
  const [boundaryName, setBoundaryName] = useState("");
  const [boundaryPoly, setBoundaryPoly] = useState("");
  const [previewLocSlug, setPreviewLocSlug] = useState("sunmor-ugm");

  // New Location form (no misleading pre-filled default coords)
  const [newLoc, setNewLoc] = useState({
    name: "",
    city: "Yogyakarta",
    centerLat: "",
    centerLng: "",
  });
  const [newZone, setNewZone] = useState({
    code: "",
    name: "",
    description: "",
    locationId: "",
    centerLat: "",
    centerLng: "",
    color: "#C7432B",
  });
  const [mapPickTarget, setMapPickTarget] = useState<"location" | "zone">("location");
  const [zoneFilterLocId, setZoneFilterLocId] = useState<string>("ALL");
  const [mapCenterNonce, setMapCenterNonce] = useState(0);

  const recordLog = useCallback((summary: string) => {
    const time = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setAuditLogs((prev) => [
      { id: `${Date.now()}-${Math.random()}`, time, summary },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const notify = useCallback(
    (msg: string, undo?: { label: string; run: () => Promise<void> }) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast(msg);
      setUndoAction(undo ?? null);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        setUndoAction(null);
      }, undo ? 8000 : 3500);
    },
    []
  );

  const loadOverview = useCallback(async () => {
    try {
      const meRes = await fetch("/api/auth/me");
      const me = await meRes.json();
      if (!me?.user || me.user.role !== "ADMIN") {
        router.push("/login");
        return;
      }

      const res = await fetch("/api/admin/overview");
      if (!res.ok) {
        router.push("/login");
        return;
      }
      const json: AdminOverview = await res.json();
      setData(json);
      if (json.boundary) {
        setBoundaryName(json.boundary.name);
        setBoundaryPoly(json.boundary.polygonJson);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const reviewStand = useMemo(
    () =>
      reviewStandCode && data
        ? data.stands.find((s) => s.code === reviewStandCode) ?? null
        : null,
    [reviewStandCode, data]
  );

  function openReviewDrawer(stand: AdminStand) {
    setReviewStandCode(stand.code);
    const parsedDays = parseOpenDays(stand.openDays);
    setEditStandForm({
      name: stand.name,
      ownerName: stand.ownerName,
      description: stand.description,
      categoryId: stand.category.id,
      zoneId: stand.zone.id,
      openDays: parsedDays.valid ? parsedDays.normalized : "Sunday",
      openTime: stand.openTime,
      closeTime: stand.closeTime,
      statusNote: stand.statusNote ?? "",
    });
  }

  async function toggleStandField(
    code: string,
    payload: {
      isFeatured?: boolean;
      isVerified?: boolean;
      isSample?: boolean;
      manualStatus?: string;
    },
    skipUndo = false
  ) {
    const existing = data?.stands.find((s) => s.code === code);
    const prevData = data;
    setData((prev) =>
      prev
        ? {
            ...prev,
            stands: prev.stands.map((s) =>
              s.code === code ? { ...s, ...payload } : s
            ),
          }
        : prev
    );

    try {
      const res = await fetch(`/api/stands/${code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setData(prevData);
        notify(t("aToastStandUpdateFail", { code }));
        return;
      }
      const json = await res.json();
      if (json?.stand) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                stands: prev.stands.map((s) =>
                  s.code === code
                    ? {
                        ...s,
                        manualStatus: json.stand.manualStatus,
                        isFeatured: json.stand.isFeatured,
                        isVerified: json.stand.isVerified,
                        isSample: json.stand.isSample,
                        computedStatus: json.stand.computedStatus,
                      }
                    : s
                ),
              }
            : prev
        );
      }

      const changedKeys = Object.keys(payload).join(", ");
      recordLog(`${code}: ubah ${changedKeys}`);

      const undoPayload: Record<string, unknown> = {};
      if (existing) {
        if (payload.isFeatured !== undefined)
          undoPayload.isFeatured = existing.isFeatured;
        if (payload.isVerified !== undefined)
          undoPayload.isVerified = existing.isVerified;
        if (payload.isSample !== undefined)
          undoPayload.isSample = Boolean(existing.isSample);
        if (payload.manualStatus !== undefined)
          undoPayload.manualStatus = existing.manualStatus;
      }

      notify(
        t("aToastStandUpdated", { code }),
        !skipUndo && existing
          ? {
              label: lang === "en" ? "Undo" : "Urungkan",
              run: async () => {
                await toggleStandField(
                  code,
                  undoPayload as typeof payload,
                  true
                );
              },
            }
          : undefined
      );
    } catch {
      setData(prevData);
      notify(t("dConnectionError"));
    }
  }

  async function verifyStandDecision(
    code: string,
    approve: boolean,
    reason?: string,
    skipUndo = false
  ) {
    const res = await fetch(`/api/admin/stands/${code}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        isVerified: approve,
        ...(reason ? { rejectionReason: reason } : {}),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(json.error || t("aToastStandUpdateFail", { code }));
      return;
    }
    recordLog(
      approve
        ? `${code}: Disetujui Admin (tampil di publik)`
        : `${code}: Ditolak / Pending (${reason || "tanpa alasan"})`
    );
    notify(
      approve
        ? lang === "en"
          ? `${code} approved and published.`
          : `${code} disetujui dan tampil di katalog & peta.`
        : lang === "en"
        ? `${code} marked pending / rejected.`
        : `${code} dikembalikan ke status menunggu${reason ? " dengan alasan" : ""}.`,
      !skipUndo
        ? {
            label: lang === "en" ? "Undo" : "Urungkan",
            run: async () => {
              await verifyStandDecision(code, !approve, undefined, true);
            },
          }
        : undefined
    );
    await loadOverview();
  }

  /**
   * Buka dialog konfirmasi pencabutan persetujuan/penolakan booth dengan kolom alasan opsional.
   */
  function requestRevokeApproval(stand: AdminStand) {
    setConfirmReason("");
    setConfirmDialog({
      title: stand.isVerified
        ? `Cabut Persetujuan ${stand.code}?`
        : `Tolak Pengajuan ${stand.code}?`,
      message: `Booth "${stand.name}" akan dikembalikan ke status Menunggu dan disembunyikan dari katalog serta peta publik hingga disetujui ulang.`,
      confirmLabel: "Ya, Kembalikan ke Menunggu",
      danger: true,
      reasonInput: {
        label: "Alasan Penolakan / Catatan ke Pedagang (opsional)",
        placeholder:
          "Contoh: Foto booth belum jelas atau titik peta belum sesuai zona",
      },
      onConfirm: (reason) =>
        verifyStandDecision(stand.code, false, reason || undefined),
    });
  }

  async function saveStandContentEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewStand || savingReviewEdit) return;
    setSavingReviewEdit(true);
    try {
      const res = await fetch(`/api/stands/${reviewStand.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editStandForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(json.error || t("aToastStandUpdateFail", { code: reviewStand.code }));
        return;
      }
      recordLog(`${reviewStand.code}: Edit profil/jadwal oleh Admin`);
      notify(t("aToastStandUpdated", { code: reviewStand.code }));
      await loadOverview();
    } catch {
      notify(t("dConnectionError"));
    } finally {
      setSavingReviewEdit(false);
    }
  }

  function requestDeleteStand(code: string, name: string) {
    setConfirmDialog({
      title: lang === "en" ? `Delete Booth ${code}?` : `Hapus Booth ${code}?`,
      message:
        lang === "en"
          ? `Booth "${name}" and all its products will be permanently deleted.`
          : `Booth "${name}" beserta seluruh produknya akan dihapus permanen dan tidak bisa dikembalikan.`,
      confirmLabel: lang === "en" ? "Delete Booth" : "Ya, Hapus Permanen",
      danger: true,
      onConfirm: async () => {
        const res = await fetch(`/api/stands/${code}`, { method: "DELETE" });
        if (res.ok) {
          recordLog(`${code}: Booth "${name}" dihapus permanen`);
          if (reviewStandCode === code) setReviewStandCode(null);
          notify(t("aToastStandDeleted", { code }));
          await loadOverview();
        } else {
          notify(t("aToastStandDeleteFail", { code }));
        }
      },
    });
  }

  async function updateUser(
    id: string,
    payload: { role?: string; isVerified?: boolean },
    userName: string
  ) {
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        recordLog(
          `Akun ${userName}: ${
            payload.role ? `ubah peran → ${payload.role}` : `emailVerified → ${payload.isVerified}`
          }`
        );
        notify(t("aToastUserUpdated"));
        await loadOverview();
      } else {
        notify(json.error || t("dConnectionError"));
      }
    } catch {
      notify(t("dConnectionError"));
    }
  }

  async function adjustProductStockAdmin(
    productId: string,
    payload: { stockQty?: number; stockStatus?: string }
  ) {
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        notify(t("mToastStockFail"));
        return;
      }
      recordLog(`Stok produk ID ${productId.slice(-5)} diperbarui admin`);
      notify(t("mToastStockOk"));
      await loadOverview();
    } catch {
      notify(t("dConnectionError"));
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newCat),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        recordLog(`Kategori baru ditambahkan: ${newCat.name}`);
        setNewCat({
          name: "",
          image: "/images/bakso-bakar.jpg",
          accentColor: "#F2A81D",
        });
        notify(t("aToastCategoryAdded"));
        await loadOverview();
      } else {
        notify(json.error || t("dConnectionError"));
      }
    } catch {
      notify(t("dConnectionError"));
    }
  }

  async function toggleCategoryActive(
    catId: string,
    catName: string,
    nextActive: boolean,
    skipUndo = false
  ) {
    const res = await fetch(`/api/categories/${catId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextActive }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(json.error || "Gagal mengubah status kategori.");
      return;
    }
    recordLog(
      `Kategori "${catName}" ${nextActive ? "diaktifkan" : "dinonaktifkan"}`
    );
    notify(
      nextActive
        ? `Kategori "${catName}" kembali aktif di publik.`
        : `Kategori "${catName}" dinonaktifkan dari publik.`,
      !skipUndo
        ? {
            label: lang === "en" ? "Undo" : "Urungkan",
            run: async () => {
              await toggleCategoryActive(catId, catName, !nextActive, true);
            },
          }
        : undefined
    );
    await loadOverview();
  }

  function requestToggleCategoryActive(
    cat: AdminOverview["categories"][number]
  ) {
    const currentlyActive = cat.isActive !== false;
    if (!currentlyActive) {
      void toggleCategoryActive(cat.id, cat.name, true);
      return;
    }

    const activeCount = (data?.categories ?? []).filter(
      (c) => c.isActive !== false
    ).length;
    if (activeCount <= 1) {
      notify("Minimal harus ada 1 kategori UMKM yang aktif.");
      return;
    }

    setConfirmReason("");
    setConfirmDialog({
      title: `Nonaktifkan Kategori ${cat.name}?`,
      message: `Kategori "${cat.name}" dan ${cat._count.stands} booth di dalamnya akan disembunyikan sementara dari Beranda, Katalog, Peta, Budget Hunter, Quest, dan Titi AI tanpa menghapus datanya.`,
      confirmLabel: "Ya, Nonaktifkan",
      danger: true,
      onConfirm: () => toggleCategoryActive(cat.id, cat.name, false),
    });
  }

  function requestDeleteCategory(cat: AdminOverview["categories"][number]) {
    const allCats = data?.categories ?? [];
    if (allCats.length <= 1) {
      notify("Minimal harus tersisa 1 kategori di sistem.");
      return;
    }
    const otherActiveCount = allCats.filter(
      (c) => c.id !== cat.id && c.isActive !== false
    ).length;
    if (otherActiveCount === 0) {
      notify(
        "Aktifkan kategori lain terlebih dahulu sebelum menghapus satu-satunya kategori aktif."
      );
      return;
    }

    const hasStands = cat._count.stands > 0;
    setConfirmReason("");
    setConfirmDialog({
      title: `Hapus Kategori ${cat.name}?`,
      message: hasStands
        ? `PERINGATAN: Kategori "${cat.name}" masih memiliki ${cat._count.stands} booth. Menghapus kategori ini akan menghapus PERMANEN seluruh booth, produk, bookmark, dan stempel di dalamnya. Gunakan "Nonaktifkan" jika hanya ingin menyembunyikannya sementara.`
        : `Kategori "${cat.name}" belum memiliki booth dan akan dihapus permanen.`,
      confirmLabel: hasStands ? "Ya, Hapus Kategori & Booth" : "Ya, Hapus Permanen",
      danger: true,
      onConfirm: async () => {
        const res = await fetch(`/api/categories/${cat.id}?force=true`, {
          method: "DELETE",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify(json.error || t("aToastCategoryDeleteFail"));
          return;
        }
        recordLog(
          `Kategori "${cat.name}" dihapus permanen (${json.deletedStands ?? 0} booth)`
        );
        notify(t("aToastCategoryDeleted"));
        await loadOverview();
      },
    });
  }

  async function saveZone(zoneId: string, name: string, color: string) {
    try {
      const res = await fetch(`/api/zones/${zoneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        recordLog(`Zona diperbarui: ${name}`);
        notify(t("aToastZoneUpdated"));
        await loadOverview();
      } else {
        notify(json.error || t("dConnectionError"));
      }
    } catch {
      notify(t("dConnectionError"));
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
    await loadOverview();
  }

  function requestToggleZoneActive(zone: AdminOverview["zones"][number]) {
    const currentlyActive = zone.isActive !== false;
    if (!currentlyActive) {
      void toggleZoneActive(zone.id, zone.code, true);
      return;
    }

    const activeZonesCount = (data?.zones ?? []).filter(
      (z) => z.isActive !== false
    ).length;
    if (activeZonesCount <= 1) {
      notify("Minimal harus ada 1 zona Sunmor yang aktif.");
      return;
    }

    setConfirmReason("");
    setConfirmDialog({
      title: `Nonaktifkan Zona ${zone.code}?`,
      message: `Zona "${zone.code} (${zone.name})" dan ${zone._count.stands} booth di dalamnya akan disembunyikan sementara dari Beranda, Katalog, Peta, Budget Hunter, Quest, dan Titi AI tanpa menghapus datanya.`,
      confirmLabel: "Ya, Nonaktifkan",
      danger: true,
      onConfirm: () => toggleZoneActive(zone.id, zone.code, false),
    });
  }

  function requestDeleteZone(zone: AdminOverview["zones"][number]) {
    const allZones = data?.zones ?? [];
    if (allZones.length <= 1) {
      notify("Minimal harus tersisa 1 zona di sistem.");
      return;
    }
    const otherActiveCount = allZones.filter(
      (z) => z.id !== zone.id && z.isActive !== false
    ).length;
    if (otherActiveCount === 0) {
      notify(
        "Aktifkan zona lain terlebih dahulu sebelum menghapus satu-satunya zona aktif."
      );
      return;
    }

    const hasStands = zone._count.stands > 0;
    setConfirmReason("");
    setConfirmDialog({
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
        recordLog(
          `Zona "${zone.code}" dihapus permanen (${json.deletedStands ?? 0} booth)`
        );
        notify(`Zona "${zone.code}" berhasil dihapus.`);
        await loadOverview();
      },
    });
  }

  const boundaryValidation = useMemo(
    () => validatePolygonInput(boundaryPoly, lang),
    [boundaryPoly, lang]
  );

  function requestSaveBoundary(e: React.FormEvent) {
    e.preventDefault();
    if (!boundaryValidation.valid) {
      notify(boundaryValidation.message);
      return;
    }
    setConfirmDialog({
      title: lang === "en" ? "Save Area Boundary?" : "Simpan Batas Area Peta?",
      message:
        lang === "en"
          ? `This updates the map boundary polygon (${boundaryValidation.points.length} vertices).`
          : `Perubahan batas area (${boundaryValidation.points.length} titik koordinat) akan langsung tampil di peta publik.`,
      confirmLabel: lang === "en" ? "Save Boundary" : "Ya, Simpan Batas Area",
      onConfirm: async () => {
        const res = await fetch("/api/map-boundary", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: boundaryName,
            polygonJson: boundaryPoly,
          }),
        });
        if (res.ok) {
          recordLog(`Batas area "${boundaryName}" diperbarui`);
          notify(t("aToastBoundarySaved"));
          await loadOverview();
        } else {
          notify(t("aToastBoundaryFail"));
        }
      },
    });
  }

  async function createLocation(e: React.FormEvent) {
    e.preventDefault();
    const lat = Number(newLoc.centerLat);
    const lng = Number(newLoc.centerLng);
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
          ? "Click the preview map or enter valid Latitude and Longitude."
          : "Klik peta pratinjau atau masukkan Latitude & Longitude yang valid."
      );
      return;
    }
    const res = await fetch("/api/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newLoc.name,
        city: newLoc.city,
        centerLat: lat,
        centerLng: lng,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      recordLog(`Kawasan baru ditambahkan: ${json.location.name}`);
      setNewLoc({ name: "", city: "Yogyakarta", centerLat: "", centerLng: "" });
      setPreviewLocSlug(json.location.slug);
      setNewZone((prev) => ({ ...prev, locationId: json.location.id }));
      notify(t("aToastAreaAdded", { name: json.location.name }));
      await loadOverview();
    } else {
      notify(json.error || t("aToastAreaAddFail"));
    }
  }

  async function createZone(e: React.FormEvent) {
    e.preventDefault();
    const targetLoc =
      data?.locations?.find((l) => l.id === newZone.locationId) ??
      data?.locations?.find((l) => l.slug === previewLocSlug) ??
      data?.locations?.[0] ??
      null;

    const hasCustomLat = newZone.centerLat.trim() !== "";
    const hasCustomLng = newZone.centerLng.trim() !== "";
    if (hasCustomLat !== hasCustomLng) {
      notify("Isi kedua koordinat Latitude & Longitude zona, atau kosongkan keduanya.");
      return;
    }

    const centerLat = hasCustomLat
      ? Number(newZone.centerLat)
      : targetLoc?.centerLat ?? -7.7705;
    const centerLng = hasCustomLng
      ? Number(newZone.centerLng)
      : targetLoc?.centerLng ?? 110.3837;

    if (
      !Number.isFinite(centerLat) ||
      !Number.isFinite(centerLng) ||
      centerLat < -90 ||
      centerLat > 90 ||
      centerLng < -180 ||
      centerLng > 180
    ) {
      notify("Koordinat zona tidak valid. Klik peta atau cek angka Latitude/Longitude.");
      return;
    }

    const d = 0.0008;
    const polygonJson = JSON.stringify([
      [centerLat - d, centerLng - d],
      [centerLat - d, centerLng + d],
      [centerLat + d, centerLng + d],
      [centerLat + d, centerLng - d],
    ]);

    const res = await fetch("/api/zones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: newZone.code.trim().toUpperCase(),
        name: newZone.name.trim(),
        description: newZone.description.trim(),
        color: newZone.color,
        locationId: targetLoc?.id,
        centerLat,
        centerLng,
        polygonJson,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      recordLog(`Zona baru ditambahkan: ${json.zone.code} (${json.zone.name})`);
      setNewZone((prev) => ({
        ...prev,
        code: "",
        name: "",
        description: "",
        centerLat: "",
        centerLng: "",
      }));
      if (targetLoc?.slug) setPreviewLocSlug(targetLoc.slug);
      notify(`Zona "${json.zone.code}" berhasil ditambahkan.`);
      await loadOverview();
    } else {
      notify(json.error || "Gagal menambahkan zona baru.");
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
      notify(
        json.error ||
          (lang === "en"
            ? "Failed to update location status."
            : "Gagal mengubah status kawasan.")
      );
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
    await loadOverview();
  }

  function requestToggleLocationActive(
    loc: NonNullable<AdminOverview["locations"]>[number]
  ) {
    const currentlyActive = loc.isActive !== false;
    if (!currentlyActive) {
      void toggleLocationActive(loc.id, loc.name, true);
      return;
    }

    const activeLocationsCount = (data?.locations ?? []).filter(
      (l) => l.isActive !== false
    ).length;
    if (activeLocationsCount <= 1) {
      notify("Minimal harus ada 1 kawasan Sunmor yang aktif.");
      return;
    }

    setConfirmReason("");
    setConfirmDialog({
      title: `Nonaktifkan ${loc.name}?`,
      message: `Kawasan "${loc.name}" (${loc._count.zones} zona, ${loc._count.stands} booth) akan disembunyikan sementara dari Beranda, Katalog, Peta, Budget Hunter, Quest, dan Titi AI tanpa menghapus datanya.`,
      confirmLabel: "Ya, Nonaktifkan",
      danger: true,
      onConfirm: () => toggleLocationActive(loc.id, loc.name, false),
    });
  }

  function requestDeleteLocation(
    loc: NonNullable<AdminOverview["locations"]>[number]
  ) {
    const allLocs = data?.locations ?? [];
    if (allLocs.length <= 1) {
      notify("Minimal harus tersisa 1 kawasan di sistem.");
      return;
    }
    const otherActiveCount = allLocs.filter(
      (l) => l.id !== loc.id && l.isActive !== false
    ).length;
    if (otherActiveCount === 0) {
      notify(
        "Aktifkan kawasan lain terlebih dahulu sebelum menghapus satu-satunya kawasan aktif."
      );
      return;
    }

    const hasChildren = loc._count.stands > 0 || loc._count.zones > 0;
    setConfirmReason("");
    setConfirmDialog({
      title: `Hapus Kawasan ${loc.name}?`,
      message: hasChildren
        ? `PERINGATAN: Kawasan "${loc.name}" masih memiliki ${loc._count.zones} zona dan ${loc._count.stands} booth. Menghapusnya akan menghapus PERMANEN seluruh zona, booth, produk, bookmark, dan stempel di dalamnya. Gunakan "Nonaktifkan" jika hanya ingin menyembunyikan sementara.`
        : `Kawasan "${loc.name}" belum memiliki zona maupun booth dan akan dihapus permanen.`,
      confirmLabel: hasChildren ? "Ya, Hapus Kawasan & Booth" : "Ya, Hapus Permanen",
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
        if (previewLocSlug === loc.slug) {
          const fallback = allLocs.find((l) => l.id !== loc.id);
          if (fallback) setPreviewLocSlug(fallback.slug);
        }
        notify(`Kawasan "${loc.name}" berhasil dihapus.`);
        await loadOverview();
      },
    });
  }

  const filteredStands = useMemo(() => {
    if (!data) return [];
    const q = standSearch.trim().toLowerCase();
    return data.stands.filter((s) => {
      if (standFilter === "pending" && s.isVerified) return false;
      if (standFilter === "approved" && !s.isVerified) return false;
      if (standFilter === "real" && s.isSample) return false;
      if (standFilter === "sample" && !s.isSample) return false;
      if (q) {
        const hay = `${s.code} ${s.name} ${s.ownerName} ${s.location?.name ?? ""} ${s.zone.code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, standFilter, standSearch]);

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    const q = productSearch.trim().toLowerCase();
    return data.products.filter((p) => {
      if (stockFilter !== "all" && p.stockStatus !== stockFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.stand.code} ${p.stand.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, productSearch, stockFilter]);

  const previewLocationObj: MapLocation | null = useMemo(
    () =>
      (data?.locations?.find((l) => l.slug === previewLocSlug) as MapLocation | undefined) ??
      (data?.locations?.[0] as MapLocation | undefined) ??
      null,
    [data?.locations, previewLocSlug]
  );

  const previewBoundary: LatLng[] = useMemo(() => {
    if (previewLocationObj?.boundaryJson) {
      try {
        const locPts = JSON.parse(previewLocationObj.boundaryJson) as LatLng[];
        if (Array.isArray(locPts) && locPts.length >= 3) return locPts;
      } catch {}
    }
    return boundaryValidation.valid ? boundaryValidation.points : [];
  }, [previewLocationObj?.boundaryJson, boundaryValidation]);

  const previewZones: MapZone[] = useMemo(() => {
    const all = data?.zones ?? [];
    return (
      previewLocationObj
        ? all.filter(
            (z) => z.isActive !== false && z.locationId === previewLocationObj.id
          )
        : all.filter((z) => z.isActive !== false)
    ) as MapZone[];
  }, [data?.zones, previewLocationObj]);

  const previewCenter: LatLng = useMemo(
    () =>
      previewLocationObj
        ? [previewLocationObj.centerLat, previewLocationObj.centerLng]
        : [-7.770327, 110.384622],
    [previewLocationObj]
  );

  const draftPickedPoint: LatLng | null = useMemo(() => {
    const rawLat = mapPickTarget === "zone" ? newZone.centerLat : newLoc.centerLat;
    const rawLng = mapPickTarget === "zone" ? newZone.centerLng : newLoc.centerLng;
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
    mapPickTarget,
    newZone.centerLat,
    newZone.centerLng,
    newLoc.centerLat,
    newLoc.centerLng,
  ]);

  const handlePreviewMapClick = useCallback(
    (lat: number, lng: number) => {
      const latStr = lat.toFixed(6);
      const lngStr = lng.toFixed(6);
      if (mapPickTarget === "zone") {
        setNewZone((prev) => ({
          ...prev,
          centerLat: latStr,
          centerLng: lngStr,
        }));
        notify(`Koordinat zona baru diisi: ${latStr}, ${lngStr}`);
      } else {
        setNewLoc((prev) => ({
          ...prev,
          centerLat: latStr,
          centerLng: lngStr,
        }));
        notify(`Koordinat kawasan baru diisi: ${latStr}, ${lngStr}`);
      }
    },
    [mapPickTarget, notify]
  );

  if (loading || !data) {
    return (
      <Shell>
        <LoadingScreen subtitle={t("aLoading")} />
      </Shell>
    );
  }

  const pendingCount = data.stands.filter((s) => !s.isVerified).length;
  const approvedCount = data.stands.length - pendingCount;
  const sampleCount = data.stands.filter((s) => s.isSample).length;
  const realCount = data.stands.length - sampleCount;

  const reviewOpenDaysParsed = parseOpenDays(editStandForm.openDays);
  const reviewDayIndices = reviewOpenDaysParsed.valid
    ? reviewOpenDaysParsed.days
    : [0];

  return (
    <Shell>
      {/* Floating overlays placed outside space-y section so margin-bottom does not crop fixed inset-0 */}
      {toast && (
        <div className="fixed bottom-24 md:bottom-6 right-4 z-[90] rounded-2xl bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] editorial-shadow-sm px-4 py-2.5 text-xs font-bold flex items-center gap-3 max-w-sm">
          <span className="min-w-0 flex-1">{toast}</span>
          {undoAction && (
            <button
              type="button"
              onClick={async () => {
                const run = undoAction.run;
                setUndoAction(null);
                setToast(null);
                await run();
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[#F2A81D] text-[#17352B] px-3 py-1 text-[11px] font-black uppercase cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" /> {undoAction.label}
            </button>
          )}
        </div>
      )}

      {/* Modal Konfirmasi Aksi Penting / Merusak */}
      {confirmDialog && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (!confirmBusy && e.target === e.currentTarget) {
              setConfirmDialog(null);
              setConfirmReason("");
            }
          }}
          className="fixed inset-0 z-[80] bg-[#17352B]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#FFFDF7] border-2 border-[#17352B] shadow-[0_18px_45px_rgba(23,53,43,0.35)] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-2xl border-2 border-[#17352B] flex items-center justify-center shrink-0 ${
                  confirmDialog.danger
                    ? "bg-[#C7432B] text-white"
                    : "bg-[#F2A81D] text-[#17352B]"
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h2 className="text-base font-black uppercase text-[#17352B]">
                  {confirmDialog.title}
                </h2>
                <p className="text-xs text-[#17352B]/80 leading-relaxed">
                  {confirmDialog.message}
                </p>
              </div>
            </div>
            {confirmDialog.reasonInput && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-[#17352B]">
                  {confirmDialog.reasonInput.label}
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={confirmReason}
                  onChange={(e) => setConfirmReason(e.target.value)}
                  placeholder={confirmDialog.reasonInput.placeholder}
                  className="w-full h-10 px-3.5 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
                />
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => {
                  setConfirmDialog(null);
                  setConfirmReason("");
                }}
                className="rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] px-4 py-2 text-xs font-bold uppercase cursor-pointer hover:bg-[#efe4c9]"
              >
                {t("dCancel")}
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  const submittedReason = confirmReason.trim();
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm(submittedReason);
                  } finally {
                    setConfirmBusy(false);
                    setConfirmDialog(null);
                    setConfirmReason("");
                  }
                }}
                className={`rounded-full border-[1.5px] border-[#17352B] px-5 py-2 text-xs font-extrabold uppercase cursor-pointer disabled:opacity-60 ${
                  confirmDialog.danger
                    ? "bg-[#C7432B] text-white hover:bg-[#a83520]"
                    : "bg-[#17624A] text-white hover:bg-[#17352B]"
                }`}
              >
                {confirmBusy ? t("dSaving") : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer Panel Peninjauan & Edit Booth */}
      {reviewStand && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Peninjauan ${reviewStand.code}`}
          className="fixed inset-0 z-[75] bg-[#17352B]/60 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReviewStandCode(null);
          }}
        >
          <div className="w-full max-w-2xl h-dvh max-h-dvh bg-[#FFFDF7] border-l-2 border-[#17352B] shadow-[-12px_0_40px_rgba(23,53,43,0.28)] overflow-y-auto p-5 sm:p-7 pb-24 sm:pb-8 space-y-6">
              <div className="flex items-start justify-between gap-3 border-b-[1.5px] border-[#17352B] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black uppercase text-[#C7432B]">
                      {reviewStand.code}
                    </span>
                    <span
                      className={`rounded-full border border-[#17352B] px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        reviewStand.isVerified
                          ? "bg-[#dff2e4] text-[#11603f]"
                          : "bg-[#fff0c2] text-[#7a5600]"
                      }`}
                    >
                      {reviewStand.isVerified
                        ? lang === "en"
                          ? "Admin Approved"
                          : "Disetujui Admin"
                        : lang === "en"
                        ? "Pending Review"
                        : "Menunggu Persetujuan"}
                    </span>
                    <span className="rounded-full border border-[#17352B]/40 bg-[#FBF3DF] px-2.5 py-0.5 text-[10px] font-bold">
                      {reviewStand.isSample ? t("sampleBoothBadge") : t("aRealData")}
                    </span>
                  </div>
                  <h2 className="text-xl font-black uppercase mt-1">
                    {reviewStand.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewStandCode(null)}
                  aria-label="Tutup panel"
                  className="p-2 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] hover:bg-[#17352B] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Detail Foto, Kontak, Peta & Persetujuan */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-4 relative h-40 rounded-2xl border-[1.5px] border-[#17352B] overflow-hidden bg-[#FBF3DF]">
                  <Image
                    src={safeImageSrc(reviewStand.image)}
                    alt={reviewStand.name}
                    fill
                    sizes="200px"
                    unoptimized={isDataImageUrl(safeImageSrc(reviewStand.image))}
                    className="object-cover"
                  />
                </div>
                <div className="sm:col-span-8 rounded-2xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-4 space-y-2 text-xs">
                  <p className="font-bold flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#C7432B]" />
                    <span>Pemilik: {reviewStand.ownerName}</span>
                    {reviewStand.merchant && (
                      <span className="text-[#17352B]/65">
                        ({reviewStand.merchant.name})
                      </span>
                    )}
                  </p>
                  {reviewStand.merchant?.email && (
                    <p className="flex items-center gap-1.5 text-[#17352B]/80">
                      <Mail className="w-3.5 h-3.5 text-[#17624A]" />
                      {reviewStand.merchant.email}
                    </p>
                  )}
                  {reviewStand.merchant?.phone && (
                    <p className="flex items-center gap-1.5 text-[#17352B]/80">
                      <Phone className="w-3.5 h-3.5 text-[#17624A]" />
                      {reviewStand.merchant.phone}
                    </p>
                  )}
                  <p className="flex items-center gap-1.5 text-[#17352B]/80">
                    <MapPin className="w-3.5 h-3.5 text-[#C7432B]" />
                    {reviewStand.location?.name ?? "Sunmor UGM"} · {reviewStand.zone.code} (
                    {reviewStand.lat.toFixed(5)}, {reviewStand.lng.toFixed(5)})
                  </p>
                  <p className="flex items-center gap-1.5 text-[#17352B]/80">
                    <Clock className="w-3.5 h-3.5 text-[#17352B]" />
                    {reviewStand.openDays} · {reviewStand.openTime}–{reviewStand.closeTime} WIB
                  </p>
                  <div className="pt-1 flex flex-wrap gap-2">
                    <Link
                      href={`/map?stand=${reviewStand.code}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FFFDF7] px-3 py-1 text-[11px] font-bold hover:bg-[#F2A81D]"
                    >
                      Lihat Titik di Peta <ExternalLink className="w-3 h-3" />
                    </Link>
                    <Link
                      href={`/stands/${reviewStand.code}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FFFDF7] px-3 py-1 text-[11px] font-bold hover:bg-[#F2A81D]"
                    >
                      Halaman Publik <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* Aksi Setujui / Tolak dengan Konfirmasi */}
              <div className="rounded-2xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] p-4 space-y-3">
                <p className="text-xs font-black uppercase">
                  Keputusan Peninjauan Admin
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => verifyStandDecision(reviewStand.code, true)}
                    className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#17624A] text-white px-5 py-2 text-xs font-extrabold uppercase cursor-pointer hover:bg-[#17352B]"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    {reviewStand.isVerified
                      ? "Sudah Disetujui (Perbarui)"
                      : "Setujui & Tayangkan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestRevokeApproval(reviewStand)}
                    className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-white px-5 py-2 text-xs font-extrabold uppercase cursor-pointer hover:bg-[#a83520]"
                  >
                    Tolak / Kembalikan ke Menunggu
                  </button>
                </div>
              </div>

              {/* Menu & Stok Pengajuan */}
              <div className="space-y-2">
                <p className="text-xs font-black uppercase">
                  Menu & Stok Booth ({reviewStand.products.length})
                </p>
                {reviewStand.products.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#17352B]/30 p-3 text-xs text-[#17352B]/70">
                    Pedagang belum menambahkan produk pada booth ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {reviewStand.products.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-[#17352B] bg-[#FBF3DF] p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-extrabold truncate">{p.name}</p>
                          <p className="text-[#C7432B] font-bold">
                            {formatIDR(p.price)}
                          </p>
                        </div>
                        <StockStatusBadge status={p.stockStatus} qty={p.stockQty} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Form Edit Isi Booth oleh Admin */}
              <form
                onSubmit={saveStandContentEdit}
                className="rounded-2xl border-[1.5px] border-[#17352B] bg-[#FFFDF7] p-4 space-y-3"
              >
                <p className="text-xs font-black uppercase text-[#17624A]">
                  Edit Data Booth (Admin)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Nama Stand
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={editStandForm.name}
                      onChange={(e) =>
                        setEditStandForm((f) => ({ ...f, name: e.target.value }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Nama Pemilik
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={editStandForm.ownerName}
                      onChange={(e) =>
                        setEditStandForm((f) => ({
                          ...f,
                          ownerName: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase mb-1">
                    Deskripsi
                  </label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={editStandForm.description}
                    onChange={(e) =>
                      setEditStandForm((f) => ({
                        ...f,
                        description: e.target.value,
                      }))
                    }
                    className="w-full p-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Kategori
                    </label>
                    <select
                      value={editStandForm.categoryId}
                      onChange={(e) =>
                        setEditStandForm((f) => ({
                          ...f,
                          categoryId: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    >
                      {data.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {categoryName(c.slug, c.name)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Zona
                    </label>
                    <select
                      value={editStandForm.zoneId}
                      onChange={(e) =>
                        setEditStandForm((f) => ({
                          ...f,
                          zoneId: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    >
                      {data.zones
                        .filter(
                          (z) =>
                            !reviewStand.location?.id ||
                            z.locationId === reviewStand.location.id
                        )
                        .map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.code}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[10px] font-bold uppercase">
                    Hari Buka
                  </span>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAY_OPTIONS.map((d) => {
                      const active = reviewDayIndices.includes(d.index);
                      return (
                        <button
                          key={d.key}
                          type="button"
                          onClick={() => {
                            const exists = reviewDayIndices.includes(d.index);
                            if (exists && reviewDayIndices.length <= 1) return;
                            const next = exists
                              ? reviewDayIndices.filter((x) => x !== d.index)
                              : [...reviewDayIndices, d.index];
                            setEditStandForm((f) => ({
                              ...f,
                              openDays: formatOpenDaysSelection(next),
                            }));
                          }}
                          className={`h-8 rounded-lg border text-[10px] font-extrabold cursor-pointer ${
                            active
                              ? "bg-[#17352B] text-white border-[#17352B]"
                              : "bg-[#FBF3DF] text-[#17352B] border-[#17352B]/30"
                          }`}
                        >
                          {d.idShort}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Jam Buka (WIB)
                    </label>
                    <input
                      type="text"
                      pattern="^([01]\d|2[0-3]):[0-5]\d$"
                      value={editStandForm.openTime}
                      onChange={(e) =>
                        setEditStandForm((f) => ({
                          ...f,
                          openTime: e.target.value,
                        }))
                      }
                      placeholder="06:00"
                      className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Jam Tutup (WIB)
                    </label>
                    <input
                      type="text"
                      pattern="^([01]\d|2[0-3]):[0-5]\d$"
                      value={editStandForm.closeTime}
                      onChange={(e) =>
                        setEditStandForm((f) => ({
                          ...f,
                          closeTime: e.target.value,
                        }))
                      }
                      placeholder="12:00"
                      className="w-full h-9 px-3 rounded-lg border border-[#17352B] bg-[#FBF3DF] text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingReviewEdit}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#17352B] text-[#FBF3DF] border border-[#17352B] px-5 py-2 text-xs font-extrabold uppercase cursor-pointer hover:bg-[#17624A] disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingReviewEdit ? t("dSaving") : "Simpan Perubahan Booth"}
                </button>
              </form>
            </div>
          </div>
        )}

      <section className="py-7 sm:py-10 space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[1.5px] border-[#17352B] pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#C7432B]">
              <ShieldCheck className="w-3.5 h-3.5" /> {t("aConsole")}
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight mt-0.5">
              {t("aMonitoring")}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {auditLogs.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAuditLog((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#F2A81D] text-[#17352B] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer"
              >
                <History className="w-4 h-4" /> Riwayat ({auditLogs.length})
              </button>
            )}
            <Link
              href="/account"
              className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-[#17352B] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
            >
              <User className="w-4 h-4" />{" "}
              {lang === "en" ? "Profile & Password" : "Profil & Password"}
            </Link>
            <Link
              href="/map"
              className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B]"
            >
              <MapIcon className="w-4 h-4" /> {t("aOpenLiveMap")}
            </Link>
          </div>
        </div>

        {showAuditLog && auditLogs.length > 0 && (
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase">
                Catatan Perubahan Sesi Ini
              </span>
              <button
                type="button"
                onClick={() => setShowAuditLog(false)}
                className="text-xs font-bold underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <ul className="space-y-1 text-xs text-[#17352B]/80 max-h-36 overflow-y-auto">
              {auditLogs.map((log) => (
                <li key={log.id} className="font-medium">
                  <span className="font-mono text-[#C7432B] mr-2">
                    [{log.time}]
                  </span>
                  {log.summary}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              {t("aTotalStands")}
            </span>
            <p className="text-2xl font-black mt-0.5">{data.stats.totalStands}</p>
            <span className="text-[11px] font-bold text-[#17624A]">
              {t("aOpenNow", { n: data.stats.openStands })} ·{" "}
              {data.stats.activeScheduledStands} jadwal aktif
            </span>
          </div>
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              {t("aTotalProducts")}
            </span>
            <p className="text-2xl font-black mt-0.5">{data.stats.totalProducts}</p>
            <span className="text-[11px] font-bold text-[#C7432B]">
              {t("aSoldOut", { n: data.stats.soldOutProducts })}
            </span>
          </div>
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              {t("aRegisteredMerchants")}
            </span>
            <p className="text-2xl font-black mt-0.5">{data.stats.totalMerchants}</p>
            <button
              type="button"
              onClick={() => {
                setTab("stands");
                setStandFilter("pending");
              }}
              className="text-[11px] font-bold text-[#C7432B] hover:underline cursor-pointer text-left"
            >
              {t("aNeedVerification", { n: data.stats.unverifiedStands })}
            </button>
          </div>
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              {t("aTotalVisits")}
            </span>
            <p className="text-2xl font-black text-[#C7432B] mt-0.5">
              {data.stats.totalVisits}
            </p>
            <span className="text-[11px] font-bold text-[#17352B]/70">
              {t("aThisWeek")}
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "stands", labelKey: "aTabStands" as DictKey, icon: Store, badge: pendingCount },
            { id: "users", labelKey: "aTabUsers" as DictKey, icon: Users, badge: 0 },
            { id: "categories", labelKey: "aTabCategories" as DictKey, icon: Tag, badge: 0 },
            { id: "map", labelKey: "aTabMap" as DictKey, icon: MapIcon, badge: 0 },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = tab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setTab(tabItem.id as AdminTab)}
                className={`inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#17352B] px-5 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                  active
                    ? "bg-[#C7432B] text-[#FFFDF7]"
                    : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t(tabItem.labelKey)}</span>
                {tabItem.badge > 0 && (
                  <span className="rounded-full bg-[#F2A81D] text-[#17352B] border border-[#17352B] px-1.5 py-0.5 text-[10px] font-black leading-none">
                    {tabItem.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STANDS & REVIEW QUEUE */}
        {tab === "stands" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "all" as StandQueueFilter, label: `Semua (${data.stands.length})` },
                    { id: "pending" as StandQueueFilter, label: `Menunggu Persetujuan (${pendingCount})` },
                    { id: "approved" as StandQueueFilter, label: `Disetujui (${approvedCount})` },
                    { id: "real" as StandQueueFilter, label: `Data Asli (${realCount})` },
                    { id: "sample" as StandQueueFilter, label: `Data Contoh (${sampleCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStandFilter(f.id)}
                      className={`rounded-full border-[1.5px] border-[#17352B] px-3 py-1 text-[11px] font-extrabold uppercase cursor-pointer transition-colors ${
                        standFilter === f.id
                          ? "bg-[#17352B] text-[#FBF3DF]"
                          : f.id === "pending" && pendingCount > 0
                          ? "bg-[#fff0c2] text-[#7a5600] hover:bg-[#F2A81D]"
                          : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="w-4 h-4 text-[#17352B]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={standSearch}
                    onChange={(e) => setStandSearch(e.target.value)}
                    placeholder="Cari kode, nama booth, pemilik..."
                    className="w-full h-10 pl-9 pr-3.5 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
                  />
                </div>
              </div>

              <p className="text-[11.5px] font-semibold text-[#17352B]/75">
                {lang === "en"
                  ? "Schedule rule: opening hours override manual 'Open' status — outside open hours, the public pill automatically shows Closed / Not Open Yet. Click Review to inspect photos, contact details, menu, and edit booth fields."
                  : "Aturan status: jadwal buka mengalahkan status manual 'Buka' — di luar jam operasional, pill publik otomatis tampil Tutup / Belum Buka. Klik Tinjau untuk melihat foto, kontak pemilik, menu, dan edit isi booth."}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[10px] font-black uppercase tracking-wider">
                    <th className="p-3">{t("aColCode")}</th>
                    <th className="p-3">{t("aColStandName")}</th>
                    <th className="p-3">{t("aColZone")}</th>
                    <th className="p-3">{t("aColStatus")}</th>
                    <th className="p-3">{t("aColFeatured")}</th>
                    <th className="p-3">{t("aColVerified")}</th>
                    <th className="p-3 text-right">{t("aColAction")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17352B]/15">
                  {filteredStands.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-xs font-bold text-[#17352B]/65">
                        Tidak ada booth yang cocok dengan filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredStands.map((stand) => (
                      <tr key={stand.id} className="hover:bg-[#FBF3DF]/50 [&>td]:align-middle">
                        <td className="p-3 font-black text-[#C7432B] whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openReviewDrawer(stand)}
                            className="hover:underline cursor-pointer"
                          >
                            {stand.code}
                          </button>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => openReviewDrawer(stand)}
                            className="text-left cursor-pointer group"
                          >
                            <p className="font-extrabold uppercase group-hover:text-[#C7432B]">
                              {stand.name}
                            </p>
                            <p className="text-[11px] text-[#17352B]/65">
                              {stand.ownerName} · {stand.location?.name ?? "Sunmor UGM"} ·{" "}
                              {categoryName(stand.category.slug, stand.category.name)}
                            </p>
                          </button>
                        </td>
                        <td className="p-3 font-bold whitespace-nowrap">{stand.zone.code}</td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <StandStatusBadge
                              status={stand.computedStatus.status}
                              compact
                            />
                            <select
                              value={stand.manualStatus}
                              onChange={(e) =>
                                toggleStandField(stand.code, {
                                  manualStatus: e.target.value,
                                })
                              }
                              aria-label={t("aManualStatus", { code: stand.code })}
                              className="h-7 rounded-lg border border-[#17352B] bg-[#FBF3DF] pl-2.5 pr-7 text-[10px] font-bold cursor-pointer"
                            >
                              <option value="OPEN">{t("aOptOpen")}</option>
                              <option value="CLOSED">{t("aOptClosed")}</option>
                              <option value="NOT_OPEN_YET">{t("aOptNotOpenYet")}</option>
                              <option value="TEMPORARILY_UNAVAILABLE">{t("aOptHoliday")}</option>
                              <option value="RELOCATED">{t("aOptRelocated")}</option>
                            </select>
                          </div>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              toggleStandField(stand.code, {
                                isFeatured: !stand.isFeatured,
                              })
                            }
                            className={`inline-flex items-center justify-center gap-1 min-w-[84px] h-6 rounded-full border border-[#17352B] px-2.5 text-[10px] font-bold uppercase leading-none whitespace-nowrap cursor-pointer ${
                              stand.isFeatured
                                ? "bg-[#F2A81D] text-[#17352B]"
                                : "bg-[#FBF3DF] text-[#17352B]/60"
                            }`}
                          >
                            <Star className="w-3 h-3 shrink-0" />
                            <span>{stand.isFeatured ? t("aFeatured") : t("aRegular")}</span>
                          </button>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (stand.isVerified) {
                                  requestRevokeApproval(stand);
                                } else {
                                  verifyStandDecision(stand.code, true);
                                }
                              }}
                              className={`inline-flex items-center justify-center gap-1 min-w-[96px] h-6 rounded-full border border-[#17352B] px-2.5 text-[10px] font-bold uppercase leading-none whitespace-nowrap cursor-pointer ${
                                stand.isVerified
                                  ? "bg-[#17624A] text-[#FFFDF7]"
                                  : "bg-[#C7432B] text-[#FFFDF7]"
                              }`}
                            >
                              <CheckCircle className="w-3 h-3 shrink-0" />
                              <span>{stand.isVerified ? t("aApproved") : t("aPending")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmReason("");
                                setConfirmDialog({
                                  title: `Ubah Label Data ${stand.code}?`,
                                  message: stand.isSample
                                    ? `Ubah label "${stand.name}" dari Data Contoh menjadi Data Asli?`
                                    : `Tandai "${stand.name}" sebagai Data Contoh?`,
                                  confirmLabel: "Ya, Ubah Label",
                                  onConfirm: () =>
                                    toggleStandField(stand.code, {
                                      isSample: !stand.isSample,
                                    }),
                                });
                              }}
                              className="inline-flex items-center justify-center min-w-[96px] h-6 rounded-full border border-[#17352B] bg-[#FBF3DF] hover:bg-[#F2A81D] px-2.5 text-[10px] font-bold uppercase leading-none whitespace-nowrap cursor-pointer transition-colors"
                            >
                              <span>{stand.isSample ? t("sampleBoothBadge") : t("aRealData")}</span>
                            </button>
                          </div>
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openReviewDrawer(stand)}
                              className="inline-flex items-center justify-center gap-1 h-7 rounded-full border border-[#17352B] bg-[#F2A81D] text-[#17352B] px-3 text-[10px] font-extrabold uppercase leading-none cursor-pointer hover:bg-[#17352B] hover:text-[#FBF3DF]"
                            >
                              <Eye className="w-3 h-3 shrink-0" />
                              <span>Tinjau</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteStand(stand.code, stand.name)}
                              aria-label={`Hapus booth ${stand.code}`}
                              title={`Hapus booth ${stand.code}`}
                              className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: USERS & VERIFICATION */}
        {tab === "users" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 text-xs font-semibold text-[#17352B]/80">
              <p>
                <strong>Verifikasi Akun vs Persetujuan Booth:</strong> Status di bawah menunjukkan verifikasi email akun pengguna. Persetujuan tampilnya booth ke katalog publik dikelola per pengajuan di tab <strong>Stand & Status</strong>. Akun demo juri (<code>merchant@titiklapak.com</code>) terhubung ke 1 booth utama (<code>SM-B012</code>), sedangkan booth contoh lainnya berasal dari katalog seed demo.
              </p>
            </div>
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[10px] font-black uppercase tracking-wider">
                    <th className="p-3">{t("aColName")}</th>
                    <th className="p-3">{t("aColEmail")}</th>
                    <th className="p-3">{t("aColRole")}</th>
                    <th className="p-3">{t("aColStand")}</th>
                    <th className="p-3">{t("aColMerchantVerification")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17352B]/15">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="p-3">
                        <p className="font-extrabold">{u.name}</p>
                        {u.email === "merchant@titiklapak.com" && (
                          <span className="inline-block mt-0.5 rounded-full bg-[#dff2e4] text-[#11603f] px-2 py-0.5 text-[10px] font-bold">
                            Akun Demo Pedagang · 1 Booth
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-medium text-[#17352B]/75">
                        {u.email}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <select
                          value={u.role}
                          onChange={(e) => {
                            const nextRole = e.target.value;
                            if (nextRole === u.role) return;
                            setConfirmDialog({
                              title: `Ubah Peran ${u.name}?`,
                              message: `Peran akun ${u.email} akan diubah dari ${u.role} menjadi ${nextRole}.`,
                              confirmLabel: "Ya, Ubah Peran",
                              danger: nextRole === "ADMIN",
                              onConfirm: () =>
                                updateUser(u.id, { role: nextRole }, u.name),
                            });
                          }}
                          aria-label={`${t("aColRole")} ${u.name}`}
                          className="rounded-lg border border-[#17352B] bg-[#FBF3DF] pl-2.5 pr-7 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          <option value="VISITOR">Pengunjung</option>
                          <option value="MERCHANT">Pedagang</option>
                          <option value="ADMIN">Admin</option>
                        </select>
                      </td>
                      <td className="p-3 font-bold">
                        {u._count.stands} {t("dStandWord")}
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDialog({
                              title: u.isVerified
                                ? `Batalkan Verifikasi Akun ${u.name}?`
                                : `Verifikasi Akun ${u.name}?`,
                              message: `Status verifikasi email akun ${u.email} akan diubah.`,
                              confirmLabel: "Ya, Simpan",
                              onConfirm: () =>
                                updateUser(
                                  u.id,
                                  { isVerified: !u.isVerified },
                                  u.name
                                ),
                            });
                          }}
                          className={`rounded-full border border-[#17352B] px-3 py-1 text-[10px] font-extrabold uppercase cursor-pointer ${
                            u.isVerified
                              ? "bg-[#17624A] text-[#FFFDF7]"
                              : "bg-[#F2A81D] text-[#17352B]"
                          }`}
                        >
                          {u.isVerified ? t("aVerified") : t("aVerifyNow")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CATEGORIES & PRODUCT STOCK */}
        {tab === "categories" && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black uppercase">
                  {t("aCategoryMgmt", { n: data.categories.length })}
                </h2>
                <span className="rounded-full border border-[#17352B]/30 bg-[#FBF3DF] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#17352B]">
                  {data.categories.filter((c) => c.isActive !== false).length} Aktif
                  {data.categories.some((c) => c.isActive === false) &&
                    ` · ${data.categories.filter((c) => c.isActive === false).length} Nonaktif`}
                </span>
              </div>
              <form
                onSubmit={createCategory}
                className="flex flex-wrap gap-2.5 items-center"
              >
                <input
                  type="text"
                  required
                  aria-label={t("aNewCategoryPlaceholder")}
                  placeholder={t("aNewCategoryPlaceholder")}
                  value={newCat.name}
                  onChange={(e) =>
                    setNewCat({ ...newCat, name: e.target.value })
                  }
                  className="h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-xs font-extrabold uppercase cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> {t("aAddCategory")}
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.categories.map((c) => {
                  const active = c.isActive !== false;
                  return (
                    <div
                      key={c.id}
                      className={`rounded-xl border-[1.5px] p-3.5 flex flex-col justify-between gap-2.5 ${
                        active
                          ? "bg-[#FBF3DF] border-[#17352B]"
                          : "bg-[#FBF3DF]/60 border-dashed border-[#17352B]/60 opacity-85"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-black uppercase truncate">
                            {categoryName(c.slug, c.name)}
                          </p>
                          <p className="text-[10.5px] font-semibold text-[#17352B]/65 mt-0.5">
                            {c._count.stands} {t("dStandWord")}
                          </p>
                        </div>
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

                      <div className="pt-2 border-t border-[#17352B]/15 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => requestToggleCategoryActive(c)}
                          className={`inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] px-3 text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                            active
                              ? "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                              : "bg-[#17624A] text-white hover:bg-[#0e4634]"
                          }`}
                        >
                          <Power className="w-3 h-3 shrink-0" />
                          <span>{active ? "Nonaktifkan" : "Aktifkan"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteCategory(c)}
                          aria-label={`Hapus kategori ${c.name}`}
                          title={`Hapus kategori ${c.name}`}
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

            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <h2 className="text-base font-black uppercase">
                  {t("aProductStockMonitoring", { n: filteredProducts.length })}
                </h2>
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "all" as StockFilter, label: "Semua" },
                      { id: "AVAILABLE" as StockFilter, label: "Tersedia" },
                      { id: "LIMITED_STOCK" as StockFilter, label: "Menipis" },
                      { id: "SOLD_OUT" as StockFilter, label: "Habis" },
                    ].map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        onClick={() => setStockFilter(sf.id)}
                        className={`rounded-full border border-[#17352B] px-3 py-1 text-[10.5px] font-extrabold uppercase cursor-pointer ${
                          stockFilter === sf.id
                            ? "bg-[#17352B] text-[#FBF3DF]"
                            : "bg-[#FBF3DF] text-[#17352B]"
                        }`}
                      >
                        {sf.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#17352B]/60 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Cari produk atau kode booth..."
                      className="h-9 pl-8 pr-3 rounded-full border border-[#17352B] bg-[#FBF3DF] text-xs font-medium w-full sm:w-56"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-black text-[#C7432B] truncate">
                          {p.stand.code} · {p.stand.name}
                        </p>
                        <p className="text-xs font-extrabold truncate">{p.name}</p>
                        <p className="text-[11px] font-bold">
                          {formatIDR(p.price)}
                        </p>
                      </div>
                      <StockStatusBadge status={p.stockStatus} qty={p.stockQty} />
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-[#17352B]/15">
                      <button
                        type="button"
                        onClick={() =>
                          adjustProductStockAdmin(p.id, {
                            stockQty: Math.max(0, p.stockQty - 1),
                          })
                        }
                        className="px-2.5 py-1 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[10px] font-black cursor-pointer"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adjustProductStockAdmin(p.id, {
                            stockQty: p.stockQty + 5,
                          })
                        }
                        className="px-2.5 py-1 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[10px] font-black cursor-pointer"
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adjustProductStockAdmin(p.id, {
                            stockQty: 0,
                            stockStatus: "SOLD_OUT",
                          })
                        }
                        className="px-2.5 py-1 rounded-full border border-[#17352B] bg-[#C7432B] text-white text-[10px] font-extrabold uppercase cursor-pointer ml-auto"
                      >
                        Habis
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ZONES & MAP BOUNDARY WITH LIVE PREVIEW */}
        {tab === "map" && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black uppercase">
                    {t("aAreas", { n: data.locations?.length ?? 0 })}
                  </h2>
                  <span className="rounded-full border border-[#17352B]/30 bg-[#FBF3DF] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#17352B]">
                    {(data.locations ?? []).filter((l) => l.isActive !== false).length}{" "}
                    Aktif
                    {(data.locations ?? []).some((l) => l.isActive === false) &&
                      ` · ${(data.locations ?? []).filter((l) => l.isActive === false).length} Nonaktif`}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-[#17352B]/70">
                  Geser/zoom peta pratinjau ke daerah mana pun lalu klik untuk mengisi koordinat kawasan atau zona baru otomatis.
                </span>
              </div>

              <form
                onSubmit={createLocation}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center"
              >
                <input
                  type="text"
                  required
                  aria-label={t("aAreaNamePlaceholder")}
                  placeholder={t("aAreaNamePlaceholder")}
                  value={newLoc.name}
                  onChange={(e) =>
                    setNewLoc({ ...newLoc, name: e.target.value })
                  }
                  className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                />
                <input
                  type="text"
                  required
                  aria-label={t("aCity")}
                  placeholder={t("aCity")}
                  value={newLoc.city}
                  onChange={(e) =>
                    setNewLoc({ ...newLoc, city: e.target.value })
                  }
                  className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                />
                <input
                  type="number"
                  step="any"
                  required
                  aria-label={t("aCenterLat")}
                  placeholder="Lat (mis. -7.7703)"
                  value={newLoc.centerLat}
                  onFocus={() => setMapPickTarget("location")}
                  onChange={(e) =>
                    setNewLoc({ ...newLoc, centerLat: e.target.value })
                  }
                  className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-mono"
                />
                <input
                  type="number"
                  step="any"
                  required
                  aria-label={t("aCenterLng")}
                  placeholder="Lng (mis. 110.3846)"
                  value={newLoc.centerLng}
                  onFocus={() => setMapPickTarget("location")}
                  onChange={(e) =>
                    setNewLoc({ ...newLoc, centerLng: e.target.value })
                  }
                  className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-mono"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-xs font-extrabold uppercase cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> {t("aAddLocation")}
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(data.locations ?? []).map((loc) => {
                  const selected = previewLocSlug === loc.slug;
                  const active = loc.isActive !== false;
                  return (
                    <div
                      key={loc.id}
                      className={`rounded-xl border-[1.5px] p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                        selected
                          ? "bg-[#17352B] text-[#FBF3DF] border-[#17352B]"
                          : active
                          ? "bg-[#FBF3DF] text-[#17352B] border-[#17352B]"
                          : "bg-[#FBF3DF]/60 text-[#17352B]/80 border-dashed border-[#17352B]/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewLocSlug(loc.slug)}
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
                        <p className="text-xs font-black uppercase mt-1">
                          {loc.name}
                        </p>
                        <p
                          className={`text-[11px] font-semibold mt-1 ${
                            selected ? "text-[#FBF3DF]/75" : "text-[#17352B]/70"
                          }`}
                        >
                          {t("aZoneStandCount", {
                            zones: loc._count.zones,
                            stands: loc._count.stands,
                          })}
                        </p>
                      </button>

                      <div
                        className={`pt-2.5 border-t flex items-center justify-between gap-2 ${
                          selected ? "border-[#FBF3DF]/20" : "border-[#17352B]/15"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => requestToggleLocationActive(loc)}
                          className={`inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] px-3 text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                            active
                              ? "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                              : "bg-[#17624A] text-white hover:bg-[#0e4634]"
                          }`}
                        >
                          <Power className="w-3 h-3 shrink-0" />
                          <span>{active ? "Nonaktifkan" : "Aktifkan"}</span>
                        </button>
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-black uppercase">
                      {t("aZoneMgmt", { n: data.zones.length })}
                    </h2>
                    <span className="rounded-full border border-[#17352B]/30 bg-[#FBF3DF] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#17352B]">
                      {data.zones.filter((z) => z.isActive !== false).length} Aktif
                      {data.zones.some((z) => z.isActive === false) &&
                        ` · ${data.zones.filter((z) => z.isActive === false).length} Nonaktif`}
                    </span>
                  </div>
                  <select
                    aria-label="Filter daftar zona per kawasan"
                    value={zoneFilterLocId}
                    onChange={(e) => setZoneFilterLocId(e.target.value)}
                    className="h-8 pl-2.5 pr-7 rounded-full border border-[#17352B] bg-[#FBF3DF] text-[10.5px] font-bold cursor-pointer"
                  >
                    <option value="ALL">Semua Kawasan ({data.zones.length})</option>
                    {(data.locations ?? []).map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <form
                  onSubmit={createZone}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-[#17352B]/30 bg-[#FBF3DF] p-3"
                >
                  <input
                    type="text"
                    required
                    maxLength={16}
                    placeholder="Kode zona (mis. KRG-A)"
                    value={newZone.code}
                    onChange={(e) =>
                      setNewZone((prev) => ({ ...prev, code: e.target.value }))
                    }
                    className="h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold uppercase"
                  />
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="Nama zona (mis. Zona A Kuliner)"
                    value={newZone.name}
                    onChange={(e) =>
                      setNewZone((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                  />
                  <select
                    aria-label="Pilih kawasan untuk zona baru"
                    value={newZone.locationId || previewLocationObj?.id || ""}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setNewZone((prev) => ({ ...prev, locationId: nextId }));
                      const matched = (data.locations ?? []).find(
                        (l) => l.id === nextId
                      );
                      if (matched) setPreviewLocSlug(matched.slug);
                    }}
                    className="h-9 px-2.5 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold sm:col-span-2"
                  >
                    {(data.locations ?? []).map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} ({loc.city})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="any"
                    aria-label="Latitude pusat zona baru"
                    placeholder="Lat zona (opsional / klik peta)"
                    value={newZone.centerLat}
                    onFocus={() => setMapPickTarget("zone")}
                    onChange={(e) =>
                      setNewZone((prev) => ({ ...prev, centerLat: e.target.value }))
                    }
                    className="h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-mono"
                  />
                  <input
                    type="number"
                    step="any"
                    aria-label="Longitude pusat zona baru"
                    placeholder="Lng zona (opsional / klik peta)"
                    value={newZone.centerLng}
                    onFocus={() => setMapPickTarget("zone")}
                    onChange={(e) =>
                      setNewZone((prev) => ({ ...prev, centerLng: e.target.value }))
                    }
                    className="h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-mono"
                  />
                  <input
                    type="text"
                    maxLength={400}
                    placeholder="Keterangan singkat koridor zona (opsional)"
                    value={newZone.description}
                    onChange={(e) =>
                      setNewZone((prev) => ({ ...prev, description: e.target.value }))
                    }
                    className="h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs sm:col-span-2"
                  />
                  <div className="flex items-center gap-2 sm:col-span-2">
                    <input
                      type="color"
                      aria-label="Warna zona baru"
                      value={newZone.color}
                      onChange={(e) =>
                        setNewZone((prev) => ({ ...prev, color: e.target.value }))
                      }
                      className="h-9 w-11 rounded-lg border border-[#17352B] bg-[#FFFDF7] p-1 cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => setMapPickTarget("zone")}
                      className={`h-9 px-3 rounded-full border border-[#17352B] text-[10.5px] font-bold uppercase cursor-pointer transition-colors ${
                        mapPickTarget === "zone"
                          ? "bg-[#17624A] text-white"
                          : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                      }`}
                    >
                      Pilih Titik di Peta
                    </button>
                    <button
                      type="submit"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full border border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-[11px] font-extrabold uppercase cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Zona
                    </button>
                  </div>
                </form>

                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {data.zones
                    .filter(
                      (z) =>
                        zoneFilterLocId === "ALL" ||
                        z.locationId === zoneFilterLocId
                    )
                    .map((z) => (
                      <ZoneEditorRow
                        key={z.id}
                        zone={z}
                        onSave={saveZone}
                        onToggleActive={() => requestToggleZoneActive(z)}
                        onDelete={() => requestDeleteZone(z)}
                      />
                    ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black uppercase">
                      Pratinjau Peta Kawasan:{" "}
                      {previewLocationObj?.name ?? "Sunmor UGM"}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FBF3DF] p-0.5 text-[10px] font-extrabold">
                        <button
                          type="button"
                          onClick={() => setMapPickTarget("location")}
                          className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                            mapPickTarget === "location"
                              ? "bg-[#17352B] text-[#FBF3DF]"
                              : "text-[#17352B]"
                          }`}
                        >
                          Isi Kawasan Baru
                        </button>
                        <button
                          type="button"
                          onClick={() => setMapPickTarget("zone")}
                          className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                            mapPickTarget === "zone"
                              ? "bg-[#17624A] text-white"
                              : "text-[#17352B]"
                          }`}
                        >
                          Isi Zona Baru
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMapCenterNonce((n) => n + 1)}
                        title="Pusatkan ulang peta ke kawasan terpilih"
                        className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] px-2.5 py-1 text-[10px] font-extrabold uppercase cursor-pointer"
                      >
                        <LocateFixed className="w-3 h-3" /> Pusatkan
                      </button>
                    </div>
                  </div>
                  <div className="h-[280px] rounded-2xl border-[1.5px] border-[#17352B] overflow-hidden">
                    <SunmorMap
                      boundaryPolygon={previewBoundary}
                      zones={previewZones}
                      stands={EMPTY_PREVIEW_STANDS}
                      userPosition={draftPickedPoint}
                      youAreHereLabel={
                        mapPickTarget === "zone"
                          ? "Titik Zona Baru"
                          : "Titik Kawasan Baru"
                      }
                      pickLocationMode={true}
                      onMapClick={handlePreviewMapClick}
                      centerOverride={previewCenter}
                      zoomOverride={previewLocationObj?.defaultZoom ?? 16}
                      fitBoundsTrigger={
                        previewLocationObj
                          ? `${previewLocationObj.slug}:${mapCenterNonce}`
                          : `init:${mapCenterNonce}`
                      }
                      zoom={previewLocationObj?.defaultZoom ?? 16}
                    />
                  </div>
                </div>

                <form
                  onSubmit={requestSaveBoundary}
                  className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-black uppercase">
                      {t("aBoundaryTitle")}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                        boundaryValidation.valid
                          ? "bg-[#dff2e4] text-[#11603f]"
                          : "bg-[#f8e2dc] text-[#8d2c19]"
                      }`}
                    >
                      {boundaryValidation.message}
                    </span>
                  </div>
                  <div>
                    <label
                      htmlFor="admin-boundary-name"
                      className="block text-[11px] font-bold uppercase mb-1"
                    >
                      {t("aAreaName")}
                    </label>
                    <input
                      id="admin-boundary-name"
                      type="text"
                      value={boundaryName}
                      onChange={(e) => setBoundaryName(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-boundary-poly"
                      className="block text-[11px] font-bold uppercase mb-1"
                    >
                      {t("aPolygonCoords")}
                    </label>
                    <textarea
                      id="admin-boundary-poly"
                      rows={5}
                      value={boundaryPoly}
                      onChange={(e) => setBoundaryPoly(e.target.value)}
                      className="w-full p-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[11px] font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!boundaryValidation.valid}
                    className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] px-5 py-2.5 text-xs font-extrabold uppercase cursor-pointer hover:bg-[#C7432B] disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" /> {t("aSaveBoundary")}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </section>
    </Shell>
  );
}

function ZoneEditorRow({
  zone,
  onSave,
  onToggleActive,
  onDelete,
}: {
  zone: AdminOverview["zones"][number];
  onSave: (id: string, name: string, color: string) => void;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(zone.name);
  const [color, setColor] = useState(zone.color);
  const active = zone.isActive !== false;

  return (
    <div
      className={`rounded-xl border-[1.5px] p-3.5 space-y-2.5 ${
        active
          ? "bg-[#FBF3DF] border-[#17352B]"
          : "bg-[#FBF3DF]/60 border-dashed border-[#17352B]/60 opacity-85"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span>{zone.code}</span>
          {zone.location?.name && (
            <span className="text-[10px] font-bold text-[#17352B]/65 truncate">
              · {zone.location.name}
            </span>
          )}
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase ${
              active
                ? "bg-[#dff2e4] text-[#11603f] border-[#17624A]"
                : "bg-[#f8e2dc] text-[#8d2c19] border-[#C7432B]"
            }`}
          >
            {active ? "Aktif" : "Nonaktif"}
          </span>
        </div>
        <span className="text-[11px] font-extrabold shrink-0">
          {zone._count.stands} {t("dStandWord")}
        </span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          aria-label={`${zone.code} name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
        />
        <input
          type="color"
          aria-label={`${zone.code} color`}
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-9 w-12 rounded-lg border border-[#17352B] bg-[#FFFDF7] p-1 cursor-pointer"
        />
        <button
          type="button"
          onClick={() => onSave(zone.id, name, color)}
          className="h-9 px-4 rounded-full border border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-[11px] font-extrabold uppercase cursor-pointer hover:bg-[#17624A]"
        >
          {t("dSave")}
        </button>
      </div>
      <div className="pt-2 border-t border-[#17352B]/15 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleActive}
          className={`inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] px-3 text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
            active
              ? "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
              : "bg-[#17624A] text-white hover:bg-[#0e4634]"
          }`}
        >
          <Power className="w-3 h-3 shrink-0" />
          <span>{active ? "Nonaktifkan" : "Aktifkan"}</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Hapus zona ${zone.code}`}
          title={`Hapus zona ${zone.code}`}
          className="inline-flex items-center gap-1 h-7 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[#17352B] hover:bg-[#C7432B] hover:text-[#FFFDF7] px-2.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors"
        >
          <Trash2 className="w-3 h-3 shrink-0" />
          <span>Hapus</span>
        </button>
      </div>
    </div>
  );
}

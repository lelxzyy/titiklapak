"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import { formatIDR, WEEKDAY_OPTIONS, parseOpenDays, formatOpenDaysSelection } from "@/lib/stand-status";
import { isDataImageUrl, safeImageSrc } from "@/lib/validators";
import { AdminMapZoneManager } from "@/components/AdminMapZoneManager";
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
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { localizeSchedule, useLanguage, type DictKey } from "@/lib/i18n";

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
    description?: string;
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

export default function AdminDashboardPage() {
  const { t, lang, categoryName } = useLanguage();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);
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

  // Tab 2 User search
  const [userSearch, setUserSearch] = useState("");

  // Tab 3 Product search & filter
  const [productSearch, setProductSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");

  // New Category form
  const [newCat, setNewCat] = useState({
    name: "",
    image: "/images/bakso-bakar.jpg",
    accentColor: "#F2A81D",
  });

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
      setCurrentAdminId(me.user.id);

      const res = await fetch("/api/admin/overview");
      if (!res.ok) {
        router.push("/login");
        return;
      }
      const json: AdminOverview = await res.json();
      setData(json);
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

      const logParts: string[] = [];
      if (payload.isFeatured !== undefined) {
        logParts.push(payload.isFeatured ? "ditandai Unggulan" : "diubah ke Reguler");
      }
      if (payload.isVerified !== undefined) {
        logParts.push(payload.isVerified ? "disetujui" : "dikembalikan ke Menunggu");
      }
      if (payload.isSample !== undefined) {
        logParts.push(payload.isSample ? "dilabeli Data Contoh" : "dilabeli Data Asli");
      }
      if (payload.manualStatus !== undefined) {
        const statusMap: Record<string, string> = {
          OPEN: "Buka",
          CLOSED: "Tutup",
          NOT_OPEN_YET: "Belum Buka",
          TEMPORARILY_UNAVAILABLE: "Libur",
          RELOCATED: "Pindah",
        };
        logParts.push(
          `status manual → ${statusMap[payload.manualStatus] ?? payload.manualStatus}`
        );
      }
      recordLog(`${code}: ${logParts.join(", ") || "data diperbarui"}`);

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
      // Jangan kirim statusNote di form profil ini agar catatan penolakan/catatan pedagang tidak tertimpa tidak sengaja
      const { statusNote: _ignoredStatusNote, ...profilePayload } = editStandForm;
      void _ignoredStatusNote;
      const res = await fetch(`/api/stands/${reviewStand.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profilePayload),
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
        const roleLabels: Record<string, string> = {
          VISITOR: "Pengunjung",
          MERCHANT: "Pedagang",
          ADMIN: "Admin",
        };
        recordLog(
          `Akun ${userName}: ${
            payload.role
              ? `peran diubah ke ${roleLabels[payload.role] ?? payload.role}`
              : payload.isVerified
              ? "email diverifikasi"
              : "verifikasi email dibatalkan"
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
    productName: string,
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
      recordLog(
        payload.stockStatus === "SOLD_OUT"
          ? `Produk "${productName}" ditandai Habis`
          : `Stok "${productName}" diubah menjadi ${payload.stockQty}`
      );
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

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter((u) => {
      const hay = `${u.name} ${u.email} ${u.role} ${u.phone ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data, userSearch]);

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
  const liveOpenStands = data.stands.filter((s) => s.computedStatus.isOpenNow).length;
  const liveActiveScheduledStands = data.stands.filter(
    (s) =>
      s.isVerified &&
      s.manualStatus !== "CLOSED" &&
      s.manualStatus !== "TEMPORARILY_UNAVAILABLE"
  ).length;
  const liveSoldOutProducts = data.products.filter(
    (p) => p.stockStatus === "SOLD_OUT"
  ).length;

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
                <label
                  htmlFor="admin-confirm-reason"
                  className="block text-[11px] font-bold text-[#17352B]"
                >
                  {confirmDialog.reasonInput.label}
                </label>
                <input
                  id="admin-confirm-reason"
                  name="adminConfirmReason"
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
                    {localizeSchedule(reviewStand.computedStatus.scheduleSummary, lang)}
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
                    <label
                      htmlFor="admin-edit-stand-name"
                      className="block text-[10px] font-bold uppercase mb-1"
                    >
                      Nama Stand
                    </label>
                    <input
                      id="admin-edit-stand-name"
                      name="adminEditStandName"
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
                    <label
                      htmlFor="admin-edit-stand-owner"
                      className="block text-[10px] font-bold uppercase mb-1"
                    >
                      Nama Pemilik
                    </label>
                    <input
                      id="admin-edit-stand-owner"
                      name="adminEditStandOwner"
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
                  <label
                    htmlFor="admin-edit-stand-desc"
                    className="block text-[10px] font-bold uppercase mb-1"
                  >
                    Deskripsi
                  </label>
                  <textarea
                    id="admin-edit-stand-desc"
                    name="adminEditStandDesc"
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
                    <label
                      htmlFor="admin-edit-stand-cat"
                      className="block text-[10px] font-bold uppercase mb-1"
                    >
                      Kategori
                    </label>
                    <select
                      id="admin-edit-stand-cat"
                      name="adminEditStandCategory"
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
                          {c.isActive === false ? " (Nonaktif)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="admin-edit-stand-zone"
                      className="block text-[10px] font-bold uppercase mb-1"
                    >
                      Zona
                    </label>
                    <select
                      id="admin-edit-stand-zone"
                      name="adminEditStandZone"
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
                            {z.isActive === false ? " (Nonaktif)" : ""}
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
                    <label
                      htmlFor="admin-edit-stand-open"
                      className="block text-[10px] font-bold uppercase mb-1"
                    >
                      Jam Buka (WIB)
                    </label>
                    <input
                      id="admin-edit-stand-open"
                      name="adminEditStandOpenTime"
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
                    <label
                      htmlFor="admin-edit-stand-close"
                      className="block text-[10px] font-bold uppercase mb-1"
                    >
                      Jam Tutup (WIB)
                    </label>
                    <input
                      id="admin-edit-stand-close"
                      name="adminEditStandCloseTime"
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
            <p className="text-2xl font-black mt-0.5">{data.stands.length}</p>
            <span className="text-[11px] font-bold text-[#17624A]">
              {t("aOpenNow", { n: liveOpenStands })} ·{" "}
              {liveActiveScheduledStands} jadwal aktif
            </span>
          </div>
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              {t("aTotalProducts")}
            </span>
            <p className="text-2xl font-black mt-0.5">{data.products.length}</p>
            <span className="text-[11px] font-bold text-[#C7432B]">
              {t("aSoldOut", { n: liveSoldOutProducts })}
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
              {t("aNeedVerification", { n: pendingCount })}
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
                    id="admin-stand-search"
                    name="adminStandSearch"
                    aria-label="Cari kode, nama booth, atau pemilik"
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

            {/* Tampilan Kartu Responsif Khusus HP (<768px) agar tidak terpotong horizontal */}
            <div className="md:hidden space-y-3">
              {filteredStands.length === 0 ? (
                <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-8 text-center text-xs font-bold text-[#17352B]/65">
                  Tidak ada booth yang cocok dengan filter ini.
                </div>
              ) : (
                filteredStands.map((stand) => (
                  <div
                    key={stand.id}
                    className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openReviewDrawer(stand)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-black text-[#C7432B]">
                            {stand.code}
                          </span>
                          <span className="rounded-full bg-[#FBF3DF] border border-[#17352B]/30 px-2 py-0.5 text-[10px] font-extrabold text-[#17352B]">
                            {stand.zone.code}
                          </span>
                        </div>
                        <p className="text-sm font-black uppercase text-[#17352B] mt-1 leading-snug">
                          {stand.name}
                        </p>
                        <p className="text-[11px] font-medium text-[#17352B]/70 mt-0.5">
                          {stand.ownerName} · {stand.location?.name ?? "Sunmor UGM"} ·{" "}
                          {categoryName(stand.category.slug, stand.category.name)}
                        </p>
                      </button>
                      <StandStatusBadge status={stand.computedStatus.status} compact />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        id={`mobile-stand-status-${stand.code}`}
                        name={`mobileStandStatus-${stand.code}`}
                        value={stand.manualStatus}
                        onChange={(e) =>
                          toggleStandField(stand.code, {
                            manualStatus: e.target.value,
                          })
                        }
                        aria-label={t("aManualStatus", { code: stand.code })}
                        className="h-8 rounded-full border border-[#17352B] bg-[#FBF3DF] pl-3 pr-7 text-[10.5px] font-bold cursor-pointer"
                      >
                        <option value="OPEN">{t("aOptOpen")}</option>
                        <option value="CLOSED">{t("aOptClosed")}</option>
                        <option value="NOT_OPEN_YET">{t("aOptNotOpenYet")}</option>
                        <option value="TEMPORARILY_UNAVAILABLE">{t("aOptHoliday")}</option>
                        <option value="RELOCATED">{t("aOptRelocated")}</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          toggleStandField(stand.code, {
                            isFeatured: !stand.isFeatured,
                          })
                        }
                        className={`inline-flex items-center gap-1 h-8 rounded-full border border-[#17352B] px-2.5 text-[10px] font-bold uppercase cursor-pointer ${
                          stand.isFeatured
                            ? "bg-[#F2A81D] text-[#17352B]"
                            : "bg-[#FBF3DF] text-[#17352B]/70"
                        }`}
                      >
                        <Star className="w-3 h-3 shrink-0" />
                        <span>{stand.isFeatured ? t("aFeatured") : t("aRegular")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (stand.isVerified) {
                            requestRevokeApproval(stand);
                          } else {
                            verifyStandDecision(stand.code, true);
                          }
                        }}
                        className={`inline-flex items-center gap-1 h-8 rounded-full border border-[#17352B] px-2.5 text-[10px] font-bold uppercase cursor-pointer ${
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
                        className="inline-flex items-center h-8 rounded-full border border-[#17352B] bg-[#FBF3DF] hover:bg-[#F2A81D] px-2.5 text-[10px] font-bold uppercase cursor-pointer"
                      >
                        {stand.isSample ? t("sampleBoothBadge") : t("aRealData")}
                      </button>
                    </div>

                    <div className="pt-2.5 border-t border-[#17352B]/15 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openReviewDrawer(stand)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-full border border-[#17352B] bg-[#F2A81D] text-[#17352B] px-3 text-[11px] font-extrabold uppercase cursor-pointer hover:bg-[#17352B] hover:text-[#FBF3DF]"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Tinjau & Edit Booth</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteStand(stand.code, stand.name)}
                        aria-label={`Hapus booth ${stand.code}`}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] overflow-x-auto">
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
                              id={`stand-status-${stand.code}`}
                              name={`standStatus-${stand.code}`}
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
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs font-semibold text-[#17352B]/80">
              <p className="flex-1">
                <strong>Verifikasi Akun vs Persetujuan Booth:</strong> Status di bawah menunjukkan verifikasi email akun pengguna. Persetujuan tayangnya booth ke katalog dan peta publik dikelola per pengajuan di tab <strong>Stand & Status</strong>.
              </p>
              <div className="relative w-full lg:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-[#17352B]/60 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-user-search"
                  name="adminUserSearch"
                  aria-label="Cari nama atau email pengguna"
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama, email, peran..."
                  className="w-full h-9 pl-8 pr-3 rounded-full border border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
                />
              </div>
            </div>

            {/* Kartu Responsif Khusus HP (<768px) agar peran & verifikasi tidak terpotong */}
            <div className="md:hidden space-y-3">
              {filteredUsers.length === 0 ? (
                <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-8 text-center text-xs font-bold text-[#17352B]/65">
                  Tidak ada pengguna yang cocok dengan pencarian.
                </div>
              ) : (
                filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-black text-[#17352B] leading-snug">
                            {u.name}
                          </p>
                          {u.id === currentAdminId && (
                            <span className="rounded-full bg-[#17352B] text-[#FBF3DF] px-2 py-0.5 text-[9.5px] font-extrabold uppercase">
                              Akun Anda
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-[#17352B]/75 break-all mt-0.5">
                          {u.email}
                        </p>
                        {(u.email === "merchant@titiklapak.com" ||
                          u.email === "merchant@smartsunmor.id") && (
                          <span className="inline-block mt-1 rounded-full bg-[#dff2e4] text-[#11603f] px-2 py-0.5 text-[10px] font-bold">
                            Akun Demo Pedagang
                          </span>
                        )}
                      </div>
                      <span className="rounded-full bg-[#FBF3DF] border border-[#17352B]/30 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#17352B] shrink-0">
                        {u._count.stands} {t("dStandWord")}
                      </span>
                    </div>

                    <div className="pt-2.5 border-t border-[#17352B]/15 flex flex-wrap items-center justify-between gap-2">
                      <select
                        id={`mobile-user-role-${u.id}`}
                        name={`mobileUserRole-${u.id}`}
                        disabled={u.id === currentAdminId}
                        title={
                          u.id === currentAdminId
                            ? "Admin tidak dapat mengubah perannya sendiri"
                            : undefined
                        }
                        value={u.role}
                        onChange={(e) => {
                          const nextRole = e.target.value;
                          if (nextRole === u.role) return;
                          setConfirmReason("");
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
                        className="h-9 rounded-full border border-[#17352B] bg-[#FBF3DF] pl-3 pr-7 text-[11px] font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="VISITOR">Pengunjung</option>
                        <option value="MERCHANT">Pedagang</option>
                        <option value="ADMIN">Admin</option>
                      </select>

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
                        className={`h-9 rounded-full border border-[#17352B] px-3.5 text-[10.5px] font-extrabold uppercase cursor-pointer ${
                          u.isVerified
                            ? "bg-[#17624A] text-[#FFFDF7]"
                            : "bg-[#F2A81D] text-[#17352B]"
                        }`}
                      >
                        {u.isVerified ? t("aVerified") : t("aVerifyNow")}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] overflow-x-auto">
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
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-extrabold">{u.name}</p>
                          {u.id === currentAdminId && (
                            <span className="rounded-full bg-[#17352B] text-[#FBF3DF] px-2 py-0.5 text-[9.5px] font-extrabold uppercase">
                              Akun Anda
                            </span>
                          )}
                        </div>
                        {(u.email === "merchant@titiklapak.com" ||
                          u.email === "merchant@smartsunmor.id") && (
                          <span className="inline-block mt-0.5 rounded-full bg-[#dff2e4] text-[#11603f] px-2 py-0.5 text-[10px] font-bold">
                            Akun Demo Pedagang
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-medium text-[#17352B]/75">
                        {u.email}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <select
                          id={`user-role-${u.id}`}
                          name={`userRole-${u.id}`}
                          disabled={u.id === currentAdminId}
                          title={
                            u.id === currentAdminId
                              ? "Admin tidak dapat mengubah perannya sendiri"
                              : undefined
                          }
                          value={u.role}
                          onChange={(e) => {
                            const nextRole = e.target.value;
                            if (nextRole === u.role) return;
                            setConfirmReason("");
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
                          className="rounded-lg border border-[#17352B] bg-[#FBF3DF] pl-2.5 pr-7 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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
                className="flex flex-col sm:flex-row gap-2.5 sm:items-center"
              >
                <input
                  id="admin-new-cat-name"
                  name="adminNewCatName"
                  type="text"
                  required
                  aria-label={t("aNewCategoryPlaceholder")}
                  placeholder={t("aNewCategoryPlaceholder")}
                  value={newCat.name}
                  onChange={(e) =>
                    setNewCat({ ...newCat, name: e.target.value })
                  }
                  className="w-full sm:w-64 h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-xs font-extrabold uppercase cursor-pointer"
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
                      id="admin-product-search"
                      name="adminProductSearch"
                      aria-label="Cari produk atau kode booth"
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Cari produk / kode..."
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
                        disabled={p.stockQty <= 0}
                        onClick={() =>
                          adjustProductStockAdmin(p.id, p.name, {
                            stockQty: Math.max(0, p.stockQty - 1),
                          })
                        }
                        className="px-2.5 py-1 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[10px] font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adjustProductStockAdmin(p.id, p.name, {
                            stockQty: p.stockQty + 5,
                          })
                        }
                        className="px-2.5 py-1 rounded-full border border-[#17352B] bg-[#FFFDF7] text-[10px] font-black cursor-pointer"
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        disabled={p.stockStatus === "SOLD_OUT"}
                        onClick={() =>
                          adjustProductStockAdmin(p.id, p.name, {
                            stockQty: 0,
                            stockStatus: "SOLD_OUT",
                          })
                        }
                        className="px-2.5 py-1 rounded-full border border-[#17352B] bg-[#C7432B] text-white text-[10px] font-extrabold uppercase cursor-pointer ml-auto disabled:opacity-45 disabled:cursor-not-allowed"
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

        {/* TAB 4: ZONES & MAP BOUNDARY VISUAL STUDIO */}
        {tab === "map" && (
          <AdminMapZoneManager
            locations={data.locations ?? []}
            zones={data.zones}
            stands={data.stands}
            fallbackBoundary={data.boundary}
            onReload={loadOverview}
            notify={notify}
            recordLog={recordLog}
            onOpenConfirm={(dialog) => {
              setConfirmReason("");
              setConfirmDialog(dialog);
            }}
          />
        )}
      </section>
    </Shell>
  );
}

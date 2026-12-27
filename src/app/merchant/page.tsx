"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import {
  computeStandStatus,
  formatIDR,
  formatRelativeTime,
} from "@/lib/stand-status";
import type { MapLocation, MapStand, MapZone } from "@/components/SunmorMap";
import type { LatLng } from "@/lib/sunmor-graph";
import { getLocationMeta } from "@/lib/locations-meta";
import {
  Store,
  Plus,
  Trash2,
  MapPin,
  Save,
  Eye,
  Package,
  ExternalLink,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";

const SunmorMap = dynamic(() => import("@/components/SunmorMap"), {
  ssr: false,
});

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

interface DashboardStand extends MapStand {
  visitCount: number;
  isVerified: boolean;
  categoryId: string;
  zoneId: string;
  statusUpdatedAt: string;
  products: Array<{
    id: string;
    name: string;
    price: number;
    description: string;
    image: string;
    stockQty: number;
    stockStatus: string;
    stockUpdatedAt: string;
  }>;
}

const STATUS_OPTIONS = [
  { value: "OPEN", label: "Buka Sekarang (OPEN)", dotColor: "#17624A", pillClass: "bg-[#dff2e4] text-[#11603f] border-[#17624A]" },
  { value: "CLOSED", label: "Tutup (CLOSED)", dotColor: "#c7432b", pillClass: "bg-[#f6ddd6] text-[#93331f] border-[#c7432b]" },
  { value: "NOT_OPEN_YET", label: "Belum Buka (NOT OPEN YET)", dotColor: "#d97c06", pillClass: "bg-[#fff0c2] text-[#7a5600] border-[#d97c06]" },
  {
    value: "TEMPORARILY_UNAVAILABLE",
    label: "Sedang Libur (TEMP. UNAVAILABLE)",
    dotColor: "#c7432b",
    pillClass: "bg-[#f6ddd6] text-[#93331f] border-[#c7432b]",
  },
  { value: "RELOCATED", label: "Pindah Lokasi (RELOCATED)", dotColor: "#7a4fa3", pillClass: "bg-[#eadff5] text-[#5b3482] border-[#7a4fa3]" },
];

export default function MerchantDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{
    id: string;
    name: string;
    role: string;
  } | null>(null);
  const [stands, setStands] = useState<DashboardStand[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [locations, setLocations] = useState<MapLocation[]>([]);
  const [zones, setZones] = useState<MapZone[]>([]);
  const [boundaryPoly, setBoundaryPoly] = useState<LatLng[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const selectedCodeRef = useRef<string>("");

  useEffect(() => {
    selectedCodeRef.current = selectedCode;
  }, [selectedCode]);

  // Editable stand profile fields
  const [profileForm, setProfileForm] = useState({
    name: "",
    ownerName: "",
    description: "",
    image: "/images/es-teh-jumbo.jpg",
    openDays: "Sunday",
    openTime: "06:00",
    closeTime: "11:30",
    statusNote: "",
    lat: -7.7705,
    lng: 110.3837,
    zoneId: "",
    categoryId: "",
  });

  // New Product form
  const [showNewProduct, setShowNewProduct] = useState(false);
  const [newProd, setNewProd] = useState({
    name: "",
    price: 10000,
    description: "",
    image: "/images/es-teh-jumbo.jpg",
    stockQty: 25,
  });

  // New Stand modal form
  const [showNewStand, setShowNewStand] = useState(false);
  const [newStand, setNewStand] = useState({
    code: "",
    name: "",
    description: "",
    categoryId: "",
    zoneId: "",
  });

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const syncProfileForm = useCallback((stand: DashboardStand) => {
    setProfileForm({
      name: stand.name,
      ownerName: stand.ownerName,
      description: stand.description,
      image: stand.image,
      openDays: stand.openDays,
      openTime: stand.openTime,
      closeTime: stand.closeTime,
      statusNote: stand.statusNote ?? "",
      lat: stand.lat,
      lng: stand.lng,
      zoneId: stand.zoneId,
      categoryId: stand.categoryId,
    });
  }, []);

  const loadData = useCallback(async () => {
    try {
      const meRes = await fetch("/api/auth/me");
      const meData = await meRes.json();
      if (!meData?.user || !["MERCHANT", "ADMIN"].includes(meData.user.role)) {
        router.push("/login");
        return;
      }
      setUser(meData.user);

      const [standsRes, catRes, mapRes] = await Promise.all([
        fetch("/api/stands?mine=true"),
        fetch("/api/categories"),
        fetch("/api/map"),
      ]);
      const standsJson = await standsRes.json();
      const catJson = await catRes.json();
      const mapJson = await mapRes.json();

      const myStands: DashboardStand[] = standsJson.stands ?? [];
      setStands(myStands);
      setCategories(catJson.categories ?? []);
      setLocations(mapJson.locations ?? []);
      setZones(mapJson.zones ?? []);
      if (mapJson.boundary?.polygonJson) {
        try {
          setBoundaryPoly(JSON.parse(mapJson.boundary.polygonJson));
        } catch {
          setBoundaryPoly([]);
        }
      }

      if (myStands.length > 0) {
        const currentSelected = selectedCodeRef.current;
        const target =
          myStands.find((s) => s.code === currentSelected) ?? myStands[0];
        setSelectedCode(target.code);
        syncProfileForm(target);
      }
      if (catJson.categories?.length) {
        setNewStand((s) => ({ ...s, categoryId: s.categoryId || catJson.categories[0].id }));
      }
      if (mapJson.zones?.length) {
        setNewStand((s) => ({ ...s, zoneId: s.zoneId || mapJson.zones[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [router, syncProfileForm]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeStand = stands.find((s) => s.code === selectedCode) ?? null;

  async function updateStandStatus(nextStatus: string, noteOverride?: string) {
    if (!activeStand) return;
    const targetCode = activeStand.code;
    const nextNote = noteOverride ?? profileForm.statusNote;
    const nowIso = new Date().toISOString();

    // Update UI optimistik secara instan (0ms delay)
    const prevStands = stands;
    setSavingStatus(true);
    setStands((prev) =>
      prev.map((s) => {
        if (s.code !== targetCode) return s;
        const optimistic = {
          ...s,
          manualStatus: nextStatus,
          statusNote: nextNote,
          statusUpdatedAt: nowIso,
        };
        return {
          ...optimistic,
          computedStatus: computeStandStatus(optimistic),
        };
      })
    );

    try {
      const res = await fetch(`/api/stands/${targetCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          manualStatus: nextStatus,
          statusNote: nextNote,
        }),
      });
      if (!res.ok) {
        setStands(prevStands);
        notify("Gagal memperbarui status stand.");
        return;
      }
      const data = await res.json();
      if (data?.stand) {
        setStands((prev) =>
          prev.map((s) =>
            s.code === targetCode
              ? {
                  ...s,
                  ...data.stand,
                  location: data.stand.location ?? s.location,
                }
              : s
          )
        );
      }
      const label =
        STATUS_OPTIONS.find((o) => o.value === nextStatus)?.label ?? nextStatus;
      notify(`Status ${targetCode} diperbarui: ${label}`);
    } catch {
      setStands(prevStands);
      notify("Koneksi bermasalah. Gagal memperbarui status.");
    } finally {
      setSavingStatus(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStand || savingProfile) return;
    setSavingProfile(true);
    try {
      const res = await fetch(`/api/stands/${activeStand.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileForm),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data?.error || "Gagal menyimpan profil stand.");
        return;
      }
      if (data?.stand) {
        setStands((prev) =>
          prev.map((s) =>
            s.code === activeStand.code
              ? { ...s, ...data.stand, location: data.stand.location ?? s.location }
              : s
          )
        );
      }
      notify("Profil stand & lokasi berhasil disimpan!");
    } catch {
      notify("Koneksi bermasalah. Gagal menyimpan profil.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function adjustProductStock(
    productId: string,
    payload: { stockQty?: number; stockStatus?: string; price?: number }
  ) {
    if (!activeStand) return;
    const prevStands = stands;
    const nowIso = new Date().toISOString();

    // Update stok optimistik agar tombol -1 / +1 / +5 / Habis terasa instan
    setStands((prev) =>
      prev.map((s) => {
        if (s.code !== activeStand.code) return s;
        return {
          ...s,
          products: s.products.map((p) => {
            if (p.id !== productId) return p;
            const nextQty =
              payload.stockQty !== undefined ? Math.max(0, payload.stockQty) : p.stockQty;
            const nextStatus =
              payload.stockStatus ??
              (nextQty === 0
                ? "SOLD_OUT"
                : nextQty <= 10
                ? "LIMITED_STOCK"
                : "AVAILABLE");
            return {
              ...p,
              stockQty: nextQty,
              stockStatus: nextStatus,
              price: payload.price !== undefined ? payload.price : p.price,
              stockUpdatedAt: nowIso,
            };
          }),
        };
      })
    );

    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setStands(prevStands);
        notify("Gagal memperbarui stok produk.");
        return;
      }
      const data = await res.json();
      if (data?.product) {
        setStands((prev) =>
          prev.map((s) =>
            s.code !== activeStand.code
              ? s
              : {
                  ...s,
                  products: s.products.map((p) =>
                    p.id === productId ? { ...p, ...data.product } : p
                  ),
                }
          )
        );
      }
      notify("Stok / harga produk diperbarui!");
    } catch {
      setStands(prevStands);
      notify("Koneksi bermasalah. Gagal memperbarui stok.");
    }
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStand) return;
    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newProd,
        standId: activeStand.id,
      }),
    });
    const data = await res.json();
    if (res.ok && data?.product) {
      setShowNewProduct(false);
      setNewProd({
        name: "",
        price: 10000,
        description: "",
        image: activeStand.image,
        stockQty: 25,
      });
      setStands((prev) =>
        prev.map((s) =>
          s.code === activeStand.code
            ? { ...s, products: [...s.products, data.product] }
            : s
        )
      );
      notify("Produk baru ditambahkan!");
    } else {
      notify(data?.error || "Gagal menambahkan produk.");
    }
  }

  async function deleteProduct(productId: string, productName: string) {
    if (!activeStand) return;
    if (!window.confirm(`Hapus produk "${productName}" dari menu?`)) return;
    const prevStands = stands;
    setStands((prev) =>
      prev.map((s) =>
        s.code === activeStand.code
          ? { ...s, products: s.products.filter((p) => p.id !== productId) }
          : s
      )
    );
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setStands(prevStands);
        notify("Gagal menghapus produk.");
        return;
      }
      notify("Produk dihapus.");
    } catch {
      setStands(prevStands);
      notify("Koneksi bermasalah.");
    }
  }

  async function createStand(e: React.FormEvent) {
    e.preventDefault();
    const chosenZone = zones.find((z) => z.id === newStand.zoneId);
    const res = await fetch("/api/stands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newStand,
        ...(chosenZone
          ? { lat: chosenZone.centerLat, lng: chosenZone.centerLng }
          : {}),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setShowNewStand(false);
      setNewStand({ ...newStand, code: "", name: "", description: "" });
      setSelectedCode(data.stand.code);
      selectedCodeRef.current = data.stand.code;
      notify(`Stand ${data.stand.code} berhasil dibuat!`);
      await loadData();
    } else {
      notify(data.error || "Gagal membuat stand.");
    }
  }

  // Helper label zona dengan nama kawasan singkat agar pedagang tidak bingung
  const zoneOptionLabel = (z: MapZone) => {
    const loc = locations.find((l) => l.id === z.locationId);
    return loc ? `${z.code} · ${getLocationMeta(loc.slug).shortName}` : z.code;
  };

  // Boundary & zona yang cocok dengan lokasi stand yang sedang diedit (bukan selalu Sunmor UGM)
  const activeProfileZone = zones.find((z) => z.id === profileForm.zoneId);
  const activeLocationObj =
    locations.find((l) => l.id === activeProfileZone?.locationId) ??
    locations.find((l) => l.slug === activeStand?.location?.slug) ??
    null;

  let activeMapBoundary: LatLng[] = boundaryPoly;
  if (activeLocationObj?.boundaryJson) {
    try {
      activeMapBoundary = JSON.parse(activeLocationObj.boundaryJson) as LatLng[];
    } catch {
      activeMapBoundary = boundaryPoly;
    }
  }
  const activeMapZones = activeLocationObj
    ? zones.filter((z) => z.locationId === activeLocationObj.id)
    : zones;

  const currentStatusMeta =
    STATUS_OPTIONS.find((o) => o.value === activeStand?.manualStatus) ??
    STATUS_OPTIONS[0];

  if (loading) {
    return (
      <Shell>
        <LoadingScreen subtitle="Memuat Dashboard Lapak..." />
      </Shell>
    );
  }

  return (
    <Shell>
      <section className="py-7 sm:py-10 space-y-6 sm:space-y-8">
        {toast && (
          <div className="fixed bottom-24 md:bottom-6 right-4 z-50 rounded-2xl bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] editorial-shadow-sm px-4 py-2.5 text-xs font-bold">
            {toast}
          </div>
        )}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[1.5px] border-[#17352B] pb-6">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#C7432B]">
              MERCHANT CONTROL PANEL
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
              HALO, {user?.name}!
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {stands.length > 0 && (
              <select
                value={selectedCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setSelectedCode(code);
                  const found = stands.find((s) => s.code === code);
                  if (found) syncProfileForm(found);
                }}
                className="h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-extrabold uppercase"
              >
                {stands.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} – {s.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShowNewStand((v) => !v)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Stand Baru
            </button>
          </div>
        </div>

        {/* Create New Stand Drawer */}
        {showNewStand && (
          <form
            onSubmit={createStand}
            className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 editorial-shadow-sm space-y-4"
          >
            <h2 className="text-base font-black uppercase">
              Daftarkan Stand UMKM Baru
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Kode Stand (mis. SM-B099)"
                value={newStand.code}
                onChange={(e) =>
                  setNewStand({ ...newStand, code: e.target.value })
                }
                className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold uppercase"
              />
              <input
                type="text"
                required
                placeholder="Nama Usaha"
                value={newStand.name}
                onChange={(e) =>
                  setNewStand({ ...newStand, name: e.target.value })
                }
                className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
              />
              <select
                value={newStand.categoryId}
                onChange={(e) =>
                  setNewStand({ ...newStand, categoryId: e.target.value })
                }
                className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={newStand.zoneId}
                onChange={(e) =>
                  setNewStand({ ...newStand, zoneId: e.target.value })
                }
                className="h-10 pl-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {zoneOptionLabel(z)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] px-5 py-2 text-xs font-extrabold uppercase cursor-pointer"
              >
                Simpan Stand Baru
              </button>
              <button
                type="button"
                onClick={() => setShowNewStand(false)}
                className="rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] px-4 py-2 text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {!activeStand ? (
          <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-10 text-center space-y-3">
            <Store className="w-8 h-8 mx-auto text-[#C7432B]" />
            <p className="text-lg font-black uppercase">
              Anda belum memiliki stand terdaftar
            </p>
            <button
              type="button"
              onClick={() => setShowNewStand(true)}
              className="rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] px-6 py-2.5 text-xs font-extrabold uppercase cursor-pointer"
            >
              + Buat Stand Pertama
            </button>
          </div>
        ) : (
          <>
            {/* Quick KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="min-w-0 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
                <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
                  Kode Stand
                </span>
                <p className="text-xl font-black text-[#C7432B] mt-0.5 truncate">
                  {activeStand.code}
                </p>
              </div>
              <div className="min-w-0 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
                <span className="text-[10px] font-bold uppercase text-[#17352B]/65 flex items-center gap-1">
                  <Eye className="w-3 h-3 shrink-0" /> Kunjungan Halaman
                </span>
                <p className="text-xl font-black mt-0.5">
                  {activeStand.visitCount}
                </p>
              </div>
              <div className="min-w-0 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
                <span className="text-[10px] font-bold uppercase text-[#17352B]/65 flex items-center gap-1">
                  <Package className="w-3 h-3 shrink-0" /> Produk Aktif
                </span>
                <p className="text-xl font-black mt-0.5">
                  {
                    activeStand.products.filter(
                      (p) => p.stockStatus !== "SOLD_OUT"
                    ).length
                  }{" "}
                  / {activeStand.products.length}
                </p>
              </div>
              <div className="min-w-0 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
                  Status di Peta
                </span>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <StandStatusBadge status={activeStand.computedStatus.status} />
                  <Link
                    href={`/stands/${activeStand.code}`}
                    className="text-[10px] font-extrabold uppercase underline flex items-center gap-0.5 shrink-0"
                  >
                    Lihat <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>

            {/* DROPDOWN OPERATIONAL STATUS SWITCHER */}
            <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] rounded-2xl editorial-shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black uppercase">
                    Kontrol Status Operasional Stand
                  </h2>
                  <p className="text-xs text-[#17352B]/70">
                    Update terakhir: {activeStand.computedStatus.updatedAgo}.
                    Pilih status manual booth — tampilan di peta juga mengikuti jam operasional.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 self-start sm:self-center rounded-full border px-3 py-1 text-[11px] font-extrabold whitespace-nowrap transition-colors duration-200 ${currentStatusMeta.pillClass}`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentStatusMeta.dotColor }}
                  />
                  {savingStatus ? "Menyimpan..." : currentStatusMeta.label}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                <div className="md:col-span-4 min-w-0">
                  <label htmlFor="merchant-status-select" className="sr-only">
                    Status Operasional Stand
                  </label>
                  <select
                    id="merchant-status-select"
                    value={activeStand.manualStatus}
                    onChange={(e) => updateStandStatus(e.target.value)}
                    className="w-full h-11 pl-4 rounded-full border-2 border-[#17352B] bg-[#FBF3DF] text-xs font-extrabold text-[#17352B] cursor-pointer focus:outline-none focus:border-[#17624A]"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-8 flex flex-col sm:flex-row gap-2 min-w-0">
                  <input
                    type="text"
                    value={profileForm.statusNote}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, statusNote: e.target.value })
                    }
                    placeholder="Catatan singkat untuk pengunjung (mis. Baru buka, stok penuh!)"
                    className="flex-1 min-w-0 h-11 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => updateStandStatus(activeStand.manualStatus)}
                    disabled={savingStatus}
                    className="h-11 px-5 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-xs font-extrabold uppercase cursor-pointer transition-all duration-150 hover:bg-[#17624A] active:scale-95 whitespace-nowrap disabled:opacity-60"
                  >
                    Update Catatan
                  </button>
                </div>
              </div>

              {activeStand.manualStatus === "OPEN" &&
                !activeStand.computedStatus.isOpenNow && (
                  <p className="rounded-xl border border-[#D97C06]/50 bg-[#FFF0C2]/70 px-3.5 py-2 text-xs font-semibold text-[#7A5600]">
                    Status manual sudah aktif di <strong>Buka Sekarang (OPEN)</strong>, namun
                    di peta pengunjung saat ini tampil{" "}
                    <strong>{activeStand.computedStatus.shortLabel}</strong>{" "}
                    karena sekarang di luar jam jadwal (
                    {activeStand.computedStatus.scheduleSummary}). Sesuaikan jam
                    buka di Profil Stand jika buka di luar jadwal.
                  </p>
                )}
            </div>

            {/* PRODUCTS & STOCK MANAGEMENT */}
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black uppercase">
                    Manajemen Produk &amp; Stok ({activeStand.products.length})
                  </h2>
                  <p className="text-xs text-[#17352B]/70">
                    Sesuaikan harga dan stok dengan cepat selama berjualan di
                    Sunmor.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewProduct((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] px-4 py-2 text-xs font-extrabold uppercase cursor-pointer self-start"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Produk
                </button>
              </div>

              {showNewProduct && (
                <form
                  onSubmit={addProduct}
                  className="bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                >
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Nama Produk
                    </label>
                    <input
                      type="text"
                      required
                      value={newProd.name}
                      onChange={(e) =>
                        setNewProd({ ...newProd, name: e.target.value })
                      }
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Harga (IDR)
                    </label>
                    <input
                      type="number"
                      required
                      min={500}
                      value={newProd.price}
                      onChange={(e) =>
                        setNewProd({ ...newProd, price: Number(e.target.value) })
                      }
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Stok Awal
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={newProd.stockQty}
                      onChange={(e) =>
                        setNewProd({
                          ...newProd,
                          stockQty: Number(e.target.value),
                        })
                      }
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Deskripsi Singkat
                    </label>
                    <input
                      type="text"
                      value={newProd.description}
                      onChange={(e) =>
                        setNewProd({ ...newProd, description: e.target.value })
                      }
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-medium"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-xs font-extrabold uppercase cursor-pointer"
                  >
                    Simpan Produk
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeStand.products.map((prod) => (
                  <div
                    key={prod.id}
                    className="rounded-2xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black uppercase">
                          {prod.name}
                        </h3>
                        <p className="text-xs font-bold text-[#C7432B]">
                          {formatIDR(prod.price)}
                        </p>
                        <p className="text-[11px] text-[#17352B]/75 mt-0.5">
                          {prod.description}
                        </p>
                      </div>
                      <StockStatusBadge
                        status={prod.stockStatus}
                        qty={prod.stockQty}
                      />
                    </div>

                    <div className="pt-2 border-t border-[#17352B]/20 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            adjustProductStock(prod.id, {
                              stockQty: Math.max(0, prod.stockQty - 1),
                            })
                          }
                          className="w-7 h-7 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-black cursor-pointer"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adjustProductStock(prod.id, {
                              stockQty: prod.stockQty + 1,
                            })
                          }
                          className="w-7 h-7 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-black cursor-pointer"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adjustProductStock(prod.id, {
                              stockQty: prod.stockQty + 5,
                            })
                          }
                          className="px-2 h-7 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-[10px] font-black cursor-pointer"
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adjustProductStock(prod.id, {
                              stockQty: 0,
                              stockStatus: "SOLD_OUT",
                            })
                          }
                          className="px-2.5 h-7 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-[10px] font-extrabold uppercase cursor-pointer"
                        >
                          Habis
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] font-semibold text-[#17352B]/65">
                        <span>{formatRelativeTime(prod.stockUpdatedAt)}</span>
                        <button
                          type="button"
                          onClick={() => deleteProduct(prod.id, prod.name)}
                          title="Hapus Produk"
                          className="p-1.5 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* STAND PROFILE, HOURS & MAP PIN PICKER */}
            <form
              onSubmit={saveProfile}
              className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="min-w-0 lg:col-span-6 space-y-4">
                <h2 className="text-lg font-black uppercase">
                  Profil Stand &amp; Jam Operasional
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Nama Stand
                    </label>
                    <input
                      type="text"
                      value={profileForm.name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, name: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Nama Pemilik
                    </label>
                    <input
                      type="text"
                      value={profileForm.ownerName}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          ownerName: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase mb-1">
                    Deskripsi Usaha
                  </label>
                  <textarea
                    rows={3}
                    value={profileForm.description}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        description: e.target.value,
                      })
                    }
                    className="w-full p-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Hari Buka
                    </label>
                    <input
                      type="text"
                      value={profileForm.openDays}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          openDays: e.target.value,
                        })
                      }
                      placeholder="Sunday / Saturday, Sunday"
                      className="w-full h-10 px-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Jam Buka
                    </label>
                    <input
                      type="time"
                      value={profileForm.openTime}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          openTime: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Jam Tutup
                    </label>
                    <input
                      type="time"
                      value={profileForm.closeTime}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          closeTime: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Kategori
                    </label>
                    <select
                      value={profileForm.categoryId}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          categoryId: e.target.value,
                        })
                      }
                      className="w-full h-10 pl-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Zona Kawasan
                    </label>
                    <select
                      value={profileForm.zoneId}
                      onChange={(e) => {
                        const nextZoneId = e.target.value;
                        const nextZone = zones.find((z) => z.id === nextZoneId);
                        setProfileForm((p) => ({
                          ...p,
                          zoneId: nextZoneId,
                          ...(nextZone &&
                          nextZone.locationId !== activeProfileZone?.locationId
                            ? { lat: nextZone.centerLat, lng: nextZone.centerLng }
                            : {}),
                        }));
                      }}
                      className="w-full h-10 pl-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {zoneOptionLabel(z)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B] cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />{" "}
                  {savingProfile ? "Menyimpan..." : "Simpan Perubahan Stand"}
                </button>
              </div>

              <div className="min-w-0 lg:col-span-6 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <h3 className="text-sm font-black uppercase flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#C7432B]" /> Titik Lokasi Stand
                  </h3>
                  <span className="text-[11px] font-bold text-[#17352B]/70">
                    Klik peta untuk pindahkan pin ({profileForm.lat.toFixed(5)},{" "}
                    {profileForm.lng.toFixed(5)})
                  </span>
                </div>
                <div className="h-[300px] rounded-2xl border-[1.5px] border-[#17352B] overflow-hidden">
                  <SunmorMap
                    boundaryPolygon={activeMapBoundary}
                    zones={activeMapZones}
                    stands={[
                      {
                        ...activeStand,
                        lat: profileForm.lat,
                        lng: profileForm.lng,
                      },
                    ]}
                    selectedStandCode={activeStand.code}
                    pickLocationMode={true}
                    onMapClick={(lat, lng) =>
                      setProfileForm((p) => ({ ...p, lat, lng }))
                    }
                    centerOverride={[profileForm.lat, profileForm.lng]}
                    zoom={17}
                  />
                </div>
              </div>
            </form>
          </>
        )}
      </section>
    </Shell>
  );
}

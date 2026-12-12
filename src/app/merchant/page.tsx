"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import { formatIDR, formatRelativeTime } from "@/lib/stand-status";
import type { MapStand, MapZone } from "@/components/SunmorMap";
import type { LatLng } from "@/lib/sunmor-graph";
import {
  Store,
  Plus,
  Trash2,
  MapPin,
  Save,
  Eye,
  Package,
  Loader2,
  ExternalLink,
} from "lucide-react";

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
  { value: "OPEN", label: "OPEN NOW", activeClass: "bg-[#72966B] text-[#FFF9F0]" },
  { value: "CLOSED", label: "CLOSED", activeClass: "bg-[#C85C50] text-[#FFF9F0]" },
  { value: "NOT_OPEN_YET", label: "NOT OPEN YET", activeClass: "bg-[#E99A45] text-[#171717]" },
  {
    value: "TEMPORARILY_UNAVAILABLE",
    label: "TEMP. UNAVAILABLE",
    activeClass: "bg-[#C85C50] text-[#FFF9F0]",
  },
  { value: "RELOCATED", label: "RELOCATED", activeClass: "bg-[#E99A45] text-[#171717]" },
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
  const [zones, setZones] = useState<MapZone[]>([]);
  const [boundaryPoly, setBoundaryPoly] = useState<LatLng[]>([]);
  const [toast, setToast] = useState<string | null>(null);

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
      setZones(mapJson.zones ?? []);
      if (mapJson.boundary?.polygonJson) {
        try {
          setBoundaryPoly(JSON.parse(mapJson.boundary.polygonJson));
        } catch {
          setBoundaryPoly([]);
        }
      }

      if (myStands.length > 0) {
        const target =
          myStands.find((s) => s.code === selectedCode) ?? myStands[0];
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
  }, [router, selectedCode, syncProfileForm]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeStand = stands.find((s) => s.code === selectedCode) ?? null;

  async function updateStandStatus(nextStatus: string) {
    if (!activeStand) return;
    const res = await fetch(`/api/stands/${activeStand.code}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        manualStatus: nextStatus,
        statusNote: profileForm.statusNote,
      }),
    });
    if (res.ok) {
      notify(`Status ${activeStand.code} diubah menjadi ${nextStatus}`);
      await loadData();
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStand) return;
    const res = await fetch(`/api/stands/${activeStand.code}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileForm),
    });
    if (res.ok) {
      notify("Profil stand & lokasi berhasil disimpan!");
      await loadData();
    }
  }

  async function adjustProductStock(
    productId: string,
    payload: { stockQty?: number; stockStatus?: string; price?: number }
  ) {
    const res = await fetch(`/api/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      notify("Stok / harga produk diperbarui!");
      await loadData();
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
    if (res.ok) {
      setShowNewProduct(false);
      setNewProd({
        name: "",
        price: 10000,
        description: "",
        image: activeStand.image,
        stockQty: 25,
      });
      notify("Produk baru ditambahkan!");
      await loadData();
    }
  }

  async function deleteProduct(productId: string) {
    const res = await fetch(`/api/products/${productId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      notify("Produk dihapus.");
      await loadData();
    }
  }

  async function createStand(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/stands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newStand),
    });
    const data = await res.json();
    if (res.ok) {
      setShowNewStand(false);
      setNewStand({ ...newStand, code: "", name: "", description: "" });
      setSelectedCode(data.stand.code);
      notify(`Stand ${data.stand.code} berhasil dibuat!`);
      await loadData();
    } else {
      notify(data.error || "Gagal membuat stand.");
    }
  }

  if (loading) {
    return (
      <Shell>
        <div className="p-16 flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-widest">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading Merchant Dashboard...
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <section className="px-5 sm:px-10 py-8 sm:py-10 space-y-8">
        {toast && (
          <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] editorial-shadow-sm px-4 py-2.5 text-xs font-bold">
            {toast}
          </div>
        )}

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[1.5px] border-[#171717] pb-6">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#E72B2B]">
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
                className="h-10 px-4 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-xs font-extrabold uppercase"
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
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] text-xs font-extrabold uppercase tracking-wider hover:bg-[#E72B2B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Stand Baru
            </button>
          </div>
        </div>

        {/* Create New Stand Drawer */}
        {showNewStand && (
          <form
            onSubmit={createStand}
            className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-5 editorial-shadow-sm space-y-4"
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
                className="h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold uppercase"
              />
              <input
                type="text"
                required
                placeholder="Nama Usaha"
                value={newStand.name}
                onChange={(e) =>
                  setNewStand({ ...newStand, name: e.target.value })
                }
                className="h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-medium"
              />
              <select
                value={newStand.categoryId}
                onChange={(e) =>
                  setNewStand({ ...newStand, categoryId: e.target.value })
                }
                className="h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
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
                className="h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] px-5 py-2 text-xs font-extrabold uppercase cursor-pointer"
              >
                Simpan Stand Baru
              </button>
              <button
                type="button"
                onClick={() => setShowNewStand(false)}
                className="rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] px-4 py-2 text-xs font-bold uppercase cursor-pointer"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {!activeStand ? (
          <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-10 text-center space-y-3">
            <Store className="w-8 h-8 mx-auto text-[#E72B2B]" />
            <p className="text-lg font-black uppercase">
              Anda belum memiliki stand terdaftar
            </p>
            <button
              type="button"
              onClick={() => setShowNewStand(true)}
              className="rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] px-6 py-2.5 text-xs font-extrabold uppercase cursor-pointer"
            >
              + Buat Stand Pertama
            </button>
          </div>
        ) : (
          <>
            {/* Quick KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-4">
                <span className="text-[10px] font-bold uppercase text-[#171717]/65">
                  Kode Stand
                </span>
                <p className="text-xl font-black text-[#E72B2B] mt-0.5">
                  {activeStand.code}
                </p>
              </div>
              <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-4">
                <span className="text-[10px] font-bold uppercase text-[#171717]/65 flex items-center gap-1">
                  <Eye className="w-3 h-3" /> Kunjungan Halaman
                </span>
                <p className="text-xl font-black mt-0.5">
                  {activeStand.visitCount}
                </p>
              </div>
              <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-4">
                <span className="text-[10px] font-bold uppercase text-[#171717]/65 flex items-center gap-1">
                  <Package className="w-3 h-3" /> Produk Aktif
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
              <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-4 flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase text-[#171717]/65">
                  Status Saat Ini
                </span>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <StandStatusBadge status={activeStand.computedStatus.status} />
                  <Link
                    href={`/stands/${activeStand.code}`}
                    className="text-[10px] font-extrabold uppercase underline flex items-center gap-0.5"
                  >
                    Lihat <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>

            {/* 1-TAP OPERATIONAL STATUS SWITCHER */}
            <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black uppercase">
                    Kontrol Status Operasional Stand
                  </h2>
                  <p className="text-xs text-[#171717]/70">
                    Update terakhir: {activeStand.computedStatus.updatedAgo}.
                    Status manual selalu menjadi acuan utama di peta pengunjung.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {STATUS_OPTIONS.map((opt) => {
                  const isActive =
                    activeStand.computedStatus.status === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateStandStatus(opt.value)}
                      className={`rounded-full border-[1.5px] border-[#171717] px-4 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-transform ${
                        isActive
                          ? `${opt.activeClass} scale-105 editorial-shadow-sm`
                          : "bg-[#F5EBDD] text-[#171717] hover:bg-[#FFF9F0]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={profileForm.statusNote}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, statusNote: e.target.value })
                  }
                  placeholder="Catatan singkat untuk pengunjung (mis. Baru buka, stok penuh! / Pindah 10m ke utara)"
                  className="flex-1 h-10 px-4 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-medium"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateStandStatus(activeStand.computedStatus.status)
                  }
                  className="h-10 px-5 rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] text-xs font-extrabold uppercase cursor-pointer"
                >
                  Update Catatan
                </button>
              </div>
            </div>

            {/* PRODUCTS & STOCK MANAGEMENT */}
            <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black uppercase">
                    Manajemen Produk &amp; Stok ({activeStand.products.length})
                  </h2>
                  <p className="text-xs text-[#171717]/70">
                    Sesuaikan harga dan stok dengan cepat selama berjualan di
                    Sunmor.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewProduct((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] px-4 py-2 text-xs font-extrabold uppercase cursor-pointer self-start"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Produk
                </button>
              </div>

              {showNewProduct && (
                <form
                  onSubmit={addProduct}
                  className="bg-[#F5EBDD] border-[1.5px] border-[#171717] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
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
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#FFF9F0] text-xs font-medium"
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
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#FFF9F0] text-xs font-bold"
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
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#FFF9F0] text-xs font-bold"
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
                      className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#FFF9F0] text-xs font-medium"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] text-xs font-extrabold uppercase cursor-pointer"
                  >
                    Simpan Produk
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeStand.products.map((prod) => (
                  <div
                    key={prod.id}
                    className="bg-[#F5EBDD] border-[1.5px] border-[#171717] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-black uppercase">
                          {prod.name}
                        </h3>
                        <p className="text-xs font-bold text-[#E72B2B]">
                          {formatIDR(prod.price)}
                        </p>
                        <p className="text-[11px] text-[#171717]/75 mt-0.5">
                          {prod.description}
                        </p>
                      </div>
                      <StockStatusBadge
                        status={prod.stockStatus}
                        qty={prod.stockQty}
                      />
                    </div>

                    <div className="pt-2 border-t border-[#171717]/20 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            adjustProductStock(prod.id, {
                              stockQty: Math.max(0, prod.stockQty - 1),
                            })
                          }
                          className="w-7 h-7 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-xs font-black cursor-pointer"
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
                          className="w-7 h-7 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-xs font-black cursor-pointer"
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
                          className="px-2 h-7 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-[10px] font-black cursor-pointer"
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
                          className="px-2.5 h-7 rounded-full border-[1.5px] border-[#171717] bg-[#C85C50] text-[#FFF9F0] text-[10px] font-extrabold uppercase cursor-pointer"
                        >
                          Habis
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] font-semibold text-[#171717]/65">
                        <span>{formatRelativeTime(prod.stockUpdatedAt)}</span>
                        <button
                          type="button"
                          onClick={() => deleteProduct(prod.id)}
                          title="Hapus Produk"
                          className="p-1.5 rounded-full border border-[#171717] bg-[#FFF9F0] hover:bg-[#C85C50] hover:text-[#FFF9F0] cursor-pointer"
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
              className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-6 space-y-4">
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
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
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
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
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
                    className="w-full p-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-medium"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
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
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Jam Buka
                    </label>
                    <input
                      type="text"
                      value={profileForm.openTime}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          openTime: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase mb-1">
                      Jam Tutup
                    </label>
                    <input
                      type="text"
                      value={profileForm.closeTime}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          closeTime: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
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
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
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
                      Zona Sunmor
                    </label>
                    <select
                      value={profileForm.zoneId}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          zoneId: e.target.value,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E72B2B] cursor-pointer"
                >
                  <Save className="w-4 h-4" /> Simpan Perubahan Stand
                </button>
              </div>

              <div className="lg:col-span-6 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#E72B2B]" /> Titik Lokasi Stand
                  </h3>
                  <span className="text-[11px] font-bold text-[#171717]/70">
                    Klik peta untuk pindahkan pin ({profileForm.lat.toFixed(5)},{" "}
                    {profileForm.lng.toFixed(5)})
                  </span>
                </div>
                <div className="h-[300px] border-[1.5px] border-[#171717] overflow-hidden">
                  <SunmorMap
                    boundaryPolygon={boundaryPoly}
                    zones={zones}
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

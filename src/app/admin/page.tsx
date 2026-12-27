"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import { formatIDR } from "@/lib/stand-status";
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
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";

interface AdminOverview {
  stats: {
    totalStands: number;
    openStands: number;
    unverifiedStands: number;
    totalProducts: number;
    soldOutProducts: number;
    totalMerchants: number;
    totalVisits: number;
  };
  stands: Array<{
    id: string;
    code: string;
    name: string;
    ownerName: string;
    manualStatus: string;
    isFeatured: boolean;
    isVerified: boolean;
    visitCount: number;
    lat: number;
    lng: number;
    category: { name: string };
    zone: { code: string; name: string };
    computedStatus: { status: string; updatedAgo: string };
  }>;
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
    _count: { stands: number };
  }>;
  zones: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    color: string;
    polygonJson: string;
    _count: { stands: number };
  }>;
  locations?: Array<{
    id: string;
    slug: string;
    name: string;
    city: string;
    centerLat: number;
    centerLng: number;
    _count: { stands: number; zones: number };
  }>;
  boundary: {
    id: string;
    name: string;
    polygonJson: string;
  } | null;
}

type AdminTab = "stands" | "users" | "categories" | "map";

export default function AdminDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<AdminTab>("stands");
  const [toast, setToast] = useState<string | null>(null);

  // New Category form
  const [newCat, setNewCat] = useState({
    name: "",
    image: "/images/bakso-bakar.jpg",
    accentColor: "#F2A81D",
  });

  // Boundary edit form
  const [boundaryName, setBoundaryName] = useState("");
  const [boundaryPoly, setBoundaryPoly] = useState("");

  // New Location form
  const [newLoc, setNewLoc] = useState({
    name: "",
    city: "Yogyakarta",
    centerLat: -7.7956,
    centerLng: 110.3695,
  });

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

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

  async function toggleStandField(
    code: string,
    payload: { isFeatured?: boolean; isVerified?: boolean; manualStatus?: string }
  ) {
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
        notify(`Gagal memperbarui stand ${code}.`);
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
                        computedStatus: json.stand.computedStatus,
                      }
                    : s
                ),
              }
            : prev
        );
      }
      notify(`Stand ${code} diperbarui.`);
    } catch {
      setData(prevData);
      notify("Koneksi bermasalah.");
    }
  }

  async function deleteStand(code: string) {
    if (!window.confirm(`Yakin ingin menghapus stand ${code} beserta seluruh produknya?`)) {
      return;
    }
    const res = await fetch(`/api/stands/${code}`, { method: "DELETE" });
    if (res.ok) {
      notify(`Stand ${code} dihapus.`);
      await loadOverview();
    } else {
      notify(`Gagal menghapus stand ${code}.`);
    }
  }

  async function updateUser(
    id: string,
    payload: { role?: string; isVerified?: boolean }
  ) {
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      notify("Akun pengguna diperbarui.");
      await loadOverview();
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newCat),
    });
    if (res.ok) {
      setNewCat({
        name: "",
        image: "/images/bakso-bakar.jpg",
        accentColor: "#F2A81D",
      });
      notify("Kategori baru ditambahkan.");
      await loadOverview();
    }
  }

  async function deleteCategory(id: string) {
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      notify("Kategori dihapus.");
      await loadOverview();
    } else {
      notify(json.error || "Gagal menghapus kategori.");
    }
  }

  async function saveZone(zoneId: string, name: string, color: string) {
    const res = await fetch(`/api/zones/${zoneId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color }),
    });
    if (res.ok) {
      notify("Zona Sunmor diperbarui.");
      await loadOverview();
    }
  }

  async function saveBoundary(e: React.FormEvent) {
    e.preventDefault();
    try {
      const parsed = JSON.parse(boundaryPoly);
      if (!Array.isArray(parsed) || parsed.length < 3) {
        notify("Polygon minimal harus berisi 3 koordinat [lat, lng].");
        return;
      }
    } catch {
      notify("Format JSON koordinat polygon tidak valid.");
      return;
    }
    const res = await fetch("/api/map-boundary", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: boundaryName, polygonJson: boundaryPoly }),
    });
    if (res.ok) {
      notify("Batas area Sunmor diperbarui!");
      await loadOverview();
    } else {
      notify("Gagal menyimpan batas area.");
    }
  }

  async function createLocation(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newLoc),
    });
    const json = await res.json();
    if (res.ok) {
      setNewLoc({
        name: "",
        city: "Yogyakarta",
        centerLat: -7.7956,
        centerLng: 110.3695,
      });
      notify(`Kawasan "${json.location.name}" ditambahkan!`);
      await loadOverview();
    } else {
      notify(json.error || "Gagal menambah lokasi.");
    }
  }

  if (loading || !data) {
    return (
      <Shell>
        <LoadingScreen subtitle="Memuat Admin Console..." />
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

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[1.5px] border-[#17352B] pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#C7432B]">
              <ShieldCheck className="w-3.5 h-3.5" /> TITIK LAPAK ADMIN CONSOLE
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight mt-0.5">
              ECOSYSTEM MONITORING
            </h1>
          </div>
          <Link
            href="/map"
            className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B] self-start"
          >
            <MapIcon className="w-4 h-4" /> Buka Peta Live
          </Link>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              Total Stand UMKM
            </span>
            <p className="text-2xl font-black mt-0.5">{data.stats.totalStands}</p>
            <span className="text-[11px] font-bold text-[#17624A]">
              {data.stats.openStands} Buka Sekarang
            </span>
          </div>
          <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              Total Produk
            </span>
            <p className="text-2xl font-black mt-0.5">{data.stats.totalProducts}</p>
            <span className="text-[11px] font-bold text-[#C7432B]">
              {data.stats.soldOutProducts} Sold Out
            </span>
          </div>
          <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              Pedagang Terdaftar
            </span>
            <p className="text-2xl font-black mt-0.5">{data.stats.totalMerchants}</p>
            <span className="text-[11px] font-bold text-[#17352B]/70">
              {data.stats.unverifiedStands} Stand Perlu Verifikasi
            </span>
          </div>
          <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              Total Kunjungan Stand
            </span>
            <p className="text-2xl font-black text-[#C7432B] mt-0.5">
              {data.stats.totalVisits}
            </p>
            <span className="text-[11px] font-bold text-[#17352B]/70">
              Minggu Ini
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "stands", label: "Stands & Status", icon: Store },
            { id: "users", label: "Merchants & Users", icon: Users },
            { id: "categories", label: "Categories & Stock", icon: Tag },
            { id: "map", label: "Zones & Map Area", icon: MapIcon },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as AdminTab)}
                className={`inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#17352B] px-5 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                  active
                    ? "bg-[#C7432B] text-[#FFFDF7]"
                    : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STANDS & MONITORING */}
        {tab === "stands" && (
          <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[10px] font-black uppercase tracking-wider">
                  <th className="p-3">Kode</th>
                  <th className="p-3">Nama Stand</th>
                  <th className="p-3">Zona</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Featured</th>
                  <th className="p-3">Verified</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17352B]/15">
                {data.stands.map((stand) => (
                  <tr key={stand.id} className="hover:bg-[#FBF3DF]/50">
                    <td className="p-3 font-black text-[#C7432B]">
                      <Link href={`/stands/${stand.code}`} className="hover:underline">
                        {stand.code}
                      </Link>
                    </td>
                    <td className="p-3">
                      <p className="font-extrabold uppercase">{stand.name}</p>
                      <p className="text-[11px] text-[#17352B]/65">
                        {stand.ownerName} · {stand.category.name}
                      </p>
                    </td>
                    <td className="p-3 font-bold">{stand.zone.code}</td>
                    <td className="p-3">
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
                          aria-label={`Status manual ${stand.code}`}
                          className="rounded-lg border border-[#17352B] bg-[#FBF3DF] pl-2 py-1 text-[10px] font-bold cursor-pointer"
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="CLOSED">CLOSED</option>
                          <option value="NOT_OPEN_YET">NOT OPEN YET</option>
                          <option value="TEMPORARILY_UNAVAILABLE">LIBUR</option>
                          <option value="RELOCATED">PINDAH</option>
                        </select>
                      </div>
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() =>
                          toggleStandField(stand.code, {
                            isFeatured: !stand.isFeatured,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full border border-[#17352B] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                          stand.isFeatured
                            ? "bg-[#F2A81D] text-[#17352B]"
                            : "bg-[#FBF3DF] text-[#17352B]/60"
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        {stand.isFeatured ? "Featured" : "Regular"}
                      </button>
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() =>
                          toggleStandField(stand.code, {
                            isVerified: !stand.isVerified,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full border border-[#17352B] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                          stand.isVerified
                            ? "bg-[#17624A] text-[#FFFDF7]"
                            : "bg-[#C7432B] text-[#FFFDF7]"
                        }`}
                      >
                        <CheckCircle className="w-3 h-3" />
                        {stand.isVerified ? "Verified" : "Pending"}
                      </button>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteStand(stand.code)}
                        className="p-1.5 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: USERS & VERIFICATION */}
        {tab === "users" && (
          <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[10px] font-black uppercase tracking-wider">
                  <th className="p-3">Nama</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Stand</th>
                  <th className="p-3">Verifikasi Pedagang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17352B]/15">
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3 font-extrabold">{u.name}</td>
                    <td className="p-3 font-medium text-[#17352B]/75">
                      {u.email}
                    </td>
                    <td className="p-3">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          updateUser(u.id, { role: e.target.value })
                        }
                        className="rounded-lg border border-[#17352B] bg-[#FBF3DF] px-2.5 py-1 text-[11px] font-bold uppercase"
                      >
                        <option value="VISITOR">VISITOR</option>
                        <option value="MERCHANT">MERCHANT</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                    <td className="p-3 font-bold">{u._count.stands} Stand</td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateUser(u.id, { isVerified: !u.isVerified })
                        }
                        className={`rounded-full border border-[#17352B] px-3 py-1 text-[10px] font-extrabold uppercase cursor-pointer ${
                          u.isVerified
                            ? "bg-[#17624A] text-[#FFFDF7]"
                            : "bg-[#F2A81D] text-[#17352B]"
                        }`}
                      >
                        {u.isVerified ? "Verified" : "Verify Now"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: CATEGORIES & PRODUCT STOCK */}
        {tab === "categories" && (
          <div className="space-y-6">
            <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <h2 className="text-base font-black uppercase">
                Manajemen Kategori ({data.categories.length})
              </h2>
              <form
                onSubmit={createCategory}
                className="flex flex-wrap gap-2.5 items-center"
              >
                <input
                  type="text"
                  required
                  placeholder="Nama Kategori Baru"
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
                  <Plus className="w-3.5 h-3.5" /> Tambah Kategori
                </button>
              </form>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {data.categories.map((c) => (
                  <div
                    key={c.id}
                    className="bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-black uppercase">{c.name}</p>
                      <p className="text-[10px] font-semibold text-[#17352B]/65">
                        {c._count.stands} Stand
                      </p>
                    </div>
                    {c._count.stands === 0 && (
                      <button
                        type="button"
                        onClick={() => deleteCategory(c.id)}
                        className="p-1 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-3">
              <h2 className="text-base font-black uppercase">
                Monitoring Stok Produk ({data.products.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.products.slice(0, 18).map((p) => (
                  <div
                    key={p.id}
                    className="bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-black text-[#C7432B]">
                        {p.stand.code} · {p.stand.name}
                      </p>
                      <p className="text-xs font-extrabold truncate">{p.name}</p>
                      <p className="text-[11px] font-bold">
                        {formatIDR(p.price)}
                      </p>
                    </div>
                    <StockStatusBadge status={p.stockStatus} qty={p.stockQty} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ZONES & MAP BOUNDARY */}
        {tab === "map" && (
          <div className="space-y-6">
            <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <h2 className="text-base font-black uppercase">
                Kawasan / Lokasi Pasar ({data.locations?.length ?? 0})
              </h2>
              <form
                onSubmit={createLocation}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center"
              >
                <input
                  type="text"
                  required
                  placeholder="Nama Kawasan (mis. CFD Sudirman)"
                  value={newLoc.name}
                  onChange={(e) =>
                    setNewLoc({ ...newLoc, name: e.target.value })
                  }
                  className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                />
                <input
                  type="text"
                  required
                  placeholder="Kota"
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
                  placeholder="Center Lat"
                  value={newLoc.centerLat}
                  onChange={(e) =>
                    setNewLoc({ ...newLoc, centerLat: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-mono"
                />
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Center Lng"
                  value={newLoc.centerLng}
                  onChange={(e) =>
                    setNewLoc({ ...newLoc, centerLng: Number(e.target.value) })
                  }
                  className="h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-mono"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-xs font-extrabold uppercase cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Lokasi
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(data.locations ?? []).map((loc) => (
                  <div
                    key={loc.id}
                    className="bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3"
                  >
                    <p className="text-[10px] font-extrabold uppercase text-[#C7432B]">
                      {loc.city}
                    </p>
                    <p className="text-xs font-black uppercase mt-0.5">
                      {loc.name}
                    </p>
                    <p className="text-[11px] font-semibold text-[#17352B]/70 mt-1">
                      {loc._count.zones} Zona · {loc._count.stands} Stand
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <h2 className="text-base font-black uppercase">
                Manajemen Zona Kawasan ({data.zones.length})
              </h2>
              <div className="space-y-3">
                {data.zones.map((z) => (
                  <ZoneEditorRow key={z.id} zone={z} onSave={saveZone} />
                ))}
              </div>
            </div>

            <form
              onSubmit={saveBoundary}
              className="lg:col-span-5 bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4"
            >
              <h2 className="text-base font-black uppercase">
                Batas Kawasan Resmi Sunmor
              </h2>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  Nama Kawasan
                </label>
                <input
                  type="text"
                  value={boundaryName}
                  onChange={(e) => setBoundaryName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1">
                  Koordinat Polygon Batas Area (JSON [lat, lng][])
                </label>
                <textarea
                  rows={7}
                  value={boundaryPoly}
                  onChange={(e) => setBoundaryPoly(e.target.value)}
                  className="w-full p-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-[11px] font-mono"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] px-5 py-2.5 text-xs font-extrabold uppercase cursor-pointer hover:bg-[#C7432B]"
              >
                <Save className="w-4 h-4" /> Simpan Batas Area
              </button>
            </form>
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
}: {
  zone: AdminOverview["zones"][number];
  onSave: (id: string, name: string, color: string) => void;
}) {
  const [name, setName] = useState(zone.name);
  const [color, setColor] = useState(zone.color);

  return (
    <div className="bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs font-black">
        <span>{zone.code}</span>
        <span>{zone._count.stands} Stand</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 h-9 px-3 rounded-lg border border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
        />
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-9 w-12 rounded-lg border border-[#17352B] bg-[#FFFDF7] p-1 cursor-pointer"
        />
        <button
          type="button"
          onClick={() => onSave(zone.id, name, color)}
          className="h-9 px-4 rounded-full border border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-[11px] font-extrabold uppercase cursor-pointer"
        >
          Simpan
        </button>
      </div>
    </div>
  );
}

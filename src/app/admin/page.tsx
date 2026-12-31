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
  User,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { useLanguage, type DictKey } from "@/lib/i18n";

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
    isSample: boolean | null;
    visitCount: number;
    lat: number;
    lng: number;
    category: { name: string; slug: string };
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
  const { t, lang, categoryName } = useLanguage();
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
    payload: {
      isFeatured?: boolean;
      isVerified?: boolean;
      isSample?: boolean;
      manualStatus?: string;
    }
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
      notify(t("aToastStandUpdated", { code }));
    } catch {
      setData(prevData);
      notify(t("dConnectionError"));
    }
  }

  async function deleteStand(code: string) {
    if (!window.confirm(t("aConfirmDeleteStand", { code }))) {
      return;
    }
    const res = await fetch(`/api/stands/${code}`, { method: "DELETE" });
    if (res.ok) {
      notify(t("aToastStandDeleted", { code }));
      await loadOverview();
    } else {
      notify(t("aToastStandDeleteFail", { code }));
    }
  }

  async function updateUser(
    id: string,
    payload: { role?: string; isVerified?: boolean }
  ) {
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(t("aToastUserUpdated"));
        await loadOverview();
      } else {
        notify(json.error || t("dConnectionError"));
      }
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

  async function deleteCategory(id: string) {
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      notify(t("aToastCategoryDeleted"));
      await loadOverview();
    } else {
      notify(json.error || t("aToastCategoryDeleteFail"));
    }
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
        notify(t("aToastZoneUpdated"));
        await loadOverview();
      } else {
        notify(json.error || t("dConnectionError"));
      }
    } catch {
      notify(t("dConnectionError"));
    }
  }

  async function saveBoundary(e: React.FormEvent) {
    e.preventDefault();
    try {
      const parsed = JSON.parse(boundaryPoly);
      if (!Array.isArray(parsed) || parsed.length < 3) {
        notify(t("aToastPolygonMin"));
        return;
      }
    } catch {
      notify(t("aToastPolygonInvalid"));
      return;
    }
    const res = await fetch("/api/map-boundary", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: boundaryName, polygonJson: boundaryPoly }),
    });
    if (res.ok) {
      notify(t("aToastBoundarySaved"));
      await loadOverview();
    } else {
      notify(t("aToastBoundaryFail"));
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
      notify(t("aToastAreaAdded", { name: json.location.name }));
      await loadOverview();
    } else {
      notify(json.error || t("aToastAreaAddFail"));
    }
  }

  if (loading || !data) {
    return (
      <Shell>
        <LoadingScreen subtitle={t("aLoading")} />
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
              <ShieldCheck className="w-3.5 h-3.5" /> {t("aConsole")}
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight mt-0.5">
              {t("aMonitoring")}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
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

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
            <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
              {t("aTotalStands")}
            </span>
            <p className="text-2xl font-black mt-0.5">{data.stats.totalStands}</p>
            <span className="text-[11px] font-bold text-[#17624A]">
              {t("aOpenNow", { n: data.stats.openStands })}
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
            <span className="text-[11px] font-bold text-[#17352B]/70">
              {t("aNeedVerification", { n: data.stats.unverifiedStands })}
            </span>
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
            { id: "stands", labelKey: "aTabStands" as DictKey, icon: Store },
            { id: "users", labelKey: "aTabUsers" as DictKey, icon: Users },
            { id: "categories", labelKey: "aTabCategories" as DictKey, icon: Tag },
            { id: "map", labelKey: "aTabMap" as DictKey, icon: MapIcon },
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
                {t(tabItem.labelKey)}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STANDS & MONITORING */}
        {tab === "stands" && (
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
                        {stand.ownerName} · {categoryName(stand.category.slug, stand.category.name)}
                      </p>
                    </td>
                    <td className="p-3 font-bold">{stand.zone.code}</td>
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
                          className="rounded-lg border border-[#17352B] bg-[#FBF3DF] pl-2.5 pr-7 py-1 text-[10px] font-bold cursor-pointer"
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
                        className={`inline-flex items-center gap-1 rounded-full border border-[#17352B] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                          stand.isFeatured
                            ? "bg-[#F2A81D] text-[#17352B]"
                            : "bg-[#FBF3DF] text-[#17352B]/60"
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        {stand.isFeatured ? t("aFeatured") : t("aRegular")}
                      </button>
                    </td>
                    <td className="p-3 whitespace-nowrap">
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
                        {stand.isVerified ? t("aApproved") : t("aPending")}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          toggleStandField(stand.code, {
                            isSample: !stand.isSample,
                          })
                        }
                        className="ml-1.5 inline-flex items-center rounded-full border border-[#17352B] bg-[#FBF3DF] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                      >
                        {stand.isSample ? t("sampleBoothBadge") : t("aRealData")}
                      </button>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => deleteStand(stand.code)}
                        aria-label={
                          lang === "en"
                            ? `Delete booth ${stand.code}`
                            : `Hapus booth ${stand.code}`
                        }
                        title={
                          lang === "en"
                            ? `Delete booth ${stand.code}`
                            : `Hapus booth ${stand.code}`
                        }
                        className="p-2 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer"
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
                    <td className="p-3 font-extrabold">{u.name}</td>
                    <td className="p-3 font-medium text-[#17352B]/75">
                      {u.email}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          updateUser(u.id, { role: e.target.value })
                        }
                        aria-label={`${t("aColRole")} ${u.name}`}
                        className="rounded-lg border border-[#17352B] bg-[#FBF3DF] pl-2.5 pr-7 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        <option value="VISITOR">
                          {lang === "en" ? "Visitor" : "Pengunjung"}
                        </option>
                        <option value="MERCHANT">
                          {lang === "en" ? "Merchant" : "Pedagang"}
                        </option>
                        <option value="ADMIN">Admin</option>
                      </select>
                    </td>
                    <td className="p-3 font-bold">{u._count.stands} {t("dStandWord")}</td>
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
                        {u.isVerified ? t("aVerified") : t("aVerifyNow")}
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
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <h2 className="text-base font-black uppercase">
                {t("aCategoryMgmt", { n: data.categories.length })}
              </h2>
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

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {data.categories.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-black uppercase">
                        {categoryName(c.slug, c.name)}
                      </p>
                      <p className="text-[10px] font-semibold text-[#17352B]/65">
                        {c._count.stands} {t("dStandWord")}
                      </p>
                    </div>
                    {c._count.stands === 0 && (
                      <button
                        type="button"
                        onClick={() => deleteCategory(c.id)}
                        aria-label={
                          lang === "en"
                            ? `Delete category ${c.name}`
                            : `Hapus kategori ${c.name}`
                        }
                        title={
                          lang === "en"
                            ? `Delete category ${c.name}`
                            : `Hapus kategori ${c.name}`
                        }
                        className="p-1.5 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-3">
              <h2 className="text-base font-black uppercase">
                {t("aProductStockMonitoring", { n: data.products.length })}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.products.slice(0, 18).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3 flex items-center justify-between gap-2"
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
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <h2 className="text-base font-black uppercase">
                {t("aAreas", { n: data.locations?.length ?? 0 })}
              </h2>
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
                  placeholder={t("aCenterLat")}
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
                  aria-label={t("aCenterLng")}
                  placeholder={t("aCenterLng")}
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
                  <Plus className="w-3.5 h-3.5" /> {t("aAddLocation")}
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(data.locations ?? []).map((loc) => (
                  <div
                    key={loc.id}
                    className="rounded-xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3"
                  >
                    <p className="text-[10px] font-extrabold uppercase text-[#C7432B]">
                      {loc.city}
                    </p>
                    <p className="text-xs font-black uppercase mt-0.5">
                      {loc.name}
                    </p>
                    <p className="text-[11px] font-semibold text-[#17352B]/70 mt-1">
                      {t("aZoneStandCount", { zones: loc._count.zones, stands: loc._count.stands })}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4">
              <h2 className="text-base font-black uppercase">
                {t("aZoneMgmt", { n: data.zones.length })}
              </h2>
              <div className="space-y-3">
                {data.zones.map((z) => (
                  <ZoneEditorRow key={z.id} zone={z} onSave={saveZone} />
                ))}
              </div>
            </div>

            <form
              onSubmit={saveBoundary}
              className="lg:col-span-5 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 space-y-4"
            >
              <h2 className="text-base font-black uppercase">
                {t("aBoundaryTitle")}
              </h2>
              <div>
                <label htmlFor="admin-boundary-name" className="block text-[11px] font-bold uppercase mb-1">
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
                <label htmlFor="admin-boundary-poly" className="block text-[11px] font-bold uppercase mb-1">
                  {t("aPolygonCoords")}
                </label>
                <textarea
                  id="admin-boundary-poly"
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
                <Save className="w-4 h-4" /> {t("aSaveBoundary")}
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
  const { t } = useLanguage();
  const [name, setName] = useState(zone.name);
  const [color, setColor] = useState(zone.color);

  return (
    <div className="rounded-xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs font-black">
        <span>{zone.code}</span>
        <span>{zone._count.stands} {t("dStandWord")}</span>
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
          className="h-9 px-4 rounded-full border border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-[11px] font-extrabold uppercase cursor-pointer"
        >
          {t("dSave")}
        </button>
      </div>
    </div>
  );
}

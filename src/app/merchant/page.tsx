"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import {
  computeStandStatus,
  formatIDR,
  formatOpenDaysSelection,
  formatRelativeTime,
  parseOpenDays,
  WEEKDAY_OPTIONS,
} from "@/lib/stand-status";
import type { MapLocation, MapStand, MapZone } from "@/components/SunmorMap";
import type { LatLng } from "@/lib/sunmor-graph";
import { getLocationMeta } from "@/lib/locations-meta";
import { formatAutoCodePreview } from "@/lib/stand-code";
import { compressUploadedImage } from "@/lib/image-upload";
import { isDataImageUrl, safeImageSrc, validateOperatingHours } from "@/lib/validators";
import {
  Store,
  Plus,
  Trash2,
  MapPin,
  Save,
  Eye,
  Package,
  ExternalLink,
  Camera,
  Pencil,
  Loader2,
  X,
  User,
  BadgeCheck,
  Clock,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  LocateFixed,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { LoadingScreen } from "@/components/LoadingScreen";
import {
  localizeRelativeTime,
  localizeSchedule,
  useLanguage,
  type DictKey,
} from "@/lib/i18n";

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
  category: MapStand["category"] & { isActive?: boolean | null };
  zone: MapStand["zone"] & { isActive?: boolean | null };
  location?: (NonNullable<MapStand["location"]> & { isActive?: boolean | null }) | null;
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
  { value: "OPEN", labelKey: "mStatusOpen" as DictKey, dotColor: "#17624A", pillClass: "bg-[#dff2e4] text-[#11603f] border-[#17624A]" },
  { value: "CLOSED", labelKey: "mStatusClosed" as DictKey, dotColor: "#c7432b", pillClass: "bg-[#f6ddd6] text-[#93331f] border-[#c7432b]" },
  { value: "NOT_OPEN_YET", labelKey: "mStatusNotOpenYet" as DictKey, dotColor: "#d97c06", pillClass: "bg-[#fff0c2] text-[#7a5600] border-[#d97c06]" },
  {
    value: "TEMPORARILY_UNAVAILABLE",
    labelKey: "mStatusHoliday" as DictKey,
    dotColor: "#c7432b",
    pillClass: "bg-[#f6ddd6] text-[#93331f] border-[#c7432b]",
  },
  { value: "RELOCATED", labelKey: "mStatusRelocated" as DictKey, dotColor: "#7a4fa3", pillClass: "bg-[#eadff5] text-[#5b3482] border-[#7a4fa3]" },
];

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const BASE_MINUTES = Array.from({ length: 12 }, (_, i) =>
  String(i * 5).padStart(2, "0")
);

function Time24Select({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (nextHHMM: string) => void;
}) {
  const [rawH = "06", rawM = "00"] = value.split(":");
  const hour = HOURS_24.includes(rawH) ? rawH : "06";
  const minuteOptions = BASE_MINUTES.includes(rawM)
    ? BASE_MINUTES
    : [...BASE_MINUTES, rawM].sort();

  return (
    <div className="min-w-0">
      <label htmlFor={`${id}-h`} className="block text-[11px] font-bold uppercase mb-1">
        {label}
      </label>
      <div className="flex items-center gap-1 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] px-2.5 h-10 min-w-0">
        <select
          id={`${id}-h`}
          name={`${id}-h`}
          aria-label={`${label} (Jam)`}
          value={hour}
          onChange={(e) => onChange(`${e.target.value}:${rawM}`)}
          className="compact-select bg-transparent text-xs font-extrabold text-[#17352B] focus:outline-none cursor-pointer shrink-0"
        >
          {HOURS_24.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="text-xs font-black text-[#17352B]/60 shrink-0">:</span>
        <select
          id={`${id}-m`}
          name={`${id}-m`}
          aria-label={`${label} (Menit)`}
          value={rawM}
          onChange={(e) => onChange(`${hour}:${e.target.value}`)}
          className="compact-select bg-transparent text-xs font-extrabold text-[#17352B] focus:outline-none cursor-pointer shrink-0"
        >
          {minuteOptions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <span className="ml-auto text-[10px] font-black uppercase text-[#17624A] shrink-0">
          WIB
        </span>
      </div>
    </div>
  );
}

export default function MerchantDashboardPage() {
  const { t, lang, categoryName } = useLanguage();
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
  const [savingLocation, setSavingLocation] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [showAllBoothsSummary, setShowAllBoothsSummary] = useState(false);
  const [mapFocusCenter, setMapFocusCenter] = useState<LatLng | null>(null);
  const [statusDraft, setStatusDraft] = useState<string>("OPEN");
  const [confirmSoldOutId, setConfirmSoldOutId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [stockUndo, setStockUndo] = useState<{
    productId: string;
    productName: string;
    prevQty: number;
    prevStatus: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stockUndoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  // Inline Edit Product state (nama, harga, deskripsi & foto produk)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProdForm, setEditProdForm] = useState({
    name: "",
    price: 0,
    description: "",
    image: "/images/es-teh-jumbo.jpg",
  });
  const [savingEditProd, setSavingEditProd] = useState(false);

  // Upload loading states & file input refs
  const [uploadingStandPhoto, setUploadingStandPhoto] = useState(false);
  const [uploadingNewProdPhoto, setUploadingNewProdPhoto] = useState(false);
  const [uploadingEditProdPhoto, setUploadingEditProdPhoto] = useState(false);
  const standPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const newProdPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const editProdPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // New Stand modal form (kode stand selalu auto-generate di server berdasarkan zona)
  const [showNewStand, setShowNewStand] = useState(false);
  const [creatingStand, setCreatingStand] = useState(false);
  const [newStand, setNewStand] = useState({
    name: "",
    description: "",
    categoryId: "",
    zoneId: "",
  });

  const notify = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const syncProfileForm = useCallback((stand: DashboardStand) => {
    const parsedDays = parseOpenDays(stand.openDays);
    const isAdminRejectionNote = Boolean(
      stand.statusNote?.startsWith("[Ditolak Admin]")
    );
    setProfileForm({
      name: stand.name,
      ownerName: stand.ownerName,
      description: stand.description,
      image: stand.image,
      openDays: parsedDays.valid ? parsedDays.normalized : "Sunday",
      openTime: stand.openTime,
      closeTime: stand.closeTime,
      // Jangan campur catatan penolakan internal admin ke kolom catatan publik pedagang
      statusNote: isAdminRejectionNote ? "" : stand.statusNote ?? "",
      lat: stand.lat,
      lng: stand.lng,
      zoneId: stand.zoneId,
      categoryId: stand.categoryId,
    });
    setMapFocusCenter([stand.lat, stand.lng]);
    setStatusDraft(stand.manualStatus);
    setConfirmSoldOutId(null);
    setConfirmDeleteId(null);
    setEditingProductId(null);
  }, []);

  async function handlePhotoPick(
    file: File | undefined,
    onCompressed: (dataUrl: string) => void,
    setBusy: (v: boolean) => void
  ) {
    if (!file) return;
    setBusy(true);
    try {
      const { dataUrl } = await compressUploadedImage(file, lang);
      onCompressed(dataUrl);
      notify(t("mToastPhotoReady"));
    } catch (err) {
      notify(err instanceof Error ? err.message : t("mToastPhotoFail"));
    } finally {
      setBusy(false);
    }
  }

  const parsedSelectedDays = parseOpenDays(profileForm.openDays);
  const selectedDayIndices = parsedSelectedDays.valid
    ? parsedSelectedDays.days
    : [0];

  function toggleOpenDay(dayIdx: number) {
    const exists = selectedDayIndices.includes(dayIdx);
    if (exists && selectedDayIndices.length <= 1) {
      notify(t("mToastMinOneDay"));
      return;
    }
    const next = exists
      ? selectedDayIndices.filter((d) => d !== dayIdx)
      : [...selectedDayIndices, dayIdx];
    setProfileForm((prev) => ({
      ...prev,
      openDays: formatOpenDaysSelection(next),
    }));
  }

  function selectEveryDay() {
    setProfileForm((prev) => ({
      ...prev,
      openDays: "Every day",
    }));
  }

  function startEditProduct(prod: DashboardStand["products"][number]) {
    setEditingProductId(prod.id);
    setEditProdForm({
      name: prod.name,
      price: prod.price,
      description: prod.description,
      image: prod.image,
    });
  }

  async function saveProductEdit(e: React.FormEvent, productId: string) {
    e.preventDefault();
    if (!activeStand || savingEditProd) return;
    const trimmedName = editProdForm.name.trim();
    if (trimmedName.length < 2) {
      notify(t("mToastProductEditFail"));
      return;
    }
    setSavingEditProd(true);
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          price: Number(editProdForm.price),
          description: editProdForm.description.trim(),
          image: editProdForm.image,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data?.error || t("mToastProductEditFail"));
        return;
      }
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
      setEditingProductId(null);
      notify(t("mToastProductSaved"));
    } catch {
      notify(t("dConnectionError"));
    } finally {
      setSavingEditProd(false);
    }
  }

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
    const preserveRejectionNote =
      noteOverride === undefined &&
      Boolean(activeStand.statusNote?.startsWith("[Ditolak Admin]")) &&
      !profileForm.statusNote.trim();
    const nextNote = preserveRejectionNote
      ? activeStand.statusNote
      : (noteOverride ?? profileForm.statusNote);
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
          ...(!preserveRejectionNote ? { statusNote: nextNote } : {}),
        }),
      });
      if (!res.ok) {
        setStands(prevStands);
        notify(t("mToastStatusFail"));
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
        setStatusDraft(data.stand.manualStatus ?? nextStatus);
      }
      const label =
        STATUS_OPTIONS.find((o) => o.value === nextStatus)?.labelKey;
      notify(t("mToastStatusOk", { code: targetCode, label: label ? t(label) : nextStatus }));
    } catch {
      setStands(prevStands);
      notify(t("mToastStatusConn"));
    } finally {
      setSavingStatus(false);
    }
  }

  async function saveLocationOnly() {
    if (!activeStand || savingLocation) return;
    setSavingLocation(true);
    try {
      const res = await fetch(`/api/stands/${activeStand.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: profileForm.lat,
          lng: profileForm.lng,
          zoneId: profileForm.zoneId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data?.error || t("mToastProfileFail"));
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
      notify(lang === "en" ? "Stand location saved!" : "Titik lokasi booth tersimpan!");
    } catch {
      notify(t("mToastProfileConn"));
    } finally {
      setSavingLocation(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStand || savingProfile) return;
    const hoursValidation = validateOperatingHours(
      profileForm.openTime,
      profileForm.closeTime
    );
    if (!hoursValidation.valid) {
      notify(hoursValidation.error || t("mToastProfileFail"));
      return;
    }
    setSavingProfile(true);
    try {
      // Jangan kirim statusNote di form profil agar catatan status/penolakan tidak ikut tertimpa
      const { statusNote: _ignoredNote, ...profilePayload } = profileForm;
      void _ignoredNote;
      const res = await fetch(`/api/stands/${activeStand.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profilePayload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data?.error || t("mToastProfileFail"));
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
      notify(t("mToastProfileOk"));
    } catch {
      notify(t("mToastProfileConn"));
    } finally {
      setSavingProfile(false);
    }
  }

  async function adjustProductStock(
    productId: string,
    payload: { stockQty?: number; stockStatus?: string; price?: number },
    skipUndoRecord = false
  ) {
    if (!activeStand) return;
    const prevStands = stands;
    const targetProd = activeStand.products.find((p) => p.id === productId);
    const nowIso = new Date().toISOString();

    if (!skipUndoRecord && targetProd && payload.stockQty !== undefined) {
      if (stockUndoTimerRef.current) clearTimeout(stockUndoTimerRef.current);
      setStockUndo({
        productId,
        productName: targetProd.name,
        prevQty: targetProd.stockQty,
        prevStatus: targetProd.stockStatus,
      });
      stockUndoTimerRef.current = setTimeout(() => {
        setStockUndo(null);
      }, 8500);
    }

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
        notify(t("mToastStockFail"));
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
      if (!skipUndoRecord) {
        notify(t("mToastStockOk"));
      }
    } catch {
      setStands(prevStands);
      notify(t("mToastStockConn"));
    }
  }

  async function handleUndoStock() {
    if (!stockUndo) return;
    const { productId, prevQty, prevStatus, productName } = stockUndo;
    if (stockUndoTimerRef.current) clearTimeout(stockUndoTimerRef.current);
    setStockUndo(null);
    await adjustProductStock(
      productId,
      { stockQty: prevQty, stockStatus: prevStatus },
      true
    );
    notify(
      lang === "en"
        ? `Restored stock for "${productName}" (${prevQty}).`
        : `Stok "${productName}" dikembalikan ke ${prevQty}.`
    );
  }

  function handleUseMyGpsPin() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      notify(
        lang === "en"
          ? "GPS is not supported on this browser."
          : "GPS tidak tersedia pada browser ini."
      );
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setProfileForm((p) => ({ ...p, lat, lng }));
        setMapFocusCenter([lat, lng]);
        setLocatingGps(false);
        notify(
          lang === "en"
            ? "Pin moved to your current GPS position. Click Save Location."
            : "Pin dipindahkan ke posisi GPS kamu sekarang. Klik Simpan Lokasi."
        );
      },
      () => {
        setLocatingGps(false);
        notify(
          lang === "en"
            ? "Could not read GPS permission. Tap the map directly to set your pin."
            : "Izin GPS ditolak atau gagal dibaca. Klik peta langsung untuk menaruh pin."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStand || addingProduct) return;
    setAddingProduct(true);
    try {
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
        notify(t("mToastProductAdded"));
      } else {
        notify(data?.error || t("mToastProductAddFail"));
      }
    } catch {
      notify(t("dConnectionError"));
    } finally {
      setAddingProduct(false);
    }
  }

  async function deleteProduct(productId: string) {
    if (!activeStand) return;
    setConfirmDeleteId(null);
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
        notify(t("mToastProductDeleteFail"));
        return;
      }
      notify(t("mToastProductDeleted"));
    } catch {
      setStands(prevStands);
      notify(t("dConnectionError"));
    }
  }

  async function createStand(e: React.FormEvent) {
    e.preventDefault();
    if (creatingStand) return;
    setCreatingStand(true);
    try {
      const chosenZone = zones.find((z) => z.id === newStand.zoneId);
      const res = await fetch("/api/stands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          name: newStand.name,
          description: newStand.description,
          categoryId: newStand.categoryId,
          zoneId: newStand.zoneId,
          ...(chosenZone
            ? { lat: chosenZone.centerLat, lng: chosenZone.centerLng }
            : {}),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowNewStand(false);
        setNewStand({ ...newStand, name: "", description: "" });
        setSelectedCode(data.stand.code);
        selectedCodeRef.current = data.stand.code;
        notify(t("mToastStandCreated", { code: data.stand.code }));
        await loadData();
      } else {
        notify(data.error || t("mToastStandCreateFail"));
      }
    } finally {
      setCreatingStand(false);
    }
  }

  // Helper label zona dengan nama kawasan singkat agar pedagang tidak bingung
  const zoneOptionLabel = (z: MapZone) => {
    const loc = locations.find((l) => l.id === z.locationId);
    return loc ? `${z.code} · ${getLocationMeta(loc).shortName}` : z.code;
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
    STATUS_OPTIONS.find((o) => o.value === statusDraft) ?? STATUS_OPTIONS[0];
  const activeStandRejectionReason = activeStand?.statusNote?.startsWith(
    "[Ditolak Admin]"
  )
    ? activeStand.statusNote.replace(/^\[Ditolak Admin\]\s*/i, "").trim()
    : null;
  const savedPublicNote = activeStandRejectionReason
    ? ""
    : activeStand?.statusNote ?? "";
  const statusDirty =
    Boolean(activeStand) &&
    (statusDraft !== activeStand?.manualStatus ||
      profileForm.statusNote !== savedPublicNote);
  const locationDirty =
    Boolean(activeStand) &&
    (Math.abs(profileForm.lat - (activeStand?.lat ?? 0)) > 1e-6 ||
      Math.abs(profileForm.lng - (activeStand?.lng ?? 0)) > 1e-6 ||
      profileForm.zoneId !== activeStand?.zoneId);

  const disabledScopes: string[] = [];
  if (activeStand?.location?.isActive === false) {
    disabledScopes.push(
      lang === "en"
        ? `area "${activeStand.location.name}"`
        : `kawasan "${activeStand.location.name}"`
    );
  }
  if (activeStand?.zone?.isActive === false) {
    disabledScopes.push(
      lang === "en"
        ? `zone "${activeStand.zone.code}"`
        : `zona "${activeStand.zone.code}"`
    );
  }
  if (activeStand?.category?.isActive === false) {
    disabledScopes.push(
      lang === "en"
        ? `category "${categoryName(activeStand.category.slug, activeStand.category.name)}"`
        : `kategori "${categoryName(activeStand.category.slug, activeStand.category.name)}"`
    );
  }

  const hoursCheck = validateOperatingHours(
    profileForm.openTime,
    profileForm.closeTime
  );

  // Pastikan kategori & zona booth saat ini tetap muncul di dropdown meski sedang dinonaktifkan admin
  const profileCategoryOptions: Array<CategoryOption & { inactive: boolean }> =
    activeStand && !categories.some((c) => c.id === activeStand.categoryId)
      ? [
          ...categories.map((c) => ({ ...c, inactive: false })),
          {
            id: activeStand.category.id,
            name: activeStand.category.name,
            slug: activeStand.category.slug,
            inactive: true,
          },
        ]
      : categories.map((c) => ({ ...c, inactive: false }));

  const profileZoneOptions =
    activeStand && !activeMapZones.some((z) => z.id === activeStand.zoneId)
      ? [
          ...activeMapZones.map((z) => ({
            id: z.id,
            label: zoneOptionLabel(z),
          })),
          {
            id: activeStand.zone.id,
            label: `${activeStand.zone.code} (${lang === "en" ? "Inactive" : "Nonaktif"})`,
          },
        ]
      : activeMapZones.map((z) => ({
          id: z.id,
          label: zoneOptionLabel(z),
        }));

  if (loading) {
    return (
      <Shell>
        <LoadingScreen subtitle={t("mLoading")} />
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
              {t("mPanel")}
            </span>
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
              {t("mHello", { name: user?.name ?? "" })}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {stands.length > 0 && (
              <select
                id="merchant-active-stand"
                name="merchantActiveStand"
                aria-label={lang === "en" ? "Select active booth" : "Pilih booth aktif"}
                value={selectedCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setSelectedCode(code);
                  const found = stands.find((s) => s.code === code);
                  if (found) syncProfileForm(found);
                }}
                className="h-10 pl-4 pr-9 max-w-full rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-extrabold uppercase cursor-pointer"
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
              <Plus className="w-3.5 h-3.5" /> {t("mNewStand")}
            </button>
            <Link
              href="/account"
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-[#17352B] text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors"
            >
              <User className="w-3.5 h-3.5" />{" "}
              {lang === "en" ? "Profile & Password" : "Profil & Password"}
            </Link>
          </div>
        </div>

        {/* Create New Stand Drawer */}
        {showNewStand && (
          <form
            onSubmit={createStand}
            className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] rounded-2xl p-5 editorial-shadow-sm space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-base font-black uppercase">
                {t("mRegisterNewStand")}
              </h2>
              {(() => {
                const chosenZone = zones.find((z) => z.id === newStand.zoneId);
                if (!chosenZone) return null;
                return (
                  <span className="inline-flex items-center self-start sm:self-auto px-3 py-1 rounded-full bg-[#FBF3DF] border border-[#17352B]/25 text-[11px] font-semibold text-[#17352B]">
                    {t("mAutoStandCodeHint", {
                      preview: formatAutoCodePreview(chosenZone.code),
                    })}
                  </span>
                );
              })()}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="m-new-stand-name"
                  className="block text-[10.5px] font-bold uppercase mb-1"
                >
                  {t("mStandName")} *
                </label>
                <input
                  id="m-new-stand-name"
                  name="newStandName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder={t("mBusinessName")}
                  value={newStand.name}
                  onChange={(e) =>
                    setNewStand({ ...newStand, name: e.target.value })
                  }
                  className="w-full h-10 px-3.5 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
                />
              </div>
              <div>
                <label
                  htmlFor="m-new-stand-cat"
                  className="block text-[10.5px] font-bold uppercase mb-1"
                >
                  {t("mCategory")} *
                </label>
                <select
                  id="m-new-stand-cat"
                  name="newStandCategory"
                  value={newStand.categoryId}
                  onChange={(e) =>
                    setNewStand({ ...newStand, categoryId: e.target.value })
                  }
                  className="w-full h-10 pl-3 pr-8 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold cursor-pointer"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {categoryName(c.slug, c.name)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="m-new-stand-zone"
                  className="block text-[10.5px] font-bold uppercase mb-1"
                >
                  {t("mAreaZone")} *
                </label>
                <select
                  id="m-new-stand-zone"
                  name="newStandZone"
                  value={newStand.zoneId}
                  onChange={(e) =>
                    setNewStand({ ...newStand, zoneId: e.target.value })
                  }
                  className="w-full h-10 pl-3 pr-8 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold cursor-pointer"
                >
                  {locations.length > 0
                    ? locations.map((loc) => {
                        const locZones = zones.filter((z) => z.locationId === loc.id);
                        if (locZones.length === 0) return null;
                        return (
                          <optgroup key={loc.id} label={loc.name}>
                            {locZones.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.code} — {z.name}
                              </option>
                            ))}
                          </optgroup>
                        );
                      })
                    : zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {zoneOptionLabel(z)}
                        </option>
                      ))}
                </select>
              </div>
            </div>
            <div>
              <label
                htmlFor="m-new-stand-desc"
                className="block text-[10.5px] font-bold uppercase mb-1"
              >
                {t("mBusinessDesc")} ({lang === "en" ? "Optional" : "Opsional"})
              </label>
              <input
                id="m-new-stand-desc"
                name="newStandDescription"
                type="text"
                maxLength={600}
                placeholder={
                  lang === "en"
                    ? "Short description of your booth & signature items"
                    : "Ceritakan singkat menu andalan atau ciri khas booth-mu"
                }
                value={newStand.description}
                onChange={(e) =>
                  setNewStand({ ...newStand, description: e.target.value })
                }
                className="w-full h-10 px-3.5 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={creatingStand || !newStand.categoryId || !newStand.zoneId}
                className="rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] px-5 py-2 text-xs font-extrabold uppercase cursor-pointer disabled:opacity-60"
              >
                {creatingStand ? t("dSaving") : t("mSaveNewStand")}
              </button>
              <button
                type="button"
                onClick={() => setShowNewStand(false)}
                className="rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] px-4 py-2 text-xs font-bold uppercase cursor-pointer"
              >
                {t("dCancel")}
              </button>
            </div>
          </form>
        )}

        {!activeStand ? (
          <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-10 text-center space-y-3">
            <Store className="w-8 h-8 mx-auto text-[#C7432B]" />
            <p className="text-lg font-black uppercase">
              {t("mNoStand")}
            </p>
            <button
              type="button"
              onClick={() => setShowNewStand(true)}
              className="rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] px-6 py-2.5 text-xs font-extrabold uppercase cursor-pointer"
            >
              {t("mCreateFirstStand")}
            </button>
          </div>
        ) : (
          <>
            {/* Ringkasan Daftar Booth jika memiliki > 1 booth */}
            {stands.length > 1 && (
              <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-black uppercase tracking-wider text-[#17352B]/75">
                    {lang === "en"
                      ? `Your Booths (${stands.length})`
                      : `Ringkasan Booth Kamu (${stands.length})`}
                  </p>
                  {stands.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setShowAllBoothsSummary((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FBF3DF] hover:bg-[#F2A81D] px-3 py-1 text-[10px] font-extrabold uppercase cursor-pointer"
                    >
                      {showAllBoothsSummary ? (
                        <>
                          <ChevronUp className="w-3 h-3" />
                          {lang === "en" ? "Collapse" : "Sembunyikan"}
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3 h-3" />
                          {lang === "en" ? `Show All (${stands.length})` : `Lihat Semua (${stands.length})`}
                        </>
                      )}
                    </button>
                  )}
                </div>
                {(stands.length <= 6 || showAllBoothsSummary) && (
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 ${
                      stands.length > 9 ? "max-h-[300px] overflow-y-auto pr-1" : ""
                    }`}
                  >
                    {stands.map((s) => {
                      const selected = s.code === activeStand.code;
                      return (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => {
                            setSelectedCode(s.code);
                            syncProfileForm(s);
                          }}
                          className={`text-left rounded-xl border-[1.5px] p-3 transition-colors cursor-pointer ${
                            selected
                              ? "bg-[#17352B] text-[#FBF3DF] border-[#17352B]"
                              : "bg-[#FBF3DF] text-[#17352B] border-[#17352B]/40 hover:border-[#17352B]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-black uppercase ${
                                selected ? "text-[#F2A81D]" : "text-[#C7432B]"
                              }`}
                            >
                              {s.code}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase ${
                                s.isVerified
                                  ? "bg-[#dff2e4] text-[#11603f]"
                                  : "bg-[#fff0c2] text-[#7a5600]"
                              }`}
                            >
                              {s.isVerified
                                ? lang === "en"
                                  ? "Approved"
                                  : "Disetujui"
                                : lang === "en"
                                ? "Pending"
                                : "Menunggu"}
                            </span>
                          </div>
                          <p className="text-xs font-extrabold truncate mt-1">
                            {s.name}
                          </p>
                          <p
                            className={`text-[10.5px] truncate ${
                              selected ? "text-[#FBF3DF]/75" : "text-[#17352B]/65"
                            }`}
                          >
                            {s.location?.name ?? "Sunmor UGM"} · {s.ownerName}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Status Persetujuan & Visibilitas Publik (jujur termasuk jika kawasan/zona/kategori sedang nonaktif atau ada catatan penolakan admin) */}
            {activeStand.isVerified ? (
              disabledScopes.length > 0 ? (
                <div
                  role="status"
                  className="rounded-2xl bg-[#fff0c2] text-[#7a5600] border-[1.5px] border-[#d97c06] px-4 py-3 text-xs sm:text-sm font-bold flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {lang === "en"
                      ? `Approved, but temporarily hidden from visitors because ${disabledScopes.join(", ")} is currently disabled by Admin.`
                      : `Booth sudah disetujui, namun sementara disembunyikan dari pengunjung karena ${disabledScopes.join(", ")} sedang dinonaktifkan sementara oleh Admin.`}
                  </span>
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-2xl bg-[#dff2e4] text-[#11603f] border-[1.5px] border-[#17624A]/50 px-4 py-3 text-xs sm:text-sm font-bold flex items-start gap-2.5"
                >
                  <BadgeCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {lang === "en"
                      ? "Admin Approved — This booth is live and visible in the public catalog and zone map."
                      : "Disetujui Admin — Booth ini sudah tampil di katalog dan peta publik untuk pengunjung."}
                  </span>
                </div>
              )
            ) : (
              <div
                role="status"
                className="rounded-2xl bg-[#fff0c2] text-[#7a5600] border-[1.5px] border-[#d97c06] px-4 py-3 text-xs sm:text-sm font-bold space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t("mPendingApproval")}</span>
                </div>
                {activeStandRejectionReason && (
                  <div className="rounded-xl bg-[#f8e2dc] text-[#8d2c19] border border-[#C7432B]/50 px-3 py-2 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>
                        {lang === "en"
                          ? "Admin Review Note:"
                          : "Catatan Peninjauan Admin:"}
                      </strong>{" "}
                      {activeStandRejectionReason}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Quick KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="min-w-0 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
                <span className="text-[10px] font-bold uppercase text-[#17352B]/65">
                  {t("mStandCode")}
                </span>
                <p className="text-xl font-black text-[#C7432B] mt-0.5 truncate">
                  {activeStand.code}
                </p>
              </div>
              <div className="min-w-0 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
                <span className="text-[10px] font-bold uppercase text-[#17352B]/65 flex items-center gap-1">
                  <Eye className="w-3 h-3 shrink-0" /> {t("mPageVisits")}
                </span>
                <p className="text-xl font-black mt-0.5">
                  {activeStand.visitCount}
                </p>
              </div>
              <div className="min-w-0 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-4">
                <span className="text-[10px] font-bold uppercase text-[#17352B]/65 flex items-center gap-1">
                  <Package className="w-3 h-3 shrink-0" /> {t("mActiveProducts")}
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
                  {t("mMapStatus")}
                </span>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <StandStatusBadge status={activeStand.computedStatus.status} />
                  <Link
                    href={`/stands/${activeStand.code}`}
                    className="text-[10px] font-extrabold uppercase underline flex items-center gap-0.5 shrink-0"
                  >
                    {t("mView")} <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>

            {/* DROPDOWN OPERATIONAL STATUS SWITCHER */}
            <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] rounded-2xl editorial-shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black uppercase">
                    {t("mStatusControl")}
                  </h2>
                  <p className="text-xs text-[#17352B]/70">
                    {t("mLastUpdate", {
                      ago: localizeRelativeTime(activeStand.computedStatus.updatedAgo, lang),
                    })}
                  </p>
                </div>
                {savingStatus ? (
                  <span className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-full border border-[#17352B] bg-[#FBF3DF] px-3 py-1 text-[11px] font-extrabold">
                    <Loader2 className="w-3 h-3 animate-spin" /> {t("dSaving")}
                  </span>
                ) : statusDirty ? (
                  <span className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-full border border-[#d97c06] bg-[#fff0c2] text-[#7a5600] px-3 py-1 text-[11px] font-extrabold">
                    <AlertTriangle className="w-3 h-3" />
                    {lang === "en" ? "Unsaved changes" : "Belum disimpan"}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1.5 self-start sm:self-center rounded-full border px-3 py-1 text-[11px] font-extrabold whitespace-nowrap transition-colors duration-200 ${currentStatusMeta.pillClass}`}
                  >
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    {lang === "en" ? "Saved" : "Tersimpan"} · {t(currentStatusMeta.labelKey)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                <div className="md:col-span-4 min-w-0">
                  <label htmlFor="merchant-status-select" className="sr-only">
                    {t("mOperatingStatus")}
                  </label>
                  <select
                    id="merchant-status-select"
                    name="merchantStatusSelect"
                    value={statusDraft}
                    onChange={(e) => setStatusDraft(e.target.value)}
                    className="w-full h-11 pl-4 pr-9 rounded-full border-2 border-[#17352B] bg-[#FBF3DF] text-xs font-extrabold text-[#17352B] cursor-pointer focus:outline-none focus:border-[#17624A]"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(opt.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-8 flex flex-col sm:flex-row gap-2 min-w-0">
                  <input
                    id="merchant-status-note"
                    name="merchantStatusNote"
                    type="text"
                    aria-label={t("mNotePlaceholder")}
                    value={profileForm.statusNote}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, statusNote: e.target.value })
                    }
                    placeholder={t("mNotePlaceholder")}
                    className="w-full sm:flex-1 min-w-0 h-11 min-h-[44px] px-4 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => updateStandStatus(statusDraft)}
                    disabled={savingStatus || !statusDirty}
                    className={`inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-full border-[1.5px] border-[#17352B] text-xs font-extrabold uppercase cursor-pointer transition-all duration-150 active:scale-95 whitespace-nowrap disabled:opacity-55 ${
                      statusDirty
                        ? "bg-[#17624A] text-[#FFFDF7] hover:bg-[#17352B]"
                        : "bg-[#17352B] text-[#FBF3DF]"
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" />
                    {lang === "en" ? "Save Status" : "Simpan Status"}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#17352B]/15 bg-[#FBF3DF]/65 px-3.5 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                <span className="font-semibold text-[#17352B]/80">
                  {lang === "en" ? "Selected status:" : "Pilihanmu:"}{" "}
                  <strong className="text-[#17352B]">
                    {t(currentStatusMeta.labelKey)}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#17352B]/80">
                  {lang === "en" ? "Public map now:" : "Tampil di peta sekarang:"}
                  <StandStatusBadge status={activeStand.computedStatus.status} compact />
                </span>
              </div>

              {activeStand.manualStatus === "OPEN" &&
                !activeStand.computedStatus.isOpenNow && (
                  <div className="rounded-xl border border-[#D97C06]/50 bg-[#FFF0C2]/70 px-3.5 py-2.5 text-xs font-semibold text-[#7A5600] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {t("mOpenOutsideSchedule", {
                        status: t("mStatusOpen"),
                        shown:
                          activeStand.computedStatus.status === "NOT_OPEN_YET"
                            ? t("statusNotYet")
                            : t("statusClosed"),
                        schedule: localizeSchedule(
                          activeStand.computedStatus.scheduleSummary,
                          lang
                        ),
                      })}
                    </span>
                    <a
                      href="#m-profile-hours"
                      className="underline font-extrabold text-[#17352B] shrink-0"
                    >
                      {lang === "en" ? "Edit hours below ↓" : "Atur jam buka di bawah ↓"}
                    </a>
                  </div>
                )}
            </div>

            {/* PRODUCTS & STOCK MANAGEMENT */}
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black uppercase">
                    {t("mProductsStock", { n: activeStand.products.length })}
                  </h2>
                  <p className="text-xs text-[#17352B]/70">
                    {t("mProductsStockDesc")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewProduct((v) => {
                      const next = !v;
                      if (next && activeStand) {
                        const fallbackDistinct =
                          activeStand.image === "/images/snacks-jajanan.jpg"
                            ? "/images/dimsum-mentai.jpg"
                            : "/images/snacks-jajanan.jpg";
                        setNewProd((prev) => ({
                          ...prev,
                          image:
                            prev.image === activeStand.image
                              ? fallbackDistinct
                              : prev.image,
                        }));
                      }
                      return next;
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] px-4 py-2 text-xs font-extrabold uppercase cursor-pointer self-start"
                >
                  <Plus className="w-3.5 h-3.5" /> {t("mAddProduct")}
                </button>
              </div>

              {stockUndo && (
                <div
                  role="status"
                  className="rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#17352B]"
                >
                  <span>
                    {lang === "en"
                      ? `Updated stock for "${stockUndo.productName}".`
                      : `Stok "${stockUndo.productName}" baru diubah.`}
                  </span>
                  <button
                    type="button"
                    onClick={handleUndoStock}
                    className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#F2A81D] px-3 py-1 text-[11px] font-black uppercase cursor-pointer hover:bg-[#FFFDF7]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {lang === "en" ? "Undo" : "Urungkan"}
                  </button>
                </div>
              )}

              {showNewProduct && (
                <form
                  onSubmit={addProduct}
                  className="rounded-2xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <span className="text-xs font-black uppercase text-[#17352B]">
                      {t("mAddProduct")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNewProduct(false)}
                      aria-label={t("dCancel")}
                      className="p-1 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#17352B] hover:text-[#FFFDF7] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pb-2 border-b border-[#17352B]/15">
                    <div className="relative w-14 h-14 rounded-xl border-[1.5px] border-[#17352B] overflow-hidden bg-[#FFFDF7] shrink-0">
                      <Image
                        src={safeImageSrc(newProd.image)}
                        alt={newProd.name || t("mProductPhoto")}
                        fill
                        sizes="56px"
                        unoptimized={isDataImageUrl(safeImageSrc(newProd.image))}
                        className="object-cover"
                      />
                    </div>
                    <div className="space-y-1">
                      <input
                        ref={newProdPhotoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          handlePhotoPick(
                            file,
                            (dataUrl) => setNewProd((p) => ({ ...p, image: dataUrl })),
                            setUploadingNewProdPhoto
                          );
                        }}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        disabled={uploadingNewProdPhoto}
                        onClick={() => newProdPhotoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] px-3.5 py-1.5 text-[11px] font-extrabold uppercase cursor-pointer disabled:opacity-60"
                      >
                        {uploadingNewProdPhoto ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        {uploadingNewProdPhoto ? t("mUploadingPhoto") : t("mUploadPhoto")}
                      </button>
                      <p className="text-[11px] text-[#17352B]/65">
                        {t("mPhotoHint")}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                    <div>
                      <label htmlFor="m-new-prod-name" className="block text-[10px] font-bold uppercase mb-1">
                        {t("mProductName")}
                      </label>
                      <input
                        id="m-new-prod-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={newProd.name}
                        onChange={(e) =>
                          setNewProd({ ...newProd, name: e.target.value })
                        }
                        className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label htmlFor="m-new-prod-price" className="block text-[10px] font-bold uppercase mb-1">
                        {t("mPriceIdr")}
                      </label>
                      <input
                        id="m-new-prod-price"
                        type="number"
                        required
                        min={0}
                        max={50000000}
                        value={newProd.price}
                        onChange={(e) =>
                          setNewProd({ ...newProd, price: Number(e.target.value) })
                        }
                        className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label htmlFor="m-new-prod-stock" className="block text-[10px] font-bold uppercase mb-1">
                        {t("mInitialStock")}
                      </label>
                      <input
                        id="m-new-prod-stock"
                        type="number"
                        required
                        min={0}
                        max={10000}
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
                      <label htmlFor="m-new-prod-desc" className="block text-[10px] font-bold uppercase mb-1">
                        {t("mShortDesc")}
                      </label>
                      <input
                        id="m-new-prod-desc"
                        type="text"
                        maxLength={300}
                        value={newProd.description}
                        onChange={(e) =>
                          setNewProd({ ...newProd, description: e.target.value })
                        }
                        className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-medium"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={addingProduct || uploadingNewProdPhoto}
                        className="flex-1 h-9 px-3 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] text-xs font-extrabold uppercase cursor-pointer disabled:opacity-60"
                      >
                        {addingProduct ? t("dSaving") : t("mSaveProduct")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNewProduct(false)}
                        className="h-9 px-3.5 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-bold uppercase cursor-pointer hover:bg-[#F2A81D]"
                      >
                        {t("dCancel")}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeStand.products.map((prod) => {
                  const isEditingThis = editingProductId === prod.id;
                  const prodImg = safeImageSrc(prod.image);
                  const editImg = safeImageSrc(editProdForm.image);
                  return (
                    <div
                      key={prod.id}
                      className="rounded-2xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-4 flex flex-col justify-between gap-3"
                    >
                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => saveProductEdit(e, prod.id)}
                          className="space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black uppercase tracking-wider text-[#C7432B]">
                              {t("mEditProductTitle")}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingProductId(null)}
                              aria-label={t("dCancel")}
                              className="p-1 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#17352B] hover:text-[#FFFDF7] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="relative w-16 h-16 rounded-xl border-[1.5px] border-[#17352B] overflow-hidden bg-[#FFFDF7] shrink-0">
                              <Image
                                src={editImg}
                                alt={editProdForm.name || prod.name}
                                fill
                                sizes="64px"
                                unoptimized={isDataImageUrl(editImg)}
                                className="object-cover"
                              />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <input
                                ref={editProdPhotoInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  handlePhotoPick(
                                    file,
                                    (dataUrl) =>
                                      setEditProdForm((prev) => ({
                                        ...prev,
                                        image: dataUrl,
                                      })),
                                    setUploadingEditProdPhoto
                                  );
                                }}
                                className="sr-only"
                              />
                              <button
                                type="button"
                                disabled={uploadingEditProdPhoto}
                                onClick={() => editProdPhotoInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] px-3 py-1.5 text-[11px] font-extrabold uppercase cursor-pointer disabled:opacity-60"
                              >
                                {uploadingEditProdPhoto ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Camera className="w-3.5 h-3.5" />
                                )}
                                {uploadingEditProdPhoto
                                  ? t("mUploadingPhoto")
                                  : t("mChangePhoto")}
                              </button>
                              <p className="text-[10px] text-[#17352B]/65">
                                {t("mPhotoHint")}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label
                                htmlFor={`edit-prod-name-${prod.id}`}
                                className="block text-[10px] font-bold uppercase mb-1"
                              >
                                {t("mProductName")}
                              </label>
                              <input
                                id={`edit-prod-name-${prod.id}`}
                                type="text"
                                required
                                minLength={2}
                                maxLength={80}
                                value={editProdForm.name}
                                onChange={(e) =>
                                  setEditProdForm((p) => ({
                                    ...p,
                                    name: e.target.value,
                                  }))
                                }
                                className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`edit-prod-price-${prod.id}`}
                                className="block text-[10px] font-bold uppercase mb-1"
                              >
                                {t("mPriceIdr")}
                              </label>
                              <input
                                id={`edit-prod-price-${prod.id}`}
                                type="number"
                                required
                                min={0}
                                max={50000000}
                                value={editProdForm.price}
                                onChange={(e) =>
                                  setEditProdForm((p) => ({
                                    ...p,
                                    price: Number(e.target.value),
                                  }))
                                }
                                className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-bold"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-prod-desc-${prod.id}`}
                              className="block text-[10px] font-bold uppercase mb-1"
                            >
                              {t("mShortDesc")}
                            </label>
                            <input
                              id={`edit-prod-desc-${prod.id}`}
                              type="text"
                              maxLength={300}
                              value={editProdForm.description}
                              onChange={(e) =>
                                setEditProdForm((p) => ({
                                  ...p,
                                  description: e.target.value,
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-medium"
                            />
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="submit"
                              disabled={savingEditProd || uploadingEditProdPhoto}
                              className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#17624A] text-[#FFFDF7] px-4 py-1.5 text-[11px] font-extrabold uppercase cursor-pointer hover:bg-[#17352B] disabled:opacity-60"
                            >
                              <Save className="w-3.5 h-3.5" />
                              {savingEditProd ? t("dSaving") : t("dSave")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingProductId(null)}
                              className="rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] px-3.5 py-1.5 text-[11px] font-bold uppercase cursor-pointer"
                            >
                              {t("dCancel")}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-[1.5px] border-[#17352B] overflow-hidden bg-[#FFFDF7] shrink-0">
                                <Image
                                  src={prodImg}
                                  alt={prod.name}
                                  fill
                                  sizes="64px"
                                  unoptimized={isDataImageUrl(prodImg)}
                                  className="object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-black uppercase leading-snug">
                                  {prod.name}
                                </h3>
                                <p className="text-xs font-bold text-[#C7432B]">
                                  {formatIDR(prod.price)}
                                </p>
                                {prod.description && (
                                  <p className="text-[11px] text-[#17352B]/75 mt-0.5 line-clamp-2">
                                    {prod.description}
                                  </p>
                                )}
                              </div>
                            </div>
                            <StockStatusBadge
                              status={prod.stockStatus}
                              qty={prod.stockQty}
                            />
                          </div>

                          <div className="pt-2 border-t border-[#17352B]/20 flex flex-wrap items-center justify-between gap-2">
                            {confirmDeleteId === prod.id ? (
                              <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f8e2dc] border border-[#C7432B]/50 px-3 py-2 text-xs font-bold text-[#8d2c19]">
                                <span>
                                  {lang === "en"
                                    ? `Delete "${prod.name}"?`
                                    : `Hapus "${prod.name}" dari menu?`}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => deleteProduct(prod.id)}
                                    className="rounded-full border border-[#17352B] bg-[#C7432B] text-white px-3 py-1 text-[11px] font-extrabold uppercase cursor-pointer"
                                  >
                                    {lang === "en" ? "Delete" : "Ya, Hapus"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-full border border-[#17352B] bg-[#FFFDF7] text-[#17352B] px-3 py-1 text-[11px] font-bold uppercase cursor-pointer"
                                  >
                                    {t("dCancel")}
                                  </button>
                                </div>
                              </div>
                            ) : confirmSoldOutId === prod.id ? (
                              <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fff0c2] border border-[#d97c06]/60 px-3 py-2 text-xs font-bold text-[#7a5600]">
                                <span>
                                  {lang === "en"
                                    ? `Mark "${prod.name}" as sold out (stock 0)?`
                                    : `Tandai "${prod.name}" habis (stok 0)?`}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmSoldOutId(null);
                                      adjustProductStock(prod.id, {
                                        stockQty: 0,
                                        stockStatus: "SOLD_OUT",
                                      });
                                    }}
                                    className="rounded-full border border-[#17352B] bg-[#C7432B] text-white px-3 py-1 text-[11px] font-extrabold uppercase cursor-pointer"
                                  >
                                    {lang === "en" ? "Yes, Sold Out" : "Ya, Habis"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmSoldOutId(null)}
                                    className="rounded-full border border-[#17352B] bg-[#FFFDF7] text-[#17352B] px-3 py-1 text-[11px] font-bold uppercase cursor-pointer"
                                  >
                                    {t("dCancel")}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={prod.stockQty <= 0}
                                    aria-label={`Kurangi stok ${prod.name}`}
                                    onClick={() =>
                                      adjustProductStock(prod.id, {
                                        stockQty: Math.max(0, prod.stockQty - 1),
                                      })
                                    }
                                    className="min-w-[34px] h-9 px-2 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Tambah 1 stok ${prod.name}`}
                                    onClick={() =>
                                      adjustProductStock(prod.id, {
                                        stockQty: prod.stockQty + 1,
                                      })
                                    }
                                    className="min-w-[34px] h-9 px-2 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-xs font-black cursor-pointer"
                                  >
                                    +1
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Tambah 5 stok ${prod.name}`}
                                    onClick={() =>
                                      adjustProductStock(prod.id, {
                                        stockQty: prod.stockQty + 5,
                                      })
                                    }
                                    className="px-2.5 h-9 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-[11px] font-black cursor-pointer"
                                  >
                                    +5
                                  </button>
                                  <button
                                    type="button"
                                    disabled={prod.stockStatus === "SOLD_OUT"}
                                    aria-label={`Tandai habis ${prod.name}`}
                                    onClick={() => {
                                      setConfirmDeleteId(null);
                                      setConfirmSoldOutId(prod.id);
                                    }}
                                    className="px-3 h-9 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] text-[11px] font-extrabold uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                  >
                                    {t("mSoldOutBtn")}
                                  </button>
                                </div>

                                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#17352B]/65">
                                  <span>
                                    {localizeRelativeTime(
                                      formatRelativeTime(prod.stockUpdatedAt),
                                      lang
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => startEditProduct(prod)}
                                    title={t("mEditProduct")}
                                    aria-label={`${t("mEditProduct")} ${prod.name}`}
                                    className="p-2 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] text-[#17352B] cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmSoldOutId(null);
                                      setConfirmDeleteId(prod.id);
                                    }}
                                    title={t("mDeleteProduct")}
                                    aria-label={`${t("mDeleteProduct")} ${prod.name}`}
                                    className="p-2 rounded-full border border-[#17352B] bg-[#FFFDF7] hover:bg-[#C7432B] hover:text-[#FFFDF7] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* STAND PROFILE, HOURS & MAP PIN PICKER */}
            <form
              id="m-profile-hours"
              onSubmit={saveProfile}
              className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 scroll-mt-20"
            >
              <div className="min-w-0 lg:col-span-6 space-y-4">
                <h2 className="text-lg font-black uppercase">
                  {t("mProfileHours")}
                </h2>

                {/* Foto Booth / Stand Upload */}
                <div className="rounded-2xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] p-3.5 flex flex-wrap items-center gap-4">
                  <div className="relative w-24 h-20 rounded-xl border-[1.5px] border-[#17352B] overflow-hidden bg-[#FFFDF7] shrink-0">
                    <Image
                      src={safeImageSrc(profileForm.image)}
                      alt={profileForm.name || activeStand.name}
                      fill
                      sizes="96px"
                      unoptimized={isDataImageUrl(safeImageSrc(profileForm.image))}
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-xs font-black uppercase text-[#17352B]">
                      {t("mStandPhoto")}
                    </p>
                    <input
                      ref={standPhotoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        handlePhotoPick(
                          file,
                          (dataUrl) =>
                            setProfileForm((p) => ({ ...p, image: dataUrl })),
                          setUploadingStandPhoto
                        );
                      }}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={uploadingStandPhoto}
                      onClick={() => standPhotoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] hover:bg-[#F2A81D] px-3.5 py-1.5 text-[11px] font-extrabold uppercase cursor-pointer disabled:opacity-60"
                    >
                      {uploadingStandPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      {uploadingStandPhoto ? t("mUploadingPhoto") : t("mChangePhoto")}
                    </button>
                    <p className="text-[11px] text-[#17352B]/65">
                      {t("mPhotoHint")}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="m-stand-name" className="block text-[11px] font-bold uppercase mb-1">
                      {t("mStandName")}
                    </label>
                    <input
                      id="m-stand-name"
                      type="text"
                      minLength={2}
                      maxLength={80}
                      value={profileForm.name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, name: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-owner-name" className="block text-[11px] font-bold uppercase mb-1">
                      {t("mOwnerName")}
                    </label>
                    <input
                      id="m-owner-name"
                      type="text"
                      minLength={2}
                      maxLength={80}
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
                  <label htmlFor="m-business-desc" className="block text-[11px] font-bold uppercase mb-1">
                    {t("mBusinessDesc")}
                  </label>
                  <textarea
                    id="m-business-desc"
                    rows={3}
                    maxLength={600}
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

                {/* Pemilih Hari Buka Terstruktur (Anti input bebas / ngawur) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-[11px] font-bold uppercase">
                      {t("mOpenDays")}
                    </span>
                    <button
                      type="button"
                      onClick={selectEveryDay}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase cursor-pointer transition-colors ${
                        selectedDayIndices.length === 7
                          ? "bg-[#17624A] text-[#FFFDF7] border-[#17352B]"
                          : "bg-[#FBF3DF] text-[#17352B] border-[#17352B]/40 hover:border-[#17352B]"
                      }`}
                    >
                      {t("mEveryDay")}
                    </button>
                  </div>
                  <div
                    role="group"
                    aria-label={t("mOpenDays")}
                    className="grid grid-cols-7 gap-1.5"
                  >
                    {WEEKDAY_OPTIONS.map((day) => {
                      const active = selectedDayIndices.includes(day.index);
                      return (
                        <button
                          key={day.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleOpenDay(day.index)}
                          className={`h-9 rounded-xl border-[1.5px] text-[11px] font-extrabold transition-colors cursor-pointer ${
                            active
                              ? "bg-[#17352B] text-[#FFFDF7] border-[#17352B]"
                              : "bg-[#FBF3DF] text-[#17352B]/75 border-[#17352B]/30 hover:border-[#17352B]"
                          }`}
                        >
                          {lang === "en" ? day.enShort : day.idShort}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Time24Select
                      id="m-open-time"
                      label={t("mOpenTime")}
                      value={profileForm.openTime}
                      onChange={(next) =>
                        setProfileForm({ ...profileForm, openTime: next })
                      }
                    />
                    <Time24Select
                      id="m-close-time"
                      label={t("mCloseTime")}
                      value={profileForm.closeTime}
                      onChange={(next) =>
                        setProfileForm({ ...profileForm, closeTime: next })
                      }
                    />
                  </div>
                  {!hoursCheck.valid && (
                    <p className="text-[11px] font-bold text-[#C7432B]">
                      {hoursCheck.error}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="m-category" className="block text-[11px] font-bold uppercase mb-1">
                      {t("mCategory")}
                    </label>
                    <select
                      id="m-category"
                      name="merchantCategory"
                      value={profileForm.categoryId}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          categoryId: e.target.value,
                        })
                      }
                      className="w-full h-10 pl-3 pr-8 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold cursor-pointer"
                    >
                      {profileCategoryOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {categoryName(c.slug, c.name)}
                          {c.inactive
                            ? ` (${lang === "en" ? "Inactive" : "Nonaktif"})`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="m-area-zone" className="block text-[11px] font-bold uppercase mb-1">
                      {t("mAreaZone")}
                    </label>
                    <select
                      id="m-area-zone"
                      name="merchantAreaZone"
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
                        if (nextZone) {
                          setMapFocusCenter([nextZone.centerLat, nextZone.centerLng]);
                        }
                      }}
                      className="w-full h-10 pl-3 pr-8 rounded-xl border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-bold cursor-pointer"
                    >
                      {profileZoneOptions.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile || !hoursCheck.valid}
                  className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-[1.5px] border-[#17352B] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B] cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />{" "}
                  {savingProfile ? t("dSaving") : t("mSaveStandChanges")}
                </button>
              </div>

              <div className="min-w-0 lg:col-span-6 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <h3 className="text-sm font-black uppercase flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#C7432B]" /> {t("mStandLocation")}
                  </h3>
                  {locationDirty ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#d97c06] bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[10.5px] font-extrabold">
                      <AlertTriangle className="w-3 h-3" />
                      {lang === "en" ? "Pin moved (unsaved)" : "Titik berubah (belum disimpan)"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#17624A]/50 bg-[#dff2e4] text-[#11603f] px-2.5 py-0.5 text-[10.5px] font-extrabold">
                      <CheckCircle2 className="w-3 h-3" />
                      {lang === "en" ? "Location saved" : "Lokasi tersimpan"}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#17352B]/70">
                    {t("mClickMapPin")}
                  </p>
                  <button
                    type="button"
                    disabled={locatingGps}
                    onClick={handleUseMyGpsPin}
                    className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FBF3DF] hover:bg-[#F2A81D] px-3 py-1 text-[10.5px] font-extrabold uppercase cursor-pointer disabled:opacity-60"
                  >
                    {locatingGps ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3 h-3 text-[#C7432B]" />
                    )}
                    {lang === "en" ? "Use My GPS" : "Gunakan GPS Saya"}
                  </button>
                </div>
                <div className="relative isolate z-0 h-[300px] rounded-2xl border-[1.5px] border-[#17352B] overflow-hidden">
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
                    disableMobileCenterOffset={true}
                    onMapClick={(lat, lng) =>
                      setProfileForm((p) => ({ ...p, lat, lng }))
                    }
                    centerOverride={mapFocusCenter}
                    zoom={17}
                  />
                </div>
                <div className="rounded-xl bg-[#FBF3DF] border-[1.5px] border-[#17352B]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-bold text-[#17352B]">
                    Lat {profileForm.lat.toFixed(6)}, Lng {profileForm.lng.toFixed(6)}
                  </span>
                  {locationDirty && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setProfileForm((p) => ({
                            ...p,
                            lat: activeStand.lat,
                            lng: activeStand.lng,
                            zoneId: activeStand.zoneId,
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FFFDF7] px-3 py-1 text-[10.5px] font-bold uppercase cursor-pointer hover:bg-[#F2A81D]"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {lang === "en" ? "Undo Move" : "Undo Posisi"}
                      </button>
                      <button
                        type="button"
                        onClick={saveLocationOnly}
                        disabled={savingLocation}
                        className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#17624A] text-[#FFFDF7] px-3.5 py-1 text-[10.5px] font-extrabold uppercase cursor-pointer hover:bg-[#17352B] disabled:opacity-60"
                      >
                        <Save className="w-3 h-3" />
                        {savingLocation
                          ? t("dSaving")
                          : lang === "en"
                          ? "Save Location"
                          : "Simpan Lokasi"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </form>
          </>
        )}
      </section>
    </Shell>
  );
}

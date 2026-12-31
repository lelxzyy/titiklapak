import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
import { distanceMeters, type LatLng } from "@/lib/sunmor-graph";
import { isValidCoord } from "@/lib/validators";

export interface BudgetSingleItem {
  id: string;
  standCode: string;
  standName: string;
  zoneCode: string;
  locationName: string;
  locationSlug: string;
  categorySlug: string;
  categoryName: string;
  productId: string;
  productName: string;
  price: number;
  remaining: number;
  distanceMeters?: number | null;
  image: string;
  stockStatus: string;
  isSample: boolean;
}

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const rawBudget = Number(searchParams.get("budget") ?? 20000);
    const budget = Number.isFinite(rawBudget)
      ? Math.min(10_000_000, Math.max(0, Math.round(rawBudget)))
      : 20000;
    const locationSlug = (searchParams.get("location") ?? "all")
      .trim()
      .toLowerCase();
    const mode = (searchParams.get("mode") ?? "combo").trim().toLowerCase();
    const userLat = searchParams.get("lat") ? Number(searchParams.get("lat")) : null;
    const userLng = searchParams.get("lng") ? Number(searchParams.get("lng")) : null;
    const userLoc: LatLng | null =
      userLat !== null &&
      userLng !== null &&
      isValidCoord(userLat, userLng)
        ? [userLat, userLng]
        : null;

    const stands = await prisma.stand.findMany({
      where: {
        isVerified: true,
        ...(locationSlug && locationSlug !== "all"
          ? { location: { slug: locationSlug } }
          : {}),
      },
      include: {
        category: true,
        zone: true,
        location: true,
        products: true,
      },
    });

    const openStands = stands.filter(
      (s) =>
        isLocationActive(s.location) &&
        isZoneActive(s.zone) &&
        isCategoryActive(s.category) &&
        computeStandStatus(s).isOpenNow
    );

    const allItems: BudgetSingleItem[] = [];
    const foodItems: BudgetSingleItem[] = [];
    const drinkItems: BudgetSingleItem[] = [];

    for (const s of openStands) {
      const cat = s.category.slug;
      const availableProducts = s.products.filter(
        (p) => p.stockStatus !== "SOLD_OUT" && p.price <= budget
      );

      for (const p of availableProducts) {
        const entry: BudgetSingleItem = {
          id: p.id,
          standCode: s.code,
          standName: s.name,
          zoneCode: s.zone.code,
          locationName: s.location?.name ?? "Sunmor Jogja",
          locationSlug: s.location?.slug ?? "sunmor-ugm",
          categorySlug: cat,
          categoryName: s.category.name,
          productId: p.id,
          productName: p.name,
          price: p.price,
          remaining: budget - p.price,
          distanceMeters: userLoc
            ? Math.round(distanceMeters(userLoc, [s.lat, s.lng]))
            : null,
          image: p.image,
          stockStatus: p.stockStatus,
          isSample: Boolean(s.isSample),
        };
        allItems.push(entry);
        if (cat === "food" || cat === "snacks") {
          foodItems.push(entry);
        } else if (cat === "drinks") {
          drinkItems.push(entry);
        }
      }
    }

    if (mode !== "combo") {
      const filteredItems = allItems.filter((item) => {
        if (mode === "all") return true;
        if (mode === "food") {
          return item.categorySlug === "food" || item.categorySlug === "snacks";
        }
        return item.categorySlug === mode;
      });

      filteredItems.sort((a, b) => {
        if (userLoc && a.distanceMeters !== null && b.distanceMeters !== null) {
          return (a.distanceMeters ?? 99999) - (b.distanceMeters ?? 99999);
        }
        return b.price - a.price;
      });

      return NextResponse.json({
        budget,
        mode,
        openBoothCount: openStands.length,
        combos: [],
        items: filteredItems.slice(0, 9),
      });
    }

    const combos: Array<{
      id: string;
      food: BudgetSingleItem;
      drink: BudgetSingleItem;
      totalPrice: number;
      remaining: number;
      sameZone: boolean;
    }> = [];

    for (const f of foodItems) {
      for (const d of drinkItems) {
        // Pastikan paket Makanan + Minuman selalu berada di kawasan Sunmor yang sama
        if (f.locationSlug !== d.locationSlug) continue;
        const total = f.price + d.price;
        if (total <= budget) {
          combos.push({
            id: `${f.productId}-${d.productId}`,
            food: f,
            drink: d,
            totalPrice: total,
            remaining: budget - total,
            sameZone: f.zoneCode === d.zoneCode,
          });
        }
      }
    }

    combos.sort((a, b) => {
      if (userLoc) {
        const distA =
          (a.food.distanceMeters ?? 0) + (a.drink.distanceMeters ?? 0);
        const distB =
          (b.food.distanceMeters ?? 0) + (b.drink.distanceMeters ?? 0);
        if (distA !== distB) return distA - distB;
      }
      if (a.sameZone !== b.sameZone) return a.sameZone ? -1 : 1;
      return b.totalPrice - a.totalPrice;
    });

    const seenPairs = new Set<string>();
    const diverseCombos = [];
    for (const c of combos) {
      const key = `${c.food.standCode}-${c.drink.standCode}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      diverseCombos.push(c);
      if (diverseCombos.length >= 9) break;
    }

    return NextResponse.json({
      budget,
      mode,
      openBoothCount: openStands.length,
      combos: diverseCombos,
      items: [],
    });
  } catch (err) {
    console.error("GET /api/budget-hunter error:", err);
    return NextResponse.json(
      { error: "Failed to generate budget combos." },
      { status: 500 }
    );
  }
}

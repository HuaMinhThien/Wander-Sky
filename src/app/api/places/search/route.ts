import { NextResponse } from "next/server";
import type { PlaceSearchResult } from "@/types/trip";

type SearchCategory = "all" | "restaurant" | "cafe" | "hotel" | "attraction";

interface GeoapifyAutocompleteFeature {
  properties?: {
    place_id?: string;
    name?: string;
    address_line1?: string;
    address_line2?: string;
    formatted?: string;
    lat?: number;
    lon?: number;
    category?: string;
    result_type?: string;
  };
}

interface GeoapifyPlacesFeature {
  properties?: {
    place_id?: string;
    name?: string;
    formatted?: string;
    lat?: number;
    lon?: number;
    categories?: string[];
  };
}

const CATEGORY_MAP: Record<Exclude<SearchCategory, "all">, string> = {
  restaurant: "catering.restaurant,catering.fast_food",
  cafe: "catering.cafe",
  hotel: "accommodation.hotel,accommodation.guest_house,accommodation.hostel",
  attraction: "entertainment,tourism.attraction,tourism.sights,leisure.park",
};

const INDOOR_CATEGORIES = new Set(["restaurant", "cafe", "fast_food", "hotel", "museum", "cinema"]);

// Lightweight server-side TTL cache to speed up repeated searches & protect quota
const serverSearchCache = new Map<string, { expiresAt: number; places: PlaceSearchResult[] }>();
const CACHE_TTL_MS = 5 * 60_000;

function getServerCached(key: string): PlaceSearchResult[] | null {
  const entry = serverSearchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    serverSearchCache.delete(key);
    return null;
  }
  return entry.places;
}

function setServerCached(key: string, places: PlaceSearchResult[]) {
  if (serverSearchCache.size > 200) {
    const firstKey = serverSearchCache.keys().next().value;
    if (firstKey) serverSearchCache.delete(firstKey);
  }
  serverSearchCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, places });
}

function mapCategoryFromStrings(raw: string[] = [], fallbackCat: SearchCategory): {
  category: string;
  spaceType: "indoor" | "outdoor";
} {
  const joined = raw.join(",").toLowerCase();
  if (joined.includes("cafe")) return { category: "cafe", spaceType: "indoor" };
  if (joined.includes("fast_food")) return { category: "fast_food", spaceType: "indoor" };
  if (joined.includes("restaurant") || joined.includes("catering")) {
    return { category: "restaurant", spaceType: "indoor" };
  }
  if (joined.includes("hotel") || joined.includes("accommodation")) {
    return { category: "hotel", spaceType: "indoor" };
  }
  if (joined.includes("museum")) return { category: "museum", spaceType: "indoor" };
  if (joined.includes("cinema")) return { category: "cinema", spaceType: "indoor" };
  if (joined.includes("park")) return { category: "park", spaceType: "outdoor" };
  if (fallbackCat !== "all") {
    return {
      category: fallbackCat,
      spaceType: INDOOR_CATEGORIES.has(fallbackCat) ? "indoor" : "outdoor",
    };
  }
  return { category: "attraction", spaceType: "outdoor" };
}

export async function GET(req: Request) {
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ places: [], source: "none", missingKey: true });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 120);
  const rawCat = (searchParams.get("category") ?? "all") as SearchCategory;
  const category: SearchCategory =
    rawCat === "restaurant" || rawCat === "cafe" || rawCat === "hotel" || rawCat === "attraction"
      ? rawCat
      : "all";

  const rawLat = searchParams.get("lat");
  const rawLon = searchParams.get("lon");
  const latNum = rawLat !== null && rawLat.trim() !== "" ? Number(rawLat) : NaN;
  const lonNum = rawLon !== null && rawLon.trim() !== "" ? Number(rawLon) : NaN;
  const hasBias =
    Number.isFinite(latNum) &&
    Number.isFinite(lonNum) &&
    Math.abs(latNum) <= 90 &&
    Math.abs(lonNum) <= 180;

  if (!q && category === "all") {
    return NextResponse.json({ places: [], source: "geoapify" });
  }

  const cacheKey = `${category}|${q.toLowerCase()}|${hasBias ? `${latNum.toFixed(2)},${lonNum.toFixed(2)}` : ""}`;
  const cached = getServerCached(cacheKey);
  if (cached) {
    return NextResponse.json({ places: cached, source: "geoapify-cache" });
  }

  try {
    const results: PlaceSearchResult[] = [];

    if (category !== "all") {
      // Category tag search (optionally filtered by place name) via Geoapify Places v2
      const centerLat = hasBias ? latNum : 21.0285;
      const centerLon = hasBias ? lonNum : 105.8542;
      const params = new URLSearchParams({
        categories: CATEGORY_MAP[category],
        filter: `circle:${centerLon.toFixed(5)},${centerLat.toFixed(5)},5000`,
        limit: "10",
        apiKey,
      });
      if (q) params.set("name", q);

      const res = await fetch(`https://api.geoapify.com/v2/places?${params.toString()}`, {
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data = (await res.json()) as { features?: GeoapifyPlacesFeature[] };
        for (const feat of data.features ?? []) {
          const p = feat.properties;
          const name = p?.name?.trim();
          if (!name || !p?.place_id || typeof p.lat !== "number" || typeof p.lon !== "number") {
            continue;
          }
          const mapped = mapCategoryFromStrings(p.categories, category);
          const cleanAddress = p.formatted?.startsWith(`${name}, `)
            ? p.formatted.slice(name.length + 2)
            : p.formatted || name;
          results.push({
            id: `geoapify-${p.place_id}`,
            name,
            displayName: cleanAddress,
            lat: p.lat,
            lon: p.lon,
            spaceType: mapped.spaceType,
            category: mapped.category,
          });
        }
      }
    } else {
      // Free-text name / address search via Geoapify Geocode Autocomplete
      const params = new URLSearchParams({
        text: q,
        lang: "vi",
        limit: "8",
        apiKey,
      });
      if (hasBias) {
        params.set("bias", `proximity:${lonNum.toFixed(5)},${latNum.toFixed(5)}`);
      }
      const res = await fetch(
        `https://api.geoapify.com/v1/geocode/autocomplete?${params.toString()}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (res.ok) {
        const data = (await res.json()) as { features?: GeoapifyAutocompleteFeature[] };
        for (const feat of data.features ?? []) {
          const p = feat.properties;
          if (!p?.place_id || typeof p.lat !== "number" || typeof p.lon !== "number") continue;
          const name = (p.name || p.address_line1 || p.formatted || "").trim();
          if (!name) continue;
          const mapped = mapCategoryFromStrings(
            [p.category ?? "", p.result_type ?? ""],
            "all"
          );
          results.push({
            id: `geoapify-${p.place_id}`,
            name,
            displayName: p.formatted || p.address_line2 || name,
            lat: p.lat,
            lon: p.lon,
            spaceType: mapped.spaceType,
            category: mapped.category,
          });
        }
      }
    }

    if (results.length > 0) {
      setServerCached(cacheKey, results);
    }
    return NextResponse.json({ places: results, source: "geoapify" });
  } catch {
    return NextResponse.json({ places: [], source: "geoapify-error" });
  }
}

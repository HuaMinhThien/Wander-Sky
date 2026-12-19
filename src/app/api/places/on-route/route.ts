import { NextResponse } from "next/server";
import type { PlaceSearchResult } from "@/types/trip";

interface Waypoint {
  lat: number;
  lon: number;
}

interface GoongPrediction {
  place_id?: string;
  description?: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
}

interface GoongDetailResponse {
  result?: {
    place_id?: string;
    name?: string;
    formatted_address?: string;
    geometry?: {
      location?: {
        lat?: number;
        lng?: number;
      };
    };
  };
}

interface GeoapifyFeature {
  properties?: {
    place_id?: string;
    name?: string;
    formatted?: string;
    lat?: number;
    lon?: number;
    categories?: string[];
  };
}

const GEOAPIFY_CATEGORIES = [
  "catering.restaurant",
  "catering.cafe",
  "catering.fast_food",
  "accommodation.hotel",
  "entertainment",
  "tourism.attraction",
  "tourism.sights",
  "leisure.park",
].join(",");

function mapGeoapifyCategory(categories: string[] = []): {
  category: string;
  spaceType: "indoor" | "outdoor";
} {
  const joined = categories.join(",");
  if (joined.includes("catering.cafe")) return { category: "cafe", spaceType: "indoor" };
  if (joined.includes("catering.fast_food")) return { category: "fast_food", spaceType: "indoor" };
  if (joined.includes("catering")) return { category: "restaurant", spaceType: "indoor" };
  if (joined.includes("accommodation")) return { category: "hotel", spaceType: "indoor" };
  if (joined.includes("entertainment.cinema")) return { category: "cinema", spaceType: "indoor" };
  if (joined.includes("entertainment.theme_park")) return { category: "theme_park", spaceType: "outdoor" };
  if (joined.includes("entertainment.water_park")) return { category: "water_park", spaceType: "outdoor" };
  if (joined.includes("entertainment.zoo")) return { category: "zoo", spaceType: "outdoor" };
  if (joined.includes("entertainment.museum")) return { category: "museum", spaceType: "indoor" };
  if (joined.includes("leisure.park")) return { category: "park", spaceType: "outdoor" };
  return { category: "attraction", spaceType: "outdoor" };
}

async function fetchFromGeoapify(
  waypoints: Waypoint[],
  radiusMeters: number,
  apiKey: string
): Promise<PlaceSearchResult[]> {
  const anchors = sampleWaypoints(waypoints, 3);
  const seenIds = new Set<string>();
  const results: PlaceSearchResult[] = [];

  const tasks = anchors.map(async (anchor) => {
    const params = new URLSearchParams({
      categories: GEOAPIFY_CATEGORIES,
      filter: `circle:${anchor.lon.toFixed(5)},${anchor.lat.toFixed(5)},${radiusMeters}`,
      limit: "20",
      apiKey,
    });
    const res = await fetch(`https://api.geoapify.com/v2/places?${params.toString()}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { features?: GeoapifyFeature[] };
    for (const feat of data.features ?? []) {
      const p = feat.properties;
      const name = p?.name?.trim();
      const lat = p?.lat;
      const lon = p?.lon;
      const rawId = p?.place_id;
      if (!name || !rawId || typeof lat !== "number" || typeof lon !== "number") continue;

      const id = `geoapify-${rawId}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const { category, spaceType } = mapGeoapifyCategory(p?.categories);
      const cleanAddress = p?.formatted?.startsWith(`${name}, `)
        ? p.formatted.slice(name.length + 2)
        : p?.formatted || name;
      results.push({
        id,
        name,
        displayName: cleanAddress,
        lat,
        lon,
        spaceType,
        category,
      });
    }
  });

  await Promise.allSettled(tasks);
  return results;
}

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const GOONG_CATEGORIES: Array<{
  keyword: string;
  category: string;
  spaceType: "indoor" | "outdoor";
}> = [
  { keyword: "nhà hàng", category: "restaurant", spaceType: "indoor" },
  { keyword: "quán cà phê", category: "cafe", spaceType: "indoor" },
  { keyword: "khách sạn", category: "hotel", spaceType: "indoor" },
  { keyword: "khu vui chơi", category: "attraction", spaceType: "outdoor" },
];

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const INDOOR_TAGS = new Set([
  "restaurant",
  "cafe",
  "fast_food",
  "cinema",
  "museum",
  "mall",
  "hotel",
  "resort",
  "guest_house",
  "hostel",
]);

function sampleWaypoints(points: Waypoint[], maxCount: number): Waypoint[] {
  if (points.length <= maxCount) return points;
  const result: Waypoint[] = [];
  for (let i = 0; i < maxCount; i++) {
    const idx = Math.round((i * (points.length - 1)) / (maxCount - 1));
    const pt = points[idx];
    if (pt) result.push(pt);
  }
  return result;
}

async function fetchFromGoong(
  waypoints: Waypoint[],
  radiusMeters: number,
  apiKey: string
): Promise<PlaceSearchResult[]> {
  const anchors = sampleWaypoints(waypoints, 3);
  const radiusKm = Math.max(1, Math.ceil(radiusMeters / 1000));

  const seenPlaceIds = new Map<
    string,
    { category: string; spaceType: "indoor" | "outdoor" }
  >();

  // Query Goong Autocomplete v2 across sampled anchors and categories
  const autocompleteTasks = anchors.flatMap((anchor) =>
    GOONG_CATEGORIES.map(async (cat) => {
      const params = new URLSearchParams({
        input: cat.keyword,
        location: `${anchor.lat.toFixed(5)},${anchor.lon.toFixed(5)}`,
        radius: String(radiusKm),
        limit: "5",
        api_key: apiKey,
      });
      const res = await fetch(
        `https://rsapi.goong.io/v2/place/autocomplete?${params.toString()}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { predictions?: GoongPrediction[] };
      for (const pred of data.predictions ?? []) {
        if (!pred.place_id || seenPlaceIds.has(pred.place_id)) continue;
        if (seenPlaceIds.size >= 16) break;
        seenPlaceIds.set(pred.place_id, {
          category: cat.category,
          spaceType: cat.spaceType,
        });
      }
    })
  );

  await Promise.allSettled(autocompleteTasks);
  if (seenPlaceIds.size === 0) return [];

  // Resolve exact coordinates via Goong Place Detail v2
  const detailTasks = Array.from(seenPlaceIds.entries()).map(
    async ([placeId, meta]): Promise<PlaceSearchResult | null> => {
      const params = new URLSearchParams({
        place_id: placeId,
        api_key: apiKey,
      });
      const res = await fetch(
        `https://rsapi.goong.io/v2/place/detail?${params.toString()}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as GoongDetailResponse;
      const r = data.result;
      const lat = r?.geometry?.location?.lat;
      const lon = r?.geometry?.location?.lng;
      const name = r?.name?.trim();
      if (!name || typeof lat !== "number" || typeof lon !== "number") return null;

      return {
        id: `goong-${placeId}`,
        name,
        displayName: r?.formatted_address ? `${name}, ${r.formatted_address}` : name,
        lat,
        lon,
        spaceType: meta.spaceType,
        category: meta.category,
      };
    }
  );

  const settled = await Promise.allSettled(detailTasks);
  return settled
    .filter(
      (item): item is PromiseFulfilledResult<PlaceSearchResult | null> =>
        item.status === "fulfilled"
    )
    .map((item) => item.value)
    .filter((p): p is PlaceSearchResult => p !== null);
}

async function fetchFromOverpass(
  waypoints: Waypoint[],
  radiusMeters: number
): Promise<PlaceSearchResult[]> {
  const sampled = sampleWaypoints(waypoints, 8);
  const polyCoords = sampled
    .map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`)
    .join(",");

  const query = `[out:json][timeout:10];
(
  nwr["amenity"~"^(restaurant|cafe|fast_food|cinema)$"](around:${radiusMeters},${polyCoords});
  nwr["tourism"~"^(hotel|resort|guest_house|hostel|museum|viewpoint|attraction|theme_park|zoo)$"](around:${radiusMeters},${polyCoords});
  nwr["leisure"~"^(park|water_park)$"](around:${radiusMeters},${polyCoords});
  nwr["shop"="mall"](around:${radiusMeters},${polyCoords});
);
out center 50;`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) continue;

      const data = (await res.json()) as { elements?: OverpassElement[] };
      if (!Array.isArray(data.elements)) continue;

      const seenIds = new Set<string>();
      const results: PlaceSearchResult[] = [];
      for (const el of data.elements) {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        const name = el.tags?.name?.trim();
        if (!name || typeof lat !== "number" || typeof lon !== "number") continue;

        const id = `osm-${el.type}-${el.id}`;
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        const category =
          el.tags?.amenity ??
          el.tags?.tourism ??
          el.tags?.leisure ??
          el.tags?.shop ??
          "attraction";
        const addrParts = [
          el.tags?.["addr:housenumber"],
          el.tags?.["addr:street"],
          el.tags?.["addr:subdistrict"] ?? el.tags?.["addr:district"],
          el.tags?.["addr:city"],
        ].filter(Boolean);

        results.push({
          id,
          name,
          displayName: addrParts.length > 0 ? `${name}, ${addrParts.join(", ")}` : name,
          lat,
          lon,
          spaceType: INDOOR_TAGS.has(category) ? "indoor" : "outdoor",
          category,
        });
      }
      return results;
    } catch {
      // Try next mirror
    }
  }
  return [];
}

export async function POST(req: Request) {
  let body: { waypoints?: unknown; radiusMeters?: unknown };
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    body = parsed as { waypoints?: unknown; radiusMeters?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const rawWaypoints = Array.isArray(body.waypoints) ? body.waypoints : [];
  const waypoints: Waypoint[] = rawWaypoints
    .filter(
      (w): w is Waypoint =>
        typeof w === "object" &&
        w !== null &&
        typeof (w as Waypoint).lat === "number" &&
        typeof (w as Waypoint).lon === "number" &&
        Number.isFinite((w as Waypoint).lat) &&
        Number.isFinite((w as Waypoint).lon) &&
        Math.abs((w as Waypoint).lat) <= 90 &&
        Math.abs((w as Waypoint).lon) <= 180
    )
    .slice(0, 50);

  if (waypoints.length === 0) {
    return NextResponse.json({ places: [], source: "none" });
  }

  const radiusMeters =
    typeof body.radiusMeters === "number" && Number.isFinite(body.radiusMeters)
      ? Math.max(200, Math.min(2500, Math.round(body.radiusMeters)))
      : 1000;

  const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (geoapifyKey) {
    const geoPlaces = await fetchFromGeoapify(waypoints, radiusMeters, geoapifyKey);
    if (geoPlaces.length > 0) {
      return NextResponse.json({ places: geoPlaces, source: "geoapify" });
    }
  }

  const goongApiKey = process.env.GOONG_API_KEY?.trim();
  if (goongApiKey) {
    const goongPlaces = await fetchFromGoong(waypoints, radiusMeters, goongApiKey);
    if (goongPlaces.length > 0) {
      return NextResponse.json({ places: goongPlaces, source: "goong" });
    }
  }

  const fallbackPlaces = await fetchFromOverpass(waypoints, radiusMeters);
  return NextResponse.json({
    places: fallbackPlaces,
    source: "overpass",
  });
}

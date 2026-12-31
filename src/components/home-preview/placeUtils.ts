import type { PlaceSearchResult } from "@/types/trip";

/**
 * Verified Nominatim center coordinates for quick-pick city presets so clicking
 * a chip immediately commits a valid coordinate pair for Planner handoff.
 */
export const QUICK_CITY_PRESETS: readonly PlaceSearchResult[] = [
  {
    id: "preset-hanoi",
    name: "Hà Nội",
    displayName: "Hà Nội, Việt Nam",
    lat: 21.0283334,
    lon: 105.854041,
    spaceType: "outdoor",
    category: "city",
  },
  {
    id: "preset-hcmc",
    name: "TP. Hồ Chí Minh",
    displayName: "Thành phố Hồ Chí Minh, Việt Nam",
    lat: 10.7737261,
    lon: 106.7166008,
    spaceType: "outdoor",
    category: "city",
  },
  {
    id: "preset-danang",
    name: "Đà Nẵng",
    displayName: "Thành phố Đà Nẵng, Việt Nam",
    lat: 16.068501,
    lon: 108.2240242,
    spaceType: "outdoor",
    category: "city",
  },
  {
    id: "preset-dalat",
    name: "Đà Lạt",
    displayName: "Thành phố Đà Lạt, Tỉnh Lâm Đồng, Việt Nam",
    lat: 11.9082632,
    lon: 108.4572089,
    spaceType: "outdoor",
    category: "city",
  },
] as const;

const ROAD_NOISE_RE =
  /\b(expressway|motorway|ring road|highway|freeway|cao tốc|vành đai|đường dẫn|ngõ|hẻm|nhánh)\b/i;

const ROAD_QUERY_RE =
  /\b(road|street|expressway|highway|avenue|đường|phố|cao tốc|vành đai|quốc lộ|ngõ|hẻm)\b/i;

const ALIAS_MAP: ReadonlyArray<[string, string[]]> = [
  ["ha noi", ["hanoi", "ha noi"]],
  ["tp ho chi minh", ["ho chi minh city", "thanh pho ho chi minh", "sai gon", "saigon", "hcmc"]],
  ["da nang", ["danang", "da nang", "thanh pho da nang"]],
  ["da lat", ["dalat", "da lat", "thanh pho da lat"]],
];

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getQueryVariants(normalizedQuery: string): string[] {
  const variants = new Set<string>([normalizedQuery]);
  for (const [canonical, aliases] of ALIAS_MAP) {
    if (normalizedQuery === canonical || aliases.includes(normalizedQuery)) {
      variants.add(canonical);
      for (const alias of aliases) variants.add(alias);
    }
  }
  return Array.from(variants);
}

function scorePlace(place: PlaceSearchResult, query: string): number {
  const nQuery = normalizeText(query);
  const nName = normalizeText(place.name);
  const nDisplay = normalizeText(place.displayName);
  const variants = getQueryVariants(nQuery);

  let score = 0;

  if (variants.some((v) => nName === v)) {
    score += 120;
  } else if (variants.some((v) => nName.startsWith(v))) {
    score += 75;
  } else if (variants.some((v) => nName.includes(v))) {
    score += 40;
  } else if (variants.some((v) => nDisplay.includes(v))) {
    score += 15;
  }

  // Prefer city / administrative / tourist places over raw road segments
  const cat = (place.category ?? "").toLowerCase();
  if (cat === "city" || cat === "town" || cat === "village") score += 45;
  if (cat === "attraction" || cat === "park" || cat === "museum") score += 15;

  // Strongly penalize expressway/ring-road segment noise unless user searched for a road
  const queryWantsRoad = ROAD_QUERY_RE.test(query);
  if (!queryWantsRoad && (ROAD_NOISE_RE.test(place.name) || ROAD_NOISE_RE.test(place.displayName))) {
    score -= 90;
  }

  // Shorter, cleaner place names tend to be landmarks/cities rather than segmented addresses
  if (place.name.length <= 24) score += 8;
  if (place.name.length > 48) score -= 12;

  return score;
}

/**
 * Deduplicate repeated Photon/Nominatim entries (such as multiple segments of
 * the same expressway) and sort the most relevant, human-friendly places first.
 */
export function rankAndDedupePlaces(
  places: readonly PlaceSearchResult[],
  query: string,
  limit = 5
): PlaceSearchResult[] {
  const trimmed = query.trim();
  if (places.length === 0) return [];

  const ranked = places
    .map((place, index) => ({ place, score: scorePlace(place, trimmed), index }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const queryWantsRoad = ROAD_QUERY_RE.test(trimmed);
  const seenNames = new Set<string>();
  const seenCoords = new Set<string>();
  const output: PlaceSearchResult[] = [];

  for (const entry of ranked) {
    const { place } = entry;
    const normName = normalizeText(place.name);
    const coordBucket = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;

    // Skip near-duplicate road segments or identical names within the same area
    if (seenNames.has(normName)) continue;
    if (seenCoords.has(coordBucket) && normName.length > 0 && entry.score < 80) continue;

    // If we already have solid non-road matches, drop noisy expressway/ring-road items
    if (!queryWantsRoad && output.length > 0 && ROAD_NOISE_RE.test(place.name)) {
      continue;
    }

    seenNames.add(normName);
    seenCoords.add(coordBucket);
    output.push(place);
    if (output.length >= limit) break;
  }

  return output;
}

/**
 * Strip duplicated leading place name from displayName so the subtitle shows
 * useful geographic context instead of repeating the title verbatim.
 */
export function formatPlaceSubtitle(place: PlaceSearchResult): string {
  const name = place.name.trim();
  const display = place.displayName.trim();
  if (!display) return "";
  if (display.toLowerCase() === name.toLowerCase()) return "";
  const prefix = `${name},`;
  if (display.toLowerCase().startsWith(prefix.toLowerCase())) {
    return display.slice(prefix.length).trim();
  }
  return display;
}

import type { PlaceSearchResult, SpaceType, TripStop } from "@/types/trip";
import type { Location, WeatherResponse } from "@/types/weather";
import type { LegSummary } from "@/utils/tripGeometry";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 80;
const FIVE_MINUTES_MS = 5 * 60_000;
const searchCache = new Map<string, CacheEntry<PlaceSearchResult[]>>();
const reverseCache = new Map<string, CacheEntry<PlaceSearchResult>>();
const coordsCache = new Map<string, CacheEntry<Location>>();
const weatherCache = new Map<string, CacheEntry<WeatherResponse>>();
const routeCache = new Map<string, CacheEntry<RoadRouteResult>>();
const onRouteCache = new Map<string, CacheEntry<PlaceSearchResult[]>>();
const weatherInFlight = new Map<string, Promise<WeatherResponse | null>>();

function getCached<T>(cache: Map<string, CacheEntry<T>>, key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return undefined;
  }
  return hit.value;
}

function setCached<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  value: T,
  ttlMs = FIVE_MINUTES_MS
): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

interface NominatimPlace {
  place_id?: number;
  name?: string;
  display_name?: string;
  lat: string;
  lon: string;
  category?: string;
  type?: string;
}

const INDOOR_CATEGORIES = new Set(["shop", "building", "office", "craft"]);
const INDOOR_TOURISM = new Set([
  "museum",
  "gallery",
  "hotel",
  "hostel",
  "guest_house",
  "motel",
  "aquarium",
]);
const OUTDOOR_AMENITIES = new Set([
  "parking",
  "bench",
  "fountain",
  "marketplace",
  "bicycle_parking",
  "bus_station",
  "ferry_terminal",
]);

function inferSpaceType(category?: string, type?: string): SpaceType {
  if (category && INDOOR_CATEGORIES.has(category)) return "indoor";
  if (category === "amenity" && (!type || !OUTDOOR_AMENITIES.has(type))) return "indoor";
  if (category === "tourism" && type && INDOOR_TOURISM.has(type)) return "indoor";
  if (type === "mall" || type === "department_store" || type === "supermarket") return "indoor";
  return "outdoor";
}

function toPlaceResult(item: NominatimPlace, fallbackLat?: number, fallbackLon?: number): PlaceSearchResult {
  const lat = Number(item.lat);
  const lon = Number(item.lon);
  const safeLat = Number.isFinite(lat) ? lat : (fallbackLat ?? 0);
  const safeLon = Number.isFinite(lon) ? lon : (fallbackLon ?? 0);
  const displayName = item.display_name ?? `${safeLat.toFixed(4)}, ${safeLon.toFixed(4)}`;
  const firstSegment = displayName.split(",")[0]?.trim();
  const name = item.name?.trim() || firstSegment || `${safeLat.toFixed(4)}, ${safeLon.toFixed(4)}`;

  return {
    id: String(item.place_id ?? `${safeLat.toFixed(5)}-${safeLon.toFixed(5)}`),
    name,
    displayName,
    lat: safeLat,
    lon: safeLon,
    spaceType: inferSpaceType(item.category, item.type),
  };
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    locality?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

function fromPhotonFeature(feature: PhotonFeature): PlaceSearchResult | null {
  const coords = feature.geometry?.coordinates;
  const props = feature.properties;
  if (!coords || coords.length < 2 || !props) return null;

  const [lon, lat] = coords;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const streetLine = [props.housenumber, props.street].filter(Boolean).join(" ").trim();
  const name =
    props.name?.trim() ||
    streetLine ||
    props.district ||
    props.city ||
    `${lat.toFixed(4)}, ${lon.toFixed(4)}`;

  const parts = Array.from(
    new Set(
      [
        name,
        streetLine && streetLine !== name ? streetLine : "",
        props.district || props.locality || "",
        props.city || props.county || "",
        props.state || "",
        props.country || "",
      ].filter(Boolean)
    )
  );

  return {
    id: `ph-${props.osm_type ?? "n"}-${props.osm_id ?? `${lat.toFixed(5)}-${lon.toFixed(5)}`}`,
    name,
    displayName: parts.join(", "),
    lat,
    lon,
    spaceType: inferSpaceType(props.osm_key, props.osm_value),
  };
}

export type PlaceSearchCategory = "all" | "restaurant" | "cafe" | "hotel" | "attraction";

export interface SearchLocationOptions {
  bias?: { lat: number; lon: number };
  signal?: AbortSignal;
  category?: PlaceSearchCategory;
}

const CATEGORY_FALLBACK_KEYWORDS: Record<Exclude<PlaceSearchCategory, "all">, string> = {
  restaurant: "nhà hàng",
  cafe: "quán cà phê",
  hotel: "khách sạn",
  attraction: "khu vui chơi",
};

export async function searchLocations(
  query: string,
  options?: SearchLocationOptions
): Promise<PlaceSearchResult[]> {
  const trimmed = query.trim();
  const { bias, signal, category = "all" } = options ?? {};
  if (!trimmed && category === "all") return [];

  if (trimmed) {
    const coordMatch = trimmed.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lon = Number(coordMatch[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        return [await reverseGeocode(lat, lon)];
      }
    }
  }

  const cacheKey = `${category}|${trimmed.toLowerCase()}@${bias ? `${bias.lat.toFixed(1)},${bias.lon.toFixed(1)}` : ""}`;
  const cached = getCached(searchCache, cacheKey);
  if (cached) return cached;

  const results: PlaceSearchResult[] = [];
  let aborted = false;

  // 1. Primary: Geoapify via /api/places/search (fast, server-cached, supports name + tag)
  try {
    const apiParams = new URLSearchParams({ category });
    if (trimmed) apiParams.set("q", trimmed);
    if (bias) {
      apiParams.set("lat", bias.lat.toFixed(5));
      apiParams.set("lon", bias.lon.toFixed(5));
    }
    const res = await fetch(`/api/places/search?${apiParams.toString()}`, { signal });
    if (res.ok) {
      const data = (await res.json()) as { places?: PlaceSearchResult[] };
      if (Array.isArray(data.places)) {
        for (const item of data.places) {
          if (!results.some((r) => r.id === item.id)) results.push(item);
        }
      }
    }
  } catch (error) {
    if (isAbortError(error)) return [];
  }

  // 2. Fallback: Photon + Nominatim when Geoapify has < 4 matches or key is absent
  const fallbackQuery =
    trimmed || (category !== "all" ? CATEGORY_FALLBACK_KEYWORDS[category] : "");

  if (results.length < 4 && fallbackQuery && !signal?.aborted) {
    try {
      const photonParams = new URLSearchParams({ q: fallbackQuery, limit: "8" });
      if (bias) {
        photonParams.set("lat", bias.lat.toFixed(5));
        photonParams.set("lon", bias.lon.toFixed(5));
      }
      const res = await fetch(`https://photon.komoot.io/api/?${photonParams.toString()}`, { signal });
      if (res.ok) {
        const data = (await res.json()) as { features?: PhotonFeature[] };
        if (Array.isArray(data.features)) {
          for (const f of data.features) {
            const item = fromPhotonFeature(f);
            if (item && !results.some((r) => r.id === item.id)) {
              results.push(item);
            }
          }
        }
      }
    } catch (error) {
      if (isAbortError(error)) return [];
    }
  }

  if (results.length < 4 && fallbackQuery && !signal?.aborted) {
    try {
      const nomParams = new URLSearchParams({
        q: fallbackQuery,
        format: "jsonv2",
        addressdetails: "1",
        limit: "8",
        "accept-language": "vi",
      });
      if (bias) {
        const d = 0.6;
        nomParams.set(
          "viewbox",
          `${(bias.lon - d).toFixed(4)},${(bias.lat + d).toFixed(4)},${(bias.lon + d).toFixed(4)},${(bias.lat - d).toFixed(4)}`
        );
      }
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${nomParams.toString()}`, {
        signal,
      });
      if (res.ok) {
        const data = (await res.json()) as NominatimPlace[];
        if (Array.isArray(data)) {
          for (const raw of data) {
            const item = toPlaceResult(raw);
            const isDuplicate = results.some(
              (r) =>
                r.id === item.id ||
                (Math.abs(r.lat - item.lat) < 0.0005 && Math.abs(r.lon - item.lon) < 0.0005)
            );
            if (!isDuplicate) results.push(item);
          }
        }
      }
    } catch (error) {
      if (isAbortError(error)) aborted = true;
    }
  }

  if (aborted) return [];
  const sliced = results.slice(0, 8);
  if (sliced.length > 0) setCached(searchCache, cacheKey, sliced);
  return sliced;
}

const reverseInFlight = new Map<string, Promise<PlaceSearchResult>>();
const routeInFlight = new Map<string, Promise<RoadRouteResult | null>>();

export async function reverseGeocode(lat: number, lon: number): Promise<PlaceSearchResult> {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = getCached(reverseCache, key);
  if (cached) return cached;

  const pending = reverseInFlight.get(key);
  if (pending) return pending;

  const fallbackName = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  const fallbackResult: PlaceSearchResult = {
    id: `${lat.toFixed(5)}-${lon.toFixed(5)}`,
    name: fallbackName,
    displayName: fallbackName,
    lat,
    lon,
    spaceType: "outdoor",
  };

  const promise = (async (): Promise<PlaceSearchResult> => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&accept-language=vi`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) return fallbackResult;

      const data = (await res.json()) as NominatimPlace;
      const result = toPlaceResult({ ...data, lat: String(lat), lon: String(lon) }, lat, lon);
      setCached(reverseCache, key, result);
      return result;
    } catch {
      return fallbackResult;
    } finally {
      reverseInFlight.delete(key);
    }
  })();

  reverseInFlight.set(key, promise);
  return promise;
}

export async function getLocationCoords(query: string): Promise<Location | null> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;

  const cached = getCached(coordsCache, normalized);
  if (cached) return cached;

  try {
    const encoded = encodeURIComponent(query.trim());
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=jsonv2&accept-language=vi`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;

    const data: Location[] = await res.json();
    const first = data[0] ?? null;
    if (first) setCached(coordsCache, normalized, first);
    return first;
  } catch (error) {
    console.error("Error fetching location data:", error);
    return null;
  }
}

export async function getWeather(
  lat: string,
  lon: string,
  signal?: AbortSignal
): Promise<WeatherResponse | null> {
  const numLat = Number(lat);
  const numLon = Number(lon);
  const key =
    Number.isFinite(numLat) && Number.isFinite(numLon)
      ? `${numLat.toFixed(3)},${numLon.toFixed(3)}`
      : `${lat},${lon}`;

  const cached = getCached(weatherCache, key);
  if (cached) return cached;

  if (!signal) {
    const pending = weatherInFlight.get(key);
    if (pending) return pending;
  }

  const run = async (): Promise<WeatherResponse | null> => {
    try {
      const params = new URLSearchParams({
        latitude: lat,
        longitude: lon,
        current:
          "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,wind_direction_10m,weather_code",
        hourly: "temperature_2m,weather_code,relative_humidity_2m,precipitation_probability",
        daily:
          "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant,sunrise,sunset",
        timezone: "auto",
      });

      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
        { signal }
      );
      if (!res.ok) return null;

      const data = (await res.json()) as WeatherResponse;
      setCached(weatherCache, key, data);
      return data;
    } catch (error) {
      if (isAbortError(error)) return null;
      console.error("Error fetching weather data:", error);
      return null;
    } finally {
      weatherInFlight.delete(key);
    }
  };

  const promise = run();
  if (!signal) weatherInFlight.set(key, promise);
  return promise;
}

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    geometry?: { coordinates?: Array<[number, number]> };
    legs?: Array<{ distance?: number; duration?: number }>;
  }>;
}

export const ROUTE_PROFILE = "driving" as const;

export interface RoadRouteResult {
  path: [number, number][];
  legs: LegSummary[];
  profile: typeof ROUTE_PROFILE;
}

/**
 * Fetches road geometry and leg distances from the single configured OSRM driving endpoint.
 * Cache and in-flight keys are scoped to `ROUTE_PROFILE` so all transport modes intentionally
 * share the same driving route until a mode-specific router backend is configured.
 */
export async function fetchRoadRoute(
  stops: TripStop[],
  signal?: AbortSignal
): Promise<RoadRouteResult | null> {
  if (stops.length < 2) return null;

  const coords = stops.map((s) => `${s.lon.toFixed(5)},${s.lat.toFixed(5)}`).join(";");
  const cacheKey = `${ROUTE_PROFILE}:${coords}`;
  const cached = getCached(routeCache, cacheKey);
  if (cached) return cached;

  if (!signal) {
    const pending = routeInFlight.get(cacheKey);
    if (pending) return pending;
  }

  const url = `https://router.project-osrm.org/route/v1/${ROUTE_PROFILE}/${coords}?overview=full&geometries=geojson`;

  const promise = (async (): Promise<RoadRouteResult | null> => {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) return null;

      const data = (await res.json()) as OsrmRouteResponse;
      const route = data.routes?.[0];
      const rawCoords = route?.geometry?.coordinates;
      const rawLegs = route?.legs;
      if (
        data.code !== "Ok" ||
        !Array.isArray(rawCoords) ||
        rawCoords.length < 2 ||
        !Array.isArray(rawLegs) ||
        rawLegs.length !== stops.length - 1
      ) {
        return null;
      }

      const path: [number, number][] = rawCoords.map(([lon, lat]) => [lat, lon]);
      const legs: LegSummary[] = rawLegs.map((leg) => {
        const distanceKm = (leg.distance ?? 0) / 1000;
        const durationSeconds = leg.duration ?? 0;
        const travelMinutes =
          distanceKm === 0 ? 0 : Math.max(1, Math.round(durationSeconds / 60));
        return { distanceKm, travelMinutes, durationSeconds };
      });

      const result: RoadRouteResult = { path, legs, profile: ROUTE_PROFILE };
      setCached(routeCache, cacheKey, result, 10 * 60_000);
      return result;
    } catch (error) {
      if (isAbortError(error)) return null;
      return null;
    } finally {
      routeInFlight.delete(cacheKey);
    }
  })();

  if (!signal) routeInFlight.set(cacheKey, promise);
  return promise;
}

function sampleRouteWaypoints(
  waypoints: Array<{ lat: number; lon: number }>,
  maxPoints = 8
): Array<{ lat: number; lon: number }> {
  if (waypoints.length <= maxPoints) return waypoints;
  const sampled: Array<{ lat: number; lon: number }> = [];
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.round((i * (waypoints.length - 1)) / (maxPoints - 1));
    const pt = waypoints[idx];
    if (pt) sampled.push(pt);
  }
  return sampled;
}

/**
 * Discovers POIs along a route via `/api/places/on-route` (Goong Maps primary, Overpass mirrors fallback).
 * Caches by rounded route key and returns [] gracefully on network/timeout errors.
 */
export async function searchOnRoutePlaces(
  waypoints: Array<{ lat: number; lon: number }>,
  radiusMeters = 1000,
  signal?: AbortSignal
): Promise<PlaceSearchResult[]> {
  if (waypoints.length === 0) return [];

  const radius = Math.max(200, Math.min(2500, Math.round(radiusMeters)));
  const sampled = sampleRouteWaypoints(waypoints, 8);
  const routeKey = `${radius}@${sampled.map((p) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`).join(";")}`;
  const cached = getCached(onRouteCache, routeKey);
  if (cached) return cached;

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 14_000);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch("/api/places/on-route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ waypoints: sampled, radiusMeters: radius }),
      signal: controller.signal,
    });
    if (!res.ok) return [];

    const data = (await res.json()) as { places?: PlaceSearchResult[] };
    const results = Array.isArray(data.places) ? data.places : [];
    if (results.length > 0) {
      setCached(onRouteCache, routeKey, results, 10 * 60_000);
    }
    return results;
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onAbort);
  }
}

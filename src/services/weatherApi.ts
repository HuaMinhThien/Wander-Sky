import type { PlaceSearchResult, SpaceType, TransportMode, TripStop } from "@/types/trip";
import type { Location, WeatherResponse } from "@/types/weather";
import type { LegSummary } from "@/utils/tripGeometry";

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

export interface SearchLocationOptions {
  bias?: { lat: number; lon: number };
  signal?: AbortSignal;
}

export async function searchLocations(
  query: string,
  options?: SearchLocationOptions
): Promise<PlaceSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const coordMatch = trimmed.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lon = Number(coordMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return [await reverseGeocode(lat, lon)];
    }
  }

  const results: PlaceSearchResult[] = [];
  const { bias, signal } = options ?? {};

  try {
    const photonParams = new URLSearchParams({ q: trimmed, limit: "8" });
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
    if (error instanceof DOMException && error.name === "AbortError") return [];
  }

  if (results.length < 4) {
    try {
      const nomParams = new URLSearchParams({
        q: trimmed,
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
              (r) => Math.abs(r.lat - item.lat) < 0.0005 && Math.abs(r.lon - item.lon) < 0.0005
            );
            if (!isDuplicate) results.push(item);
          }
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return [];
    }
  }

  return results.slice(0, 8);
}

export async function reverseGeocode(lat: number, lon: number): Promise<PlaceSearchResult> {
  const fallbackName = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  const fallbackResult: PlaceSearchResult = {
    id: `${lat.toFixed(5)}-${lon.toFixed(5)}`,
    name: fallbackName,
    displayName: fallbackName,
    lat,
    lon,
    spaceType: "outdoor",
  };

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&accept-language=vi`
    );
    if (!res.ok) return fallbackResult;

    const data = (await res.json()) as NominatimPlace;
    return toPlaceResult({ ...data, lat: String(lat), lon: String(lon) }, lat, lon);
  } catch {
    return fallbackResult;
  }
}

export async function getLocationCoords(query: string): Promise<Location | null> {
  try {
    const encoded = encodeURIComponent(query.trim());
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=jsonv2&accept-language=vi`
    );
    if (!res.ok) return null;

    const data: Location[] = await res.json();
    return data.length > 0 ? (data[0] ?? null) : null;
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
  try {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lon,
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code",
      hourly: "temperature_2m,weather_code,relative_humidity_2m,precipitation_probability",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_sum,wind_speed_10m_max",
      timezone: "Asia/Bangkok",
    });

    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      { signal }
    );
    if (!res.ok) return null;

    return (await res.json()) as WeatherResponse;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return null;
    }
    console.error("Error fetching weather data:", error);
    return null;
  }
}

const OSRM_PROFILE: Record<TransportMode, string> = {
  car: "driving",
  motorbike: "driving",
  bike: "cycling",
  walk: "foot",
};

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    geometry?: { coordinates?: Array<[number, number]> };
    legs?: Array<{ distance?: number; duration?: number }>;
  }>;
}

export interface RoadRouteResult {
  path: [number, number][];
  legs: LegSummary[];
}

export async function fetchRoadRoute(
  stops: TripStop[],
  mode: TransportMode,
  signal?: AbortSignal
): Promise<RoadRouteResult | null> {
  if (stops.length < 2) return null;

  const profile = OSRM_PROFILE[mode];
  const coords = stops.map((s) => `${s.lon},${s.lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/${profile}/${coords}?overview=full&geometries=geojson`;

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

    return { path, legs };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return null;
    }
    return null;
  }
}

import type { SpaceType, TransportMode, TripStop } from "@/types/trip";
import type { HourlyWeather } from "@/types/weather";

export const TRANSPORT_LABELS: Record<TransportMode, string> = {
  car: "Ô tô",
  motorbike: "Xe máy",
  bike: "Xe đạp",
  walk: "Đi bộ",
};

const GOOGLE_TRAVEL_MODES: Record<TransportMode, string> = {
  car: "driving",
  motorbike: "driving",
  bike: "bicycling",
  walk: "walking",
};

export function buildGoogleMapsDirectionsUrl(
  stops: TripStop[],
  mode: TransportMode
): string | null {
  if (stops.length < 2) return null;
  const origin = stops[0]!;
  const destination = stops[stops.length - 1]!;
  const params = new URLSearchParams({
    api: "1",
    origin: `${origin.lat},${origin.lon}`,
    destination: `${destination.lat},${destination.lon}`,
    travelmode: GOOGLE_TRAVEL_MODES[mode],
  });
  if (stops.length > 2) {
    params.set(
      "waypoints",
      stops
        .slice(1, -1)
        .map((s) => `${s.lat},${s.lon}`)
        .join("|")
    );
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export function formatDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours === 0) return `${rem}p`;
  return `${hours}h ${String(rem).padStart(2, "0")}p`;
}

function parseClockMinutes(hhmm: string): number {
  const parts = hhmm.split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 6 * 60 + 30;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

export function formatClock(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface LegSummary {
  distanceKm: number;
  travelMinutes: number;
  durationSeconds?: number;
}

export function estimateTravelMinutes(
  distanceKm: number,
  mode: TransportMode,
  osrmDurationSeconds?: number
): number {
  if (distanceKm <= 0) return 0;

  if (mode === "walk") return Math.max(1, Math.round((distanceKm / 5) * 60));
  if (mode === "bike") return Math.max(1, Math.round((distanceKm / 15) * 60));
  if (mode === "motorbike") {
    const speed = distanceKm <= 20 ? 32 : 42;
    return Math.max(1, Math.round((distanceKm / speed) * 60));
  }

  if (osrmDurationSeconds && osrmDurationSeconds > 0) {
    const osrmMinutes = osrmDurationSeconds / 60;
    if (distanceKm <= 20) {
      return Math.max(1, Math.round(Math.max(osrmMinutes * 1.4, (distanceKm / 30) * 60)));
    }
    return Math.max(1, Math.round(osrmMinutes * 1.15));
  }

  const fallbackSpeed = distanceKm <= 20 ? 30 : 55;
  return Math.max(1, Math.round((distanceKm / fallbackSpeed) * 60));
}

export function getRouteEstimateNotice(
  mode: TransportMode,
  hasRoadRoute: boolean
): string {
  const modeLabel = TRANSPORT_LABELS[mode].toLowerCase();
  if (hasRoadRoute) {
    return `Tuyến đường & quãng đường theo đường ô tô (OSRM); thời gian di chuyển và giờ dự báo thời tiết cho ${modeLabel} là ước tính.`;
  }
  return `Chưa tải được tuyến đường OSRM — quãng đường theo đường chim bay; thời gian di chuyển và giờ dự báo thời tiết cho ${modeLabel} là ước tính.`;
}

export interface TripSchedule {
  stopLabels: string[];
  stopEtaMinutes: number[];
  legs: LegSummary[];
  totalDistanceKm: number;
  totalTravelMinutes: number;
  totalStayMinutes: number;
  totalDurationMinutes: number;
}

// Stop 0 is the departure point (stay selector is hidden in the UI),
// while all subsequent stops (including the final stop) carry stayMinutes.
export function getStopsStayMinutes(stops: TripStop[]): number {
  let total = 0;
  for (let i = 1; i < stops.length; i++) {
    const stop = stops[i];
    if (stop) total += Math.max(0, stop.stayMinutes);
  }
  return total;
}

export function computeTripSchedule(
  stops: TripStop[],
  departureTime: string,
  transportMode: TransportMode,
  routeLegs?: LegSummary[]
): TripSchedule {
  const stopLabels: string[] = [];
  const stopEtaMinutes: number[] = [];
  const legs: LegSummary[] = [];
  let cursorMinutes = parseClockMinutes(departureTime);
  let totalDistanceKm = 0;
  let totalTravelMinutes = 0;
  let totalStayMinutes = 0;
  const hasExactLegs = routeLegs?.length === Math.max(0, stops.length - 1);

  for (let i = 0; i < stops.length; i++) {
    const current = stops[i];
    if (!current) continue;

    stopEtaMinutes.push(cursorMinutes);
    if (i === 0) {
      stopLabels.push(`Xuất phát ${formatClock(cursorMinutes)}`);
    } else {
      stopLabels.push(`Đến ${formatClock(cursorMinutes)}`);
      // Stop 0 is the departure point (stay selector is hidden in the UI),
      // while all subsequent stops (including the final stop) carry stayMinutes.
      totalStayMinutes += Math.max(0, current.stayMinutes);
    }

    const next = stops[i + 1];
    if (next) {
      const exactLeg = hasExactLegs ? routeLegs?.[i] : undefined;
      const distanceKm = exactLeg
        ? exactLeg.distanceKm
        : haversineKm(current.lat, current.lon, next.lat, next.lon);
      const travelMinutes = estimateTravelMinutes(
        distanceKm,
        transportMode,
        exactLeg?.durationSeconds
      );
      legs.push({ distanceKm, travelMinutes });
      totalDistanceKm += distanceKm;
      totalTravelMinutes += travelMinutes;

      const stayOffset = i === 0 ? 0 : current.stayMinutes;
      cursorMinutes += stayOffset + travelMinutes;
    }
  }

  return {
    stopLabels,
    stopEtaMinutes,
    legs,
    totalDistanceKm,
    totalTravelMinutes,
    totalStayMinutes,
    totalDurationMinutes: totalTravelMinutes + totalStayMinutes,
  };
}

export interface StopWeatherSlice {
  status: "ok" | "out-of-range";
  temperature?: number;
  weatherCode?: number;
  precipitationProbability?: number;
  alert?: {
    reason: string;
    suggestedHour?: string;
  };
}

function addDaysToIsoDate(isoDate: string, dayOffset: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(Date.UTC(y, m - 1, d + dayOffset));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function isBadWeatherAtHour(temp: number, code: number, rainProb?: number): boolean {
  return code >= 51 || (rainProb ?? 0) >= 50 || temp >= 35;
}

export function sliceStopWeather(
  hourly: HourlyWeather | undefined,
  tripDate: string,
  etaMinutes: number,
  spaceType: SpaceType
): StopWeatherSlice | null {
  if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) return null;

  const dayOffset = Math.floor(etaMinutes / 1440);
  const targetDate = addDaysToIsoDate(tripDate, dayOffset);
  if (!targetDate) return null;

  const hour = Math.floor((((etaMinutes % 1440) + 1440) % 1440) / 60);
  const targetKey = `${targetDate}T${String(hour).padStart(2, "0")}:00`;
  const idx = hourly.time.indexOf(targetKey);
  if (idx === -1) return { status: "out-of-range" };

  const temperature = hourly.temperature_2m[idx];
  const weatherCode = hourly.weather_code[idx];
  const precipitationProbability = hourly.precipitation_probability?.[idx];
  if (temperature === undefined || weatherCode === undefined) {
    return { status: "out-of-range" };
  }

  if (spaceType === "outdoor" && isBadWeatherAtHour(temperature, weatherCode, precipitationProbability)) {
    const reason =
      weatherCode >= 95
        ? "Dông bão lúc đến"
        : weatherCode >= 51 || (precipitationProbability ?? 0) >= 50
          ? "Khả năng mưa lúc đến"
          : "Nắng nóng gay gắt lúc đến";

    const dayPrefix = `${targetDate}T`;
    let bestIdx = -1;
    for (let j = idx + 1; j < hourly.time.length; j++) {
      if (!hourly.time[j]?.startsWith(dayPrefix)) break;
      const t = hourly.temperature_2m[j];
      const c = hourly.weather_code[j];
      const p = hourly.precipitation_probability?.[j];
      if (t !== undefined && c !== undefined && c < 51 && (p ?? 0) < 40 && t < 35) {
        bestIdx = j;
        break;
      }
    }
    if (bestIdx === -1) {
      for (let j = idx - 1; j >= 0; j--) {
        if (!hourly.time[j]?.startsWith(dayPrefix)) break;
        const t = hourly.temperature_2m[j];
        const c = hourly.weather_code[j];
        const p = hourly.precipitation_probability?.[j];
        if (t !== undefined && c !== undefined && c < 51 && (p ?? 0) < 40 && t < 35) {
          bestIdx = j;
          break;
        }
      }
    }

    const suggestedHour = bestIdx !== -1 ? hourly.time[bestIdx]?.slice(11, 16) : undefined;
    return {
      status: "ok",
      temperature,
      weatherCode,
      precipitationProbability,
      alert: { reason, suggestedHour },
    };
  }

  return { status: "ok", temperature, weatherCode, precipitationProbability };
}

function pointToSegmentDistanceKm(
  lat: number,
  lon: number,
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const ax = (lon1 - lon) * cosLat;
  const ay = lat1 - lat;
  const bx = (lon2 - lon) * cosLat;
  const by = lat2 - lat;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq)) : 0;
  return haversineKm(lat, lon, lat1 + t * (lat2 - lat1), lon1 + t * (lon2 - lon1));
}

export interface RouteDistanceResult {
  distanceKm: number;
  insertAfterIndex: number;
}

/**
 * Returns the minimum distance (km) from a point to a route polyline (or stop segments)
 * and the stop segment index `i` (representing `stops[i] -> stops[i+1]`) to insert after.
 */
export function minDistanceToRouteKm(
  lat: number,
  lon: number,
  stops: TripStop[],
  routePath?: [number, number][] | null
): RouteDistanceResult {
  if (stops.length < 2) return { distanceKm: Infinity, insertAfterIndex: 0 };

  let bestStopDist = Infinity;
  let insertAfterIndex = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!;
    const b = stops[i + 1]!;
    const d = pointToSegmentDistanceKm(lat, lon, a.lat, a.lon, b.lat, b.lon);
    if (d < bestStopDist) {
      bestStopDist = d;
      insertAfterIndex = i;
    }
  }

  if (routePath && routePath.length >= 2) {
    let minPathDist = Infinity;
    for (let k = 0; k < routePath.length - 1; k++) {
      const p1 = routePath[k]!;
      const p2 = routePath[k + 1]!;
      const d = pointToSegmentDistanceKm(lat, lon, p1[0], p1[1], p2[0], p2[1]);
      if (d < minPathDist) minPathDist = d;
    }
    return { distanceKm: minPathDist, insertAfterIndex };
  }

  return { distanceKm: bestStopDist, insertAfterIndex };
}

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

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

function formatClock(totalMinutes: number): string {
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

function estimateTravelMinutes(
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

export interface TripSchedule {
  stopLabels: string[];
  stopEtaMinutes: number[];
  legs: LegSummary[];
  totalDistanceKm: number;
  totalTravelMinutes: number;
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
  const hasExactLegs = routeLegs?.length === Math.max(0, stops.length - 1);

  for (let i = 0; i < stops.length; i++) {
    const current = stops[i];
    if (!current) continue;

    stopEtaMinutes.push(cursorMinutes);
    if (i === 0) {
      stopLabels.push(`Xuất phát ${formatClock(cursorMinutes)}`);
    } else {
      stopLabels.push(`Đến ${formatClock(cursorMinutes)}`);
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

  return { stopLabels, stopEtaMinutes, legs, totalDistanceKm, totalTravelMinutes };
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

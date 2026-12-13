import type { TransportMode, TripStop } from "@/types/trip";

const TRANSPORT_SPEED_KMH: Record<TransportMode, number> = {
  car: 50,
  motorbike: 35,
  bike: 15,
  walk: 5,
};

export const TRANSPORT_LABELS: Record<TransportMode, string> = {
  car: "Ô tô",
  motorbike: "Xe máy",
  bike: "Xe đạp",
  walk: "Đi bộ",
};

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
}

export interface TripSchedule {
  stopLabels: string[];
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
  const speed = TRANSPORT_SPEED_KMH[transportMode];
  const stopLabels: string[] = [];
  const legs: LegSummary[] = [];
  let cursorMinutes = parseClockMinutes(departureTime);
  let totalDistanceKm = 0;
  let totalTravelMinutes = 0;
  const hasExactLegs = routeLegs?.length === Math.max(0, stops.length - 1);

  for (let i = 0; i < stops.length; i++) {
    const current = stops[i];
    if (!current) continue;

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
      const travelMinutes = exactLeg
        ? exactLeg.travelMinutes
        : distanceKm === 0
          ? 0
          : Math.max(1, Math.round((distanceKm / speed) * 60));
      legs.push({ distanceKm, travelMinutes });
      totalDistanceKm += distanceKm;
      totalTravelMinutes += travelMinutes;

      const stayOffset = i === 0 ? 0 : current.stayMinutes;
      cursorMinutes += stayOffset + travelMinutes;
    }
  }

  return { stopLabels, legs, totalDistanceKm, totalTravelMinutes };
}

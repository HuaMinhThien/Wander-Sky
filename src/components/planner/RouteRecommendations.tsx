"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { searchOnRoutePlaces } from "@/services/weatherApi";
import type {
  PlaceSearchResult,
  RecommendedPlace,
  TransportMode,
  TripStop,
} from "@/types/trip";
import type { WeatherResponse } from "@/types/weather";
import {
  formatClock,
  formatDistance,
  getRouteEstimateNotice,
  haversineKm,
  minDistanceToRouteKm,
  sliceStopWeather,
  type TripSchedule,
} from "@/utils/tripGeometry";

export interface RouteRecommendationsProps {
  stops: TripStop[];
  routePath?: [number, number][] | null;
  tripDate: string;
  departureTime: string;
  transportMode: TransportMode;
  schedule: TripSchedule;
  weatherCache: Record<string, WeatherResponse | null>;
  onAddStop: (place: PlaceSearchResult, insertAfterIndex?: number) => void;
}

const RADIUS_OPTIONS = [
  { value: 500, label: "500m" },
  { value: 1000, label: "1km" },
  { value: 2000, label: "2km" },
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  restaurant: "Nhà hàng",
  cafe: "Cà phê",
  fast_food: "Đồ ăn nhanh",
  hotel: "Khách sạn",
  resort: "Nghỉ dưỡng",
  guest_house: "Nhà nghỉ",
  hostel: "Hostel",
  museum: "Bảo tàng",
  park: "Công viên",
  water_park: "Công viên nước",
  theme_park: "Khu vui chơi",
  zoo: "Vườn thú",
  viewpoint: "Điểm ngắm cảnh",
  attraction: "Điểm tham quan",
  mall: "Trung tâm TM",
  cinema: "Rạp phim",
};

function coordKey(lat: number, lon: number): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}

function evaluateTimeSlot(
  etaMinutes: number,
  category?: string
): { label: string; matched: boolean } {
  const dayMins = ((Math.round(etaMinutes) % 1440) + 1440) % 1440;
  const cat = category ?? "";

  if (dayMins >= 6 * 60 && dayMins < 9 * 60 + 30) {
    return {
      label: "Bữa sáng & Cà phê",
      matched: cat === "cafe" || cat === "restaurant" || cat === "fast_food",
    };
  }
  if (dayMins >= 11 * 60 && dayMins <= 13 * 60 + 30) {
    return {
      label: "Bữa trưa (11:00–13:30)",
      matched: cat === "restaurant" || cat === "fast_food" || cat === "mall",
    };
  }
  if (dayMins > 13 * 60 + 30 && dayMins <= 17 * 60) {
    return {
      label: "Cà phê & Tham quan chiều",
      matched:
        cat === "cafe" ||
        cat === "museum" ||
        cat === "attraction" ||
        cat === "park" ||
        cat === "viewpoint" ||
        cat === "cinema" ||
        cat === "mall",
    };
  }
  if (dayMins >= 17 * 60 + 30 && dayMins <= 20 * 60 + 30) {
    return {
      label: "Bữa tối (17:30–20:30)",
      matched: cat === "restaurant" || cat === "fast_food" || cat === "mall" || cat === "cinema",
    };
  }
  return { label: "Điểm dừng thuận đường", matched: false };
}

/**
 * Displays smart on-route POI recommendations filtered by buffer radius,
 * segment arrival time slot, and weather compatibility.
 */
const CATEGORY_FILTERS: Array<{
  id: "all" | "restaurant" | "cafe" | "hotel" | "attraction";
  label: string;
}> = [
  { id: "all", label: "Tất cả" },
  { id: "restaurant", label: "Quán ăn" },
  { id: "cafe", label: "Cà phê" },
  { id: "hotel", label: "Khách sạn" },
  { id: "attraction", label: "Vui chơi" },
];

function matchesCategoryFilter(
  category: string | undefined,
  filter: "all" | "restaurant" | "cafe" | "hotel" | "attraction"
): boolean {
  if (filter === "all") return true;
  const cat = category ?? "";
  if (filter === "restaurant") return cat === "restaurant" || cat === "fast_food";
  if (filter === "cafe") return cat === "cafe";
  if (filter === "hotel") {
    return cat === "hotel" || cat === "resort" || cat === "guest_house" || cat === "hostel";
  }
  return (
    cat === "attraction" ||
    cat === "park" ||
    cat === "museum" ||
    cat === "viewpoint" ||
    cat === "cinema" ||
    cat === "theme_park" ||
    cat === "water_park" ||
    cat === "zoo" ||
    cat === "mall"
  );
}

export function RouteRecommendations({
  stops,
  routePath,
  tripDate,
  transportMode,
  schedule,
  weatherCache,
  onAddStop,
}: RouteRecommendationsProps) {
  const [radiusMeters, setRadiusMeters] = useState<number>(1000);
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | "restaurant" | "cafe" | "hotel" | "attraction"
  >("all");
  const [rawPlaces, setRawPlaces] = useState<PlaceSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  const waypoints = useMemo(() => {
    if (stops.length < 2) return [];
    if (routePath && routePath.length >= 2) {
      return routePath.map(([lat, lon]) => ({ lat, lon }));
    }
    return stops.map((s) => ({ lat: s.lat, lon: s.lon }));
  }, [stops, routePath]);

  const waypointsRef = useRef(waypoints);
  waypointsRef.current = waypoints;
  const radiusRef = useRef(radiusMeters);
  radiusRef.current = radiusMeters;

  const routeSignature = useMemo(
    () =>
      `${radiusMeters}@${stops.map((s) => `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`).join(";")}`,
    [radiusMeters, stops]
  );

  useEffect(() => {
    const activeWaypoints = waypointsRef.current;
    if (stops.length < 2 || activeWaypoints.length === 0) {
      setRawPlaces([]);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    const timer = window.setTimeout(() => {
      searchOnRoutePlaces(waypointsRef.current, radiusRef.current, controller.signal)
        .then((places) => {
          if (!controller.signal.aborted) {
            setRawPlaces(places);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsLoading(false);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [routeSignature, stops.length]);

  const recommendations = useMemo<RecommendedPlace[]>(() => {
    if (stops.length < 2 || rawPlaces.length === 0) return [];

    const maxKm = radiusMeters / 1000;
    const stopNames = new Set(stops.map((s) => s.name.trim().toLowerCase()));
    const ranked: RecommendedPlace[] = [];

    for (const place of rawPlaces) {
      if (stopNames.has(place.name.trim().toLowerCase())) continue;
      if (!matchesCategoryFilter(place.category, categoryFilter)) continue;

      const tooCloseToExisting = stops.some(
        (s) => haversineKm(s.lat, s.lon, place.lat, place.lon) < 0.08
      );
      if (tooCloseToExisting) continue;

      const { distanceKm, insertAfterIndex } = minDistanceToRouteKm(
        place.lat,
        place.lon,
        stops,
        routePath
      );
      if (distanceKm > maxKm) continue;

      const baseEta = schedule.stopEtaMinutes[insertAfterIndex] ?? 0;
      const stayOffset = insertAfterIndex === 0 ? 0 : (stops[insertAfterIndex]?.stayMinutes ?? 0);
      const legHalfTravel = Math.round((schedule.legs[insertAfterIndex]?.travelMinutes ?? 0) / 2);
      const etaMinutes = baseEta + stayOffset + legHalfTravel;
      const estimatedArrivalTime = formatClock(etaMinutes);

      const { label: timeSlotLabel, matched: timeMatched } = evaluateTimeSlot(
        etaMinutes,
        place.category
      );

      const segStop = stops[insertAfterIndex] ?? stops[0]!;
      const nextStop = stops[insertAfterIndex + 1];
      const weather =
        weatherCache[coordKey(segStop.lat, segStop.lon)] ??
        (nextStop ? weatherCache[coordKey(nextStop.lat, nextStop.lon)] : null);

      const outdoorCheck = sliceStopWeather(weather?.hourly, tripDate, etaMinutes, "outdoor");
      const hasBadWeather = Boolean(outdoorCheck?.alert);

      let weatherCompatible = true;
      let weatherNote = place.spaceType === "indoor" ? "Trong nhà" : "Ngoài trời";

      if (hasBadWeather) {
        if (place.spaceType === "indoor") {
          weatherCompatible = true;
          weatherNote = "Phù hợp (Trong nhà)";
        } else {
          weatherCompatible = false;
          weatherNote = "Cảnh báo mưa/nắng — ưu tiên trong nhà";
        }
      } else if (outdoorCheck?.status === "ok") {
        weatherCompatible = true;
        weatherNote =
          place.spaceType === "indoor" ? "Phù hợp (Trong nhà)" : "Trời đẹp để ghé";
      }

      const proximityScore = Math.max(0, 40 * (1 - distanceKm / maxKm));
      const timeScore = timeMatched ? 30 : 0;
      const weatherScore = weatherCompatible ? (hasBadWeather && place.spaceType === "indoor" ? 30 : 20) : -25;
      const score = Math.round(proximityScore + timeScore + weatherScore);

      ranked.push({
        place,
        distanceFromRouteKm: distanceKm,
        insertAfterIndex,
        estimatedArrivalTime,
        timeSlotLabel,
        weatherCompatible,
        weatherNote,
        score,
      });
    }

    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, 8);
  }, [rawPlaces, stops, routePath, radiusMeters, categoryFilter, schedule, weatherCache, tripDate]);

  const handleAdd = (item: RecommendedPlace) => {
    onAddStop(item.place, item.insertAfterIndex);
    setAddedIds((prev) => ({ ...prev, [item.place.id]: true }));
    window.setTimeout(() => {
      setAddedIds((prev) => {
        const next = { ...prev };
        delete next[item.place.id];
        return next;
      });
    }, 1800);
  };

  return (
    <section className="rec-panel" aria-label="Gợi ý địa điểm dọc tuyến đường">
      <div className="rec-header">
        <div>
          <h3 className="rec-title">Gợi ý dọc tuyến đường</h3>
          <p className="rec-subtitle">
            Địa điểm phù hợp khung giờ &amp; thời tiết quanh lộ trình
          </p>
        </div>

        <div className="rec-radius-pills" role="group" aria-label="Bán kính tìm kiếm">
          {RADIUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`rec-radius-pill ${radiusMeters === opt.value ? "is-active" : ""}`}
              onClick={() => setRadiusMeters(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rec-radius-pills" role="group" aria-label="Lọc loại địa điểm">
        {CATEGORY_FILTERS.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`rec-radius-pill ${categoryFilter === cat.id ? "is-active" : ""}`}
            onClick={() => setCategoryFilter(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {stops.length < 2 ? (
        <p className="rec-empty">
          Thêm ít nhất 2 điểm dừng để nhận gợi ý dọc tuyến đường
        </p>
      ) : (
        <p className="route-estimate-note" role="note">
          {getRouteEstimateNotice(transportMode, Boolean(routePath && routePath.length >= 2))}
        </p>
      )}

      {stops.length < 2 ? null : isLoading && recommendations.length === 0 ? (
        <div className="rec-loading" role="status" aria-live="polite">
          <div className="rec-loading-head">
            <span className="rec-spinner" aria-hidden="true" />
            <span>Đang tìm địa điểm phù hợp dọc tuyến...</span>
          </div>
          <div className="rec-skeleton-list" aria-hidden="true">
            <div className="rec-skeleton-card" />
            <div className="rec-skeleton-card" />
          </div>
        </div>
      ) : recommendations.length === 0 ? (
        <p className="rec-empty">
          Chưa tìm thấy điểm gợi ý nổi bật trong bán kính {radiusMeters >= 1000 ? `${radiusMeters / 1000}km` : `${radiusMeters}m`}.
        </p>
      ) : (
        <div className="rec-list">
          {recommendations.map((item) => {
            const isAdded = Boolean(addedIds[item.place.id]);
            const catLabel = item.place.category
              ? CATEGORY_LABELS[item.place.category]
              : undefined;

            return (
              <article key={item.place.id} className="rec-card">
                <div className="rec-card-head">
                  <div className="rec-card-title-wrap">
                    <strong className="rec-card-name">{item.place.name}</strong>
                    {catLabel ? <span className="rec-badge">{catLabel}</span> : null}
                  </div>
                  <span
                    className={`rec-slot-badge ${item.weatherCompatible ? "is-ok" : "is-warn"}`}
                  >
                    {item.timeSlotLabel}
                  </span>
                </div>

                <div className="rec-meta">
                  <span>Cách tuyến {formatDistance(item.distanceFromRouteKm)}</span>
                  <span>
                    Sau điểm #{item.insertAfterIndex + 1} · ~{item.estimatedArrivalTime}
                  </span>
                  <span className={item.weatherCompatible ? "rec-weather-ok" : "rec-weather-warn"}>
                    {item.weatherNote}
                  </span>
                </div>

                <button
                  type="button"
                  className={`rec-add-btn ${isAdded ? "is-added" : ""}`}
                  disabled={isAdded}
                  onClick={() => handleAdd(item)}
                >
                  {isAdded ? "Đã thêm ✓" : "+ Thêm vào lộ trình"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

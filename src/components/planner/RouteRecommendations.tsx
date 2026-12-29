"use client";

import type {
  PlaceSearchResult,
  RecommendedPlace,
  TransportMode,
} from "@/types/trip";
import {
  formatDistance,
  getRouteEstimateNotice,
} from "@/utils/tripGeometry";

export type RecCategoryFilter = "all" | "restaurant" | "cafe" | "hotel" | "attraction";

export interface RouteRecommendationsProps {
  recommendations: RecommendedPlace[];
  stopsCount: number;
  hasRoadRoute: boolean;
  transportMode: TransportMode;
  radiusMeters: number;
  categoryFilter: RecCategoryFilter;
  isLoading: boolean;
  highlightedPlaceId: string | null;
  onChangeRadius: (radius: number) => void;
  onChangeCategory: (category: RecCategoryFilter) => void;
  onHoverPlace: (id: string | null) => void;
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

const CATEGORY_FILTERS: Array<{
  id: RecCategoryFilter;
  label: string;
}> = [
  { id: "all", label: "Tất cả" },
  { id: "restaurant", label: "Quán ăn" },
  { id: "cafe", label: "Cà phê" },
  { id: "hotel", label: "Khách sạn" },
  { id: "attraction", label: "Vui chơi" },
];

/**
 * Displays smart on-route POI recommendations filtered by buffer radius,
 * segment arrival time slot, and weather compatibility.
 */
export function RouteRecommendations({
  recommendations,
  stopsCount,
  hasRoadRoute,
  transportMode,
  radiusMeters,
  categoryFilter,
  isLoading,
  highlightedPlaceId,
  onChangeRadius,
  onChangeCategory,
  onHoverPlace,
  onAddStop,
}: RouteRecommendationsProps) {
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
              onClick={() => onChangeRadius(opt.value)}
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
            onClick={() => onChangeCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {stopsCount < 2 ? (
        <p className="rec-empty">
          Thêm ít nhất 2 điểm dừng để nhận gợi ý dọc tuyến đường
        </p>
      ) : (
        <p className="route-estimate-note" role="note">
          {getRouteEstimateNotice(transportMode, hasRoadRoute)}
        </p>
      )}

      {stopsCount < 2 ? null : isLoading && recommendations.length === 0 ? (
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
            const catLabel = item.place.category
              ? CATEGORY_LABELS[item.place.category]
              : undefined;
            const isHighlighted = highlightedPlaceId === item.place.id;

            return (
              <article
                key={item.place.id}
                className={`rec-card${isHighlighted ? " is-highlighted" : ""}`}
                onMouseEnter={() => onHoverPlace(item.place.id)}
                onMouseLeave={() => onHoverPlace(null)}
              >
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
                  className="rec-add-btn"
                  onClick={() => onAddStop(item.place, item.insertAfterIndex)}
                >
                  + Thêm vào lộ trình
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

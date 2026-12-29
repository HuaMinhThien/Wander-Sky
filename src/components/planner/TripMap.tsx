"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { reverseGeocode, searchLocations, type PlaceSearchCategory } from "@/services/weatherApi";

const MAP_SEARCH_TAGS: Array<{ id: PlaceSearchCategory; label: string }> = [
  { id: "all", label: "Tất cả" },
  { id: "restaurant", label: "Quán ăn" },
  { id: "cafe", label: "Cà phê" },
  { id: "hotel", label: "Khách sạn" },
  { id: "attraction", label: "Vui chơi" },
];
import type { PlaceSearchResult, RecommendedPlace, TripStop } from "@/types/trip";
import { formatDistance } from "@/utils/tripGeometry";

interface TripMapProps {
  stops: TripStop[];
  routePath?: [number, number][] | null;
  recommendations?: RecommendedPlace[];
  highlightedPlaceId?: string | null;
  onHoverPlace?: (id: string | null) => void;
  onAddStop: (place: PlaceSearchResult, insertAfterIndex?: number) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  isVisible?: boolean;
}

const DEFAULT_CENTER: [number, number] = [10.7769, 106.7009];

const REC_CATEGORY_LABELS: Record<string, string> = {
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

type RecMarkerGroup = "food" | "cafe" | "hotel" | "play";

function getRecMarkerGroup(category?: string): RecMarkerGroup {
  if (category === "restaurant" || category === "fast_food") return "food";
  if (category === "cafe") return "cafe";
  if (
    category === "hotel" ||
    category === "resort" ||
    category === "guest_house" ||
    category === "hostel"
  ) {
    return "hotel";
  }
  return "play";
}

function getRecMarkerSvg(group: RecMarkerGroup): string {
  if (group === "cafe") {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/></svg>`;
  }
  if (group === "food") {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;
  }
  if (group === "hotel") {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>`;
  }
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 14.9 8.6 22 9.3l-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7Z"/></svg>`;
}

export function TripMap({
  stops,
  routePath,
  recommendations,
  highlightedPlaceId,
  onHoverPlace,
  onAddStop,
  searchInputRef,
  isVisible,
}: TripMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const searchOverlayRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const recMarkersLayerRef = useRef<L.LayerGroup | null>(null);
  const recMarkersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const onAddStopRef = useRef(onAddStop);
  onAddStopRef.current = onAddStop;
  const onHoverPlaceRef = useRef(onHoverPlace);
  onHoverPlaceRef.current = onHoverPlace;
  const highlightedPlaceIdRef = useRef(highlightedPlaceId);
  highlightedPlaceIdRef.current = highlightedPlaceId;

  const [query, setQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState<PlaceSearchCategory>("all");
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isAddingPin, setIsAddingPin] = useState(false);
  const [showRecommendations, setShowRecommendations] = useState(true);

  const isDropdownOpenRef = useRef(isDropdownOpen);
  isDropdownOpenRef.current = isDropdownOpen;
  const lastRouteSigRef = useRef<string>("");
  const isMountedRef = useRef(true);
  const pinRequestIdRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const map = L.map(container, {
      center: DEFAULT_CENTER,
      zoom: 11,
      zoomControl: false,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxNativeZoom: 19,
      maxZoom: 19,
    }).addTo(map);

    const routeGroup = L.layerGroup().addTo(map);
    const recMarkersGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    routeLayerRef.current = routeGroup;
    recMarkersLayerRef.current = recMarkersGroup;
    markersLayerRef.current = markersGroup;

    const rafId = window.requestAnimationFrame(() => map.invalidateSize({ pan: false }));

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (container.clientWidth > 0 && container.clientHeight > 0) {
              map.invalidateSize({ pan: false });
            }
          })
        : null;
    resizeObserver?.observe(container);

    map.on("click", async (e: L.LeafletMouseEvent) => {
      if (isDropdownOpenRef.current) {
        setIsDropdownOpen(false);
        return;
      }

      const requestId = ++pinRequestIdRef.current;
      setIsAddingPin(true);
      try {
        const place = await reverseGeocode(e.latlng.lat, e.latlng.lng);
        if (!isMountedRef.current || pinRequestIdRef.current !== requestId) return;
        onAddStopRef.current(place);
      } finally {
        if (isMountedRef.current && pinRequestIdRef.current === requestId) {
          setIsAddingPin(false);
        }
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      isMountedRef.current = false;
      searchAbortRef.current?.abort();
      map.remove();
      mapInstanceRef.current = null;
      routeLayerRef.current = null;
      recMarkersLayerRef.current = null;
      recMarkersByIdRef.current.clear();
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    const rafId = window.requestAnimationFrame(() => {
      mapInstanceRef.current?.invalidateSize({ pan: false });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isVisible]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (searchOverlayRef.current && !searchOverlayRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const markersSig = stops.map((s) => `${s.id}:${s.lat}:${s.lon}:${s.name}`).join("|");

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    stops.forEach((stop, index) => {
      const icon = L.divIcon({
        className: "map-stop-marker-wrap",
        html: `<div class="map-stop-marker">${index + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const tooltipEl = document.createElement("span");
      tooltipEl.textContent = `${index + 1}. ${stop.name}`;

      L.marker([stop.lat, stop.lon], { icon, zIndexOffset: 1000 })
        .bindTooltip(tooltipEl, {
          direction: "top",
          offset: [0, -14],
          className: "map-stop-tooltip",
        })
        .addTo(group);
    });

    const routeSig = stops.map((s) => `${s.id}:${s.lat}:${s.lon}`).join("|");
    if (routeSig !== lastRouteSigRef.current) {
      lastRouteSigRef.current = routeSig;
      if (stops.length === 1 && stops[0]) {
        map.setView([stops[0].lat, stops[0].lon], 13, { animate: true });
      } else if (stops.length >= 2) {
        const bounds = L.latLngBounds(stops.map((s) => [s.lat, s.lon] as [number, number]));
        map.fitBounds(bounds, { padding: [56, 56], maxZoom: 14, animate: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markersSig]);

  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;

    group.clearLayers();

    if (stops.length >= 2) {
      const path =
        routePath && routePath.length >= 2
          ? routePath
          : stops.map((s) => [s.lat, s.lon] as [number, number]);
      L.polyline(path, {
        color: "#0f4c81",
        weight: 7,
        opacity: 0.35,
        lineJoin: "round",
      }).addTo(group);
      L.polyline(path, {
        color: "#1a73e8",
        weight: 4.5,
        opacity: 0.96,
        lineJoin: "round",
      }).addTo(group);
    }
  }, [stops, routePath]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = recMarkersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    recMarkersByIdRef.current.clear();

    if (!showRecommendations || !recommendations || recommendations.length === 0) {
      return;
    }

    for (const item of recommendations) {
      const markerGroup = getRecMarkerGroup(item.place.category);
      const isHighlighted = highlightedPlaceIdRef.current === item.place.id;
      const icon = L.divIcon({
        className: "map-rec-marker-wrap",
        html: `<div class="map-rec-marker is-${markerGroup}${isHighlighted ? " is-highlighted" : ""}">${getRecMarkerSvg(markerGroup)}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const popupEl = document.createElement("div");
      popupEl.className = "map-rec-popup";
      L.DomEvent.disableClickPropagation(popupEl);

      const titleEl = document.createElement("div");
      titleEl.className = "map-rec-popup-title";
      titleEl.textContent = item.place.name;
      popupEl.appendChild(titleEl);

      const metaParts: string[] = [];
      const catLabel = item.place.category ? REC_CATEGORY_LABELS[item.place.category] : undefined;
      if (catLabel) metaParts.push(catLabel);
      metaParts.push(`Cách tuyến ${formatDistance(item.distanceFromRouteKm)}`);
      metaParts.push(`~${item.estimatedArrivalTime}`);

      const metaEl = document.createElement("div");
      metaEl.className = "map-rec-popup-meta";
      metaEl.textContent = metaParts.join(" · ");
      popupEl.appendChild(metaEl);

      const weatherEl = document.createElement("div");
      weatherEl.className = `map-rec-popup-weather ${item.weatherCompatible ? "is-ok" : "is-warn"}`;
      weatherEl.textContent = item.weatherNote;
      popupEl.appendChild(weatherEl);

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "map-rec-popup-btn";
      addBtn.textContent = "+ Thêm vào lộ trình";
      addBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onAddStopRef.current(item.place, item.insertAfterIndex);
        map.closePopup();
      });
      popupEl.appendChild(addBtn);

      const marker = L.marker([item.place.lat, item.place.lon], {
        icon,
        title: item.place.name,
        zIndexOffset: isHighlighted ? 500 : 100,
      });

      marker.bindPopup(popupEl, {
        className: "map-rec-popup-wrap",
        closeButton: false,
        offset: [0, -12],
      });

      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
      });
      marker.on("mouseover", () => {
        onHoverPlaceRef.current?.(item.place.id);
      });
      marker.on("mouseout", () => {
        onHoverPlaceRef.current?.(null);
      });

      marker.addTo(group);
      recMarkersByIdRef.current.set(item.place.id, marker);
    }
  }, [recommendations, showRecommendations]);

  useEffect(() => {
    for (const [id, marker] of recMarkersByIdRef.current.entries()) {
      const isMatch = highlightedPlaceId === id;
      const el = marker.getElement()?.querySelector(".map-rec-marker");
      if (el) {
        el.classList.toggle("is-highlighted", isMatch);
      }
      marker.setZIndexOffset(isMatch ? 500 : 100);
    }
  }, [highlightedPlaceId]);

  const getMapBias = () => {
    const center = mapInstanceRef.current?.getCenter();
    return center ? { lat: center.lat, lon: center.lng } : undefined;
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 && searchCategory === "all") {
      searchAbortRef.current?.abort();
      setResults([]);
      setIsSearching(false);
      setIsDropdownOpen(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      searchAbortRef.current = controller;
      setIsDropdownOpen(true);
      setIsSearching(true);
      try {
        const items = await searchLocations(trimmed, {
          bias: getMapBias(),
          signal: controller.signal,
          category: searchCategory,
        });
        if (!controller.signal.aborted) {
          setResults(items);
        }
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    }, 280);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, searchCategory]);

  const handleSearchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed && searchCategory === "all") return;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsDropdownOpen(true);
    setIsSearching(true);
    try {
      const items = await searchLocations(trimmed, {
        bias: getMapBias(),
        signal: controller.signal,
        category: searchCategory,
      });
      if (!controller.signal.aborted) {
        setResults(items);
      }
    } finally {
      if (!controller.signal.aborted) setIsSearching(false);
    }
  };

  const handleLocate = () => {
    if (!navigator.geolocation) {
      alert("Trình duyệt không hỗ trợ định vị.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapInstanceRef.current?.setView([pos.coords.latitude, pos.coords.longitude], 14, {
          animate: true,
        });
      },
      () => {
        alert("Không thể lấy vị trí hiện tại. Vui lòng kiểm tra quyền truy cập vị trí.");
      }
    );
  };

  const handleAddCurrentLocation = () => {
    if (isAddingPin) return;
    if (!navigator.geolocation) {
      alert("Trình duyệt không hỗ trợ định vị.");
      return;
    }

    const requestId = ++pinRequestIdRef.current;
    setIsAddingPin(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lon } = pos.coords;
          if (!isMountedRef.current || pinRequestIdRef.current !== requestId) return;
          mapInstanceRef.current?.setView([lat, lon], 15, { animate: true });
          const place = await reverseGeocode(lat, lon);
          if (!isMountedRef.current || pinRequestIdRef.current !== requestId) return;
          onAddStopRef.current(place);
          setIsDropdownOpen(false);
        } finally {
          if (isMountedRef.current && pinRequestIdRef.current === requestId) {
            setIsAddingPin(false);
          }
        }
      },
      () => {
        if (isMountedRef.current && pinRequestIdRef.current === requestId) {
          setIsAddingPin(false);
        }
        alert("Không thể lấy vị trí hiện tại. Vui lòng kiểm tra quyền truy cập vị trí.");
      }
    );
  };

  return (
    <div className="map-stage">
      <div ref={mapContainerRef} className="map-canvas" />

      <div className="map-search-overlay" ref={searchOverlayRef}>
        <form className="map-search-box" onSubmit={handleSearchSubmit}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="map-search-icon"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              if (results.length > 0) setIsDropdownOpen(true);
            }}
            placeholder="Tìm kiếm địa điểm hoặc địa chỉ..."
            aria-label="Tìm kiếm địa điểm trên bản đồ"
          />
          <button
            type="button"
            className="map-search-clear"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#7dd3fc",
              opacity: isAddingPin ? 0.5 : 1,
              cursor: isAddingPin ? "not-allowed" : "pointer",
            }}
            disabled={isAddingPin}
            aria-label="Thêm vị trí đang đứng"
            title="Thêm vị trí đang đứng"
            onClick={handleAddCurrentLocation}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              <circle cx="12" cy="12" r="7" />
            </svg>
          </button>
          {query && (
            <button
              type="button"
              className="map-search-clear"
              aria-label="Xóa tìm kiếm"
              onClick={() => {
                setQuery("");
                setResults([]);
                setIsDropdownOpen(false);
              }}
            >
              ×
            </button>
          )}
        </form>

        <div className="map-search-tags" role="group" aria-label="Lọc nhanh theo loại địa điểm">
          {MAP_SEARCH_TAGS.map((tag) => (
            <button
              key={tag.id}
              type="button"
              className={`map-search-tag ${searchCategory === tag.id ? "is-active" : ""}`}
              onClick={() => setSearchCategory(tag.id)}
            >
              {tag.label}
            </button>
          ))}
        </div>

        {isDropdownOpen && (
          <div className="map-search-dropdown">
            {isSearching && (
              <div className="map-search-status is-loading" role="status" aria-live="polite">
                <span className="rec-spinner" aria-hidden="true" />
                <span>Đang tìm địa điểm...</span>
              </div>
            )}
            {!isSearching && results.length === 0 && (
              <div className="map-search-status">Không tìm thấy địa điểm phù hợp.</div>
            )}
            {!isSearching &&
              results.map((item) => (
                <div key={item.id} className="map-search-item">
                  <div
                    className="map-search-item-info"
                    role="button"
                    tabIndex={0}
                    title="Bấm để xem vị trí trên bản đồ"
                    onClick={() =>
                      mapInstanceRef.current?.setView([item.lat, item.lon], 16, { animate: true })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        mapInstanceRef.current?.setView([item.lat, item.lon], 16, { animate: true });
                      }
                    }}
                  >
                    <div className="map-search-item-head">
                      <span className="map-search-item-name">{item.name}</span>
                      <span className={`space-pill is-${item.spaceType}`}>
                        {item.spaceType === "indoor" ? "Trong nhà" : "Ngoài trời"}
                      </span>
                    </div>
                    <p className="map-search-item-addr">{item.displayName}</p>
                  </div>
                  <button
                    type="button"
                    className="btn-add-result"
                    onClick={() => {
                      onAddStop(item);
                      setIsDropdownOpen(false);
                    }}
                  >
                    + Thêm
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>

      {isAddingPin && <div className="map-pin-status">Đang lấy thông tin địa điểm...</div>}

      <div className="map-controls">
        <button
          type="button"
          className="map-ctrl-btn"
          aria-label="Phóng to"
          title="Phóng to"
          onClick={() => mapInstanceRef.current?.zoomIn()}
        >
          +
        </button>
        <button
          type="button"
          className="map-ctrl-btn"
          aria-label="Thu nhỏ"
          title="Thu nhỏ"
          onClick={() => mapInstanceRef.current?.zoomOut()}
        >
          −
        </button>
        {recommendations && recommendations.length > 0 && (
          <button
            type="button"
            className={`map-ctrl-btn map-ctrl-rec-toggle${showRecommendations ? " is-active" : ""}`}
            aria-pressed={showRecommendations}
            aria-label={showRecommendations ? "Ẩn điểm gợi ý trên bản đồ" : "Hiện điểm gợi ý trên bản đồ"}
            title={showRecommendations ? "Ẩn điểm gợi ý" : "Hiện điểm gợi ý"}
            onClick={() => setShowRecommendations((prev) => !prev)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2 14.9 8.6 22 9.3l-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7Z" />
            </svg>
          </button>
        )}
        {stops.length > 0 && (
          <button
            type="button"
            className="map-ctrl-btn"
            aria-label="Thu gọn toàn lộ trình"
            title="Thu gọn toàn lộ trình"
            onClick={() => {
              const map = mapInstanceRef.current;
              if (!map) return;
              if (stops.length === 1 && stops[0]) {
                map.setView([stops[0].lat, stops[0].lon], 13, { animate: true });
              } else {
                const bounds = L.latLngBounds(stops.map((s) => [s.lat, s.lon] as [number, number]));
                map.fitBounds(bounds, { padding: [56, 56], maxZoom: 14, animate: true });
              }
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          </button>
        )}
        <button
          type="button"
          className="map-ctrl-btn map-ctrl-locate"
          aria-label="Định vị"
          title="Định vị"
          onClick={handleLocate}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            <circle cx="12" cy="12" r="7" />
          </svg>
        </button>
      </div>
    </div>
  );
}

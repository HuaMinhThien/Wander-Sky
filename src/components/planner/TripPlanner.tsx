"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openAuthModal } from "@/components/AuthButton";
import { Header } from "@/components/Header";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { Time24Picker } from "@/components/ui/Time24Picker";
import {
  deleteCloudTrip,
  fetchCommunityRouteAsTrip,
  fetchSharedTrip,
  getCurrentUser,
  listCloudTrips,
  upsertCloudTrip,
  type AuthUserSummary,
} from "@/services/supabaseRoutes";
import {
  fetchRoadRoute,
  getWeather,
  searchOnRoutePlaces,
  type RoadRouteResult,
} from "@/services/weatherApi";
import type {
  PlaceSearchResult,
  RecommendedPlace,
  TransportMode,
  Trip,
  TripStop,
  TripType,
} from "@/types/trip";
import type { WeatherResponse } from "@/types/weather";
import {
  TRANSPORT_LABELS,
  buildGoogleMapsDirectionsUrl,
  computeTripSchedule,
  formatClock,
  formatDistance,
  formatDuration,
  getRouteEstimateNotice,
  haversineKm,
  minDistanceToRouteKm,
  sliceStopWeather,
  type StopWeatherSlice,
} from "@/utils/tripGeometry";
import type { RecCategoryFilter } from "./RouteRecommendations";
import { getWeatherIcon } from "@/utils/weatherStatus";
type PlannerTab = "itinerary" | "recommendations" | "map";

const TripMap = dynamic(() => import("./TripMap").then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="map-stage map-loading">Đang tải bản đồ...</div>,
});
const RouteRecommendations = dynamic(
  () => import("./RouteRecommendations").then((m) => m.RouteRecommendations),
  {
    ssr: false,
    loading: () => (
      <div className="rec-loading" role="status" aria-live="polite">
        <div className="rec-loading-head">
          <span className="rec-spinner" aria-hidden="true" />
          <span>Đang tải gợi ý dọc tuyến...</span>
        </div>
      </div>
    ),
  }
);
const PublishRouteModal = dynamic(
  () => import("./PublishRouteModal").then((m) => m.PublishRouteModal),
  { ssr: false }
);

const TRIPS_STORAGE_KEY = "weather-app-trips";

const TRIP_TYPES: TripType[] = ["Đi chơi", "Hẹn hò", "Nhóm bạn", "Du lịch", "Dạo phố"];
const TRANSPORT_MODES: TransportMode[] = ["car", "motorbike", "bike", "walk"];
const STAY_OPTIONS = [
  { value: 15, label: "15p" },
  { value: 30, label: "30p" },
  { value: 45, label: "45p" },
  { value: 60, label: "1h" },
  { value: 120, label: "2h" },
];
const STAY_SELECT_OPTIONS = STAY_OPTIONS.map((opt) => ({
  value: opt.value,
  label: `Dừng ${opt.label}`,
}));
const TRIP_TYPE_OPTIONS = TRIP_TYPES.map((type) => ({ value: type, label: type }));
const TRANSPORT_MODE_OPTIONS = TRANSPORT_MODES.map((mode) => ({
  value: mode,
  label: TRANSPORT_LABELS[mode],
}));

function getLocalTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createEmptyTrip(): Trip {
  return {
    id: crypto.randomUUID(),
    name: "Chuyến đi mới",
    date: getLocalTodayDate(),
    departureTime: "06:30",
    tripType: "Du lịch",
    transportMode: "car",
    stops: [],
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeStop(raw: unknown): TripStop | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  if (typeof r.name !== "string" || !r.name.trim()) return null;
  if (typeof r.lat !== "number" || !Number.isFinite(r.lat) || r.lat < -90 || r.lat > 90) {
    return null;
  }
  if (typeof r.lon !== "number" || !Number.isFinite(r.lon) || r.lon < -180 || r.lon > 180) {
    return null;
  }
  const stayMinutes =
    typeof r.stayMinutes === "number" && Number.isFinite(r.stayMinutes) && r.stayMinutes >= 0
      ? r.stayMinutes
      : 30;
  const spaceType = r.spaceType === "indoor" || r.spaceType === "outdoor" ? r.spaceType : "outdoor";

  return {
    id: r.id,
    name: r.name.trim(),
    address: typeof r.address === "string" ? r.address : undefined,
    lat: r.lat,
    lon: r.lon,
    stayMinutes,
    spaceType,
  };
}

function sanitizeTrip(raw: unknown): Trip | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  if (!Array.isArray(r.stops)) return null;

  const stops = r.stops.map(sanitizeStop).filter((s): s is TripStop => s !== null);
  const tripType = TRIP_TYPES.includes(r.tripType as TripType)
    ? (r.tripType as TripType)
    : "Du lịch";
  const transportMode = TRANSPORT_MODES.includes(r.transportMode as TransportMode)
    ? (r.transportMode as TransportMode)
    : "car";
  const date =
    typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
      ? r.date
      : getLocalTodayDate();
  const departureTime =
    typeof r.departureTime === "string" && /^\d{2}:\d{2}$/.test(r.departureTime)
      ? r.departureTime
      : "06:30";
  const description =
    typeof r.description === "string" && r.description.trim() ? r.description.trim() : undefined;
  const category =
    typeof r.category === "string" && r.category.trim() ? r.category.trim() : undefined;
  const rawTags = Array.isArray(r.tags)
    ? r.tags
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim())
    : [];

  return {
    id: r.id,
    name: typeof r.name === "string" && r.name.trim() ? r.name : "Chuyến đi chưa đặt tên",
    description,
    category,
    tags: rawTags.length > 0 ? rawTags : undefined,
    date,
    departureTime,
    tripType,
    transportMode,
    stops,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date().toISOString(),
  };
}

function readLocalTripsStorage(): Trip[] {
  try {
    const raw = localStorage.getItem(TRIPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeTrip).filter((t): t is Trip => t !== null);
  } catch {
    return [];
  }
}

function mergeTrips(cloudTrips: Trip[], localTrips: Trip[]): Trip[] {
  const byId = new Map<string, Trip>();
  for (const local of localTrips) {
    byId.set(local.id, local);
  }
  for (const cloud of cloudTrips) {
    const existing = byId.get(cloud.id);
    if (!existing || cloud.updatedAt >= existing.updatedAt) {
      byId.set(cloud.id, {
        ...cloud,
        description: cloud.description ?? existing?.description,
        category: cloud.category ?? existing?.category,
        tags: cloud.tags ?? existing?.tags,
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(textarea);
  return ok;
}

function TransportIcon({ mode }: { mode: TransportMode }) {
  if (mode === "walk") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="13" cy="4" r="2" />
        <path d="m7 21 3-7 2 2 1 5M14 14l-2-5-3 3M12 9l4 2 2 4" />
      </svg>
    );
  }
  if (mode === "bike") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="5.5" cy="17.5" r="3.5" />
        <circle cx="18.5" cy="17.5" r="3.5" />
        <path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm-3 11.5V14l-3-3 4-3 2 3h2" />
      </svg>
    );
  }
  if (mode === "motorbike") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="5" cy="17" r="3" />
        <circle cx="19" cy="17" r="3" />
        <path d="M9 17h6l2-7h-4l-2-3H8l2 5-3 2" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </svg>
  );
}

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

function matchesCategoryFilter(
  category: string | undefined,
  filter: RecCategoryFilter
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

interface SortableStopCardProps {
  stop: TripStop;
  index: number;
  timeLabel: string;
  weatherSlice: StopWeatherSlice | null;
  onChangeStay: (id: string, minutes: number) => void;
  onToggleSpace: (id: string) => void;
  onSwitchIndoor: (id: string) => void;
  onRemove: (id: string) => void;
}

const SortableStopCard = memo(function SortableStopCard({
  stop,
  index,
  timeLabel,
  weatherSlice,
  onChangeStay,
  onToggleSpace,
  onSwitchIndoor,
  onRemove,
}: SortableStopCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stop.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`stop-card${isDragging ? " is-dragging" : ""}`}
    >
      <button
        type="button"
        className="stop-grip"
        aria-label={`Kéo để sắp xếp ${stop.name}`}
        {...attributes}
        {...listeners}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="9" cy="6" r="1.8" />
          <circle cx="15" cy="6" r="1.8" />
          <circle cx="9" cy="12" r="1.8" />
          <circle cx="15" cy="12" r="1.8" />
          <circle cx="9" cy="18" r="1.8" />
          <circle cx="15" cy="18" r="1.8" />
        </svg>
      </button>

      <span className="stop-number">{index + 1}</span>

      <div className="stop-body">
        <div className="stop-top-row">
          <span className="stop-name" title={stop.address ?? stop.name}>
            {stop.name}
          </span>
          <button
            type="button"
            className="stop-remove"
            aria-label={`Xóa ${stop.name}`}
            onClick={() => onRemove(stop.id)}
          >
            ×
          </button>
        </div>

        <div className="stop-meta-row">
          <span className="stop-time">{timeLabel}</span>
          {index > 0 && (
            <GlassSelect<number>
              variant="compact"
              ariaLabel={`Thời gian dừng tại ${stop.name}`}
              value={stop.stayMinutes}
              options={STAY_SELECT_OPTIONS}
              onChange={(minutes) => onChangeStay(stop.id, minutes)}
            />
          )}
          <button
            type="button"
            className={`space-pill is-${stop.spaceType}`}
            onClick={() => onToggleSpace(stop.id)}
            title="Bấm để đổi Trong nhà / Ngoài trời"
          >
            {stop.spaceType === "indoor" ? "Trong nhà" : "Ngoài trời"}
          </button>
          {weatherSlice?.status === "ok" &&
            weatherSlice.weatherCode !== undefined &&
            weatherSlice.temperature !== undefined && (
              <span className="stop-weather-badge" title="Dự báo thời tiết tại giờ đến">
                <img
                  src={getWeatherIcon(weatherSlice.weatherCode)}
                  alt=""
                  width={16}
                  height={16}
                  aria-hidden="true"
                />
                <span>{Math.round(weatherSlice.temperature)}°C</span>
                {weatherSlice.precipitationProbability !== undefined && (
                  <span className="stop-weather-rain">
                    · {weatherSlice.precipitationProbability}%
                  </span>
                )}
              </span>
            )}
          {weatherSlice?.status === "out-of-range" && (
            <span className="stop-weather-note">Ngoài phạm vi dự báo 7 ngày</span>
          )}
        </div>

        {weatherSlice?.alert && (
          <div className="stop-weather-alert" role="status">
            <span>
              ⚠ {weatherSlice.alert.reason}
              {weatherSlice.alert.suggestedHour
                ? ` · Gợi ý: thử khung ${weatherSlice.alert.suggestedHour}`
                : ""}
            </span>
            <button
              type="button"
              className="stop-alert-btn"
              onClick={() => onSwitchIndoor(stop.id)}
            >
              Đổi sang Trong nhà
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

export function TripPlanner() {
  const [trip, setTrip] = useState<Trip>(() => createEmptyTrip());
  const [savedTrips, setSavedTrips] = useState<Trip[]>([]);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [isSavedMenuOpen, setIsSavedMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isNewTripConfirmOpen, setIsNewTripConfirmOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<"saved" | "published" | null>(null);
  const [shareStatus, setShareStatus] = useState<"idle" | "sharing" | "copied">("idle");
  const [storageError, setStorageError] = useState<string | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [roadRoute, setRoadRoute] = useState<{ key: string; data: RoadRouteResult } | null>(null);
  const [weatherCache, setWeatherCache] = useState<Record<string, WeatherResponse | null>>({});
  const [activeTab, setActiveTab] = useState<PlannerTab>("itinerary");
  const [recRadiusMeters, setRecRadiusMeters] = useState<number>(1000);
  const [recCategoryFilter, setRecCategoryFilter] = useState<RecCategoryFilter>("all");
  const [rawRecommendedPlaces, setRawRecommendedPlaces] = useState<PlaceSearchResult[]>([]);
  const [isRecLoading, setIsRecLoading] = useState(false);
  const [highlightedPlaceId, setHighlightedPlaceId] = useState<string | null>(null);

  const savedMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fetchedWeatherKeysRef = useRef<Set<string>>(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const persistTrips = useCallback((next: Trip[]): boolean => {
    try {
      localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(next));
      setSavedTrips(next);
      setStorageError(null);
      return true;
    } catch {
      setStorageError("Không thể lưu vào bộ nhớ trình duyệt (bộ nhớ đầy hoặc bị chặn).");
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const validLocal = readLocalTripsStorage();
    setSavedTrips(validLocal);

    const params = new URLSearchParams(window.location.search);
    const templateId = params.get("template");
    const routeId = params.get("route");
    const previewFrom = params.get("from");
    const previewTo = params.get("to");
    const previewFromLat = Number(params.get("fromLat"));
    const previewFromLon = Number(params.get("fromLon"));
    const previewToLat = Number(params.get("toLat"));
    const previewToLon = Number(params.get("toLon"));
    const previewMode = params.get("mode");
    const previewDate = params.get("date");
    const previewTime = params.get("time");
    const isPreviewTrip =
      params.get("preview") === "1" &&
      Boolean(previewFrom?.trim()) &&
      Boolean(previewTo?.trim()) &&
      [previewFromLat, previewFromLon, previewToLat, previewToLon].every(Number.isFinite) &&
      Math.abs(previewFromLat) <= 90 && Math.abs(previewToLat) <= 90 &&
      Math.abs(previewFromLon) <= 180 && Math.abs(previewToLon) <= 180;

    if (templateId) {
      let adjustedMessage: string | null = null;
      void fetchCommunityRouteAsTrip(templateId, (oldDate, newDate) => {
        adjustedMessage = `Ngày khởi hành của mẫu (${oldDate}) đã qua, đã tự động cập nhật sang hôm nay (${newDate}) để hiển thị dự báo thời tiết.`;
      }).then((loaded) => {
        if (!active) return;
        if (loaded) {
          setTrip(loaded);
          setStorageError(null);
          setTemplateNotice(adjustedMessage);
        } else {
          setStorageError("Không tìm thấy mẫu lộ trình từ cộng đồng.");
        }
      });
    } else if (routeId) {
      void fetchSharedTrip(routeId).then((loaded) => {
        if (!active) return;
        if (loaded) {
          setTrip(loaded);
          setStorageError(null);
        } else {
          setStorageError("Không tìm thấy lộ trình được chia sẻ.");
        }
      });
    } else if (isPreviewTrip) {
      const nextTrip = createEmptyTrip();
      nextTrip.name = `${previewFrom!.trim()} → ${previewTo!.trim()}`;
      nextTrip.date = previewDate && /^\d{4}-\d{2}-\d{2}$/.test(previewDate) ? previewDate : nextTrip.date;
      nextTrip.departureTime = previewTime && /^\d{2}:\d{2}$/.test(previewTime) ? previewTime : nextTrip.departureTime;
      nextTrip.transportMode = TRANSPORT_MODES.includes(previewMode as TransportMode) ? (previewMode as TransportMode) : "car";
      nextTrip.stops = [
        { id: crypto.randomUUID(), name: previewFrom!.trim(), lat: previewFromLat, lon: previewFromLon, stayMinutes: 0, spaceType: "outdoor" },
        { id: crypto.randomUUID(), name: previewTo!.trim(), lat: previewToLat, lon: previewToLon, stayMinutes: 30, spaceType: "outdoor" },
      ];
      setTrip(nextTrip);
    } else if (validLocal[0]) {
      setTrip(validLocal[0]);
    }

    const syncAuthAndCloud = async () => {
      const user = await getCurrentUser();
      if (!active) return;
      setAuthUser(user);
      if (user) {
        const cloudTrips = await listCloudTrips().catch(() => [] as Trip[]);
        if (!active) return;
        const merged = mergeTrips(cloudTrips, readLocalTripsStorage());
        persistTrips(merged);
      }
    };

    void syncAuthAndCloud();
    const handleAuthChanged = () => {
      void syncAuthAndCloud();
    };
    window.addEventListener("weather-app:auth-changed", handleAuthChanged);

    return () => {
      active = false;
      window.removeEventListener("weather-app:auth-changed", handleAuthChanged);
    };
  }, [persistTrips]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (savedMenuRef.current && !savedMenuRef.current.contains(e.target as Node)) {
        setIsSavedMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsSavedMenuOpen(false);
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener("click", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("click", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleCommitSaveTrip = useCallback(
    async (
      savedTrip: Trip,
      options: { publishToCommunity: boolean }
    ) => {
      if (savedTrip.stops.length < 2) {
        setStorageError("Cần ít nhất 2 điểm dừng (điểm bắt đầu 1 và điểm đến 2) để lưu chuyến đi.");
        return;
      }

      const currentLocal = readLocalTripsStorage();
      const nextName = savedTrip.name.trim() || "Chuyến đi chưa đặt tên";
      const existingWithSameId = currentLocal.find((t) => t.id === savedTrip.id);
      const isRenamedCopy =
        existingWithSameId !== undefined &&
        existingWithSameId.name.trim().toLowerCase() !== nextName.toLowerCase();

      let finalized: Trip = {
        ...savedTrip,
        id: isRenamedCopy ? crypto.randomUUID() : savedTrip.id,
        name: nextName,
        updatedAt: new Date().toISOString(),
      };

      const currentUser = authUser ?? (await getCurrentUser());
      if (currentUser) {
        const cloudRes = await upsertCloudTrip(finalized);
        if (cloudRes.ok && cloudRes.id && cloudRes.id !== finalized.id) {
          finalized = { ...finalized, id: cloudRes.id };
        }
      }

      setTrip(finalized);
      const others = readLocalTripsStorage().filter((t) => t.id !== finalized.id);
      if (persistTrips([finalized, ...others])) {
        setSaveFeedback(options.publishToCommunity ? "published" : "saved");
        window.setTimeout(() => setSaveFeedback(null), 2000);
      }
    },
    [authUser, persistTrips]
  );

  const handleShareTrip = async () => {
    if (shareStatus === "sharing") return;
    const currentUser = authUser ?? (await getCurrentUser());
    if (!currentUser) {
      openAuthModal();
      return;
    }

    if (trip.stops.length === 0) {
      setStorageError("Hãy thêm ít nhất 1 điểm dừng trước khi tạo link chia sẻ.");
      return;
    }

    setStorageError(null);
    setShareStatus("sharing");
    try {
      let updated: Trip = {
        ...trip,
        name: trip.name.trim() || "Chuyến đi chưa đặt tên",
        updatedAt: new Date().toISOString(),
      };

      const res = await upsertCloudTrip(updated, { isShared: true });
      if (!res.ok || !res.id) {
        setStorageError(res.error ?? "Không thể tạo link chia sẻ. Vui lòng thử lại.");
        setShareStatus("idle");
        return;
      }

      if (res.id !== updated.id) {
        updated = { ...updated, id: res.id };
      }

      setTrip(updated);
      const others = readLocalTripsStorage().filter((t) => t.id !== updated.id);
      persistTrips([updated, ...others]);

      const shareUrl = `${window.location.origin}/planner?route=${encodeURIComponent(res.id)}`;
      const copied = await copyTextToClipboard(shareUrl);
      if (!copied) {
        setStorageError(`Không thể tự động sao chép. Link chia sẻ: ${shareUrl}`);
        setShareStatus("idle");
        return;
      }

      setShareStatus("copied");
      window.setTimeout(() => setShareStatus("idle"), 2200);
    } catch {
      setStorageError("Không thể tạo link chia sẻ lúc này. Vui lòng thử lại.");
      setShareStatus("idle");
    }
  };

  const handleCreateNew = () => {
    setIsSavedMenuOpen(false);
    setIsMoreMenuOpen(false);
    if (trip.stops.length > 0) {
      setIsNewTripConfirmOpen(true);
      return;
    }
    setTemplateNotice(null);
    setTrip(createEmptyTrip());
  };

  const handleConfirmCreateNew = () => {
    setTemplateNotice(null);
    setTrip(createEmptyTrip());
    setIsNewTripConfirmOpen(false);
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedTrips.filter((t) => t.id !== id);
    persistTrips(next);
    if (trip.id === id) {
      setTrip(next[0] ?? createEmptyTrip());
    }
    void deleteCloudTrip(id);
  };

  const handleAddStop = useCallback((place: PlaceSearchResult, insertAfterIndex?: number) => {
    const newStop: TripStop = {
      id: `${place.id}-${crypto.randomUUID().slice(0, 6)}`,
      name: place.name,
      address: place.displayName,
      lat: place.lat,
      lon: place.lon,
      stayMinutes: 30,
      spaceType: place.spaceType,
    };
    setTrip((prev) => {
      if (
        typeof insertAfterIndex === "number" &&
        insertAfterIndex >= 0 &&
        insertAfterIndex < prev.stops.length
      ) {
        const nextStops = [...prev.stops];
        nextStops.splice(insertAfterIndex + 1, 0, newStop);
        return { ...prev, stops: nextStops };
      }
      return { ...prev, stops: [...prev.stops, newStop] };
    });
  }, []);

  const handleChangeStay = useCallback((id: string, stayMinutes: number) => {
    setTrip((prev) => ({
      ...prev,
      stops: prev.stops.map((s) => (s.id === id ? { ...s, stayMinutes } : s)),
    }));
  }, []);

  const handleToggleSpace = useCallback((id: string) => {
    setTrip((prev) => ({
      ...prev,
      stops: prev.stops.map((s) =>
        s.id === id
          ? { ...s, spaceType: s.spaceType === "indoor" ? "outdoor" : "indoor" }
          : s
      ),
    }));
  }, []);

  const handleSwitchIndoor = useCallback((id: string) => {
    setTrip((prev) => ({
      ...prev,
      stops: prev.stops.map((s) => (s.id === id ? { ...s, spaceType: "indoor" } : s)),
    }));
  }, []);

  const handleRemoveStop = useCallback((id: string) => {
    setTrip((prev) => ({
      ...prev,
      stops: prev.stops.filter((s) => s.id !== id),
    }));
  }, []);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setTrip((prev) => {
      const oldIndex = prev.stops.findIndex((s) => s.id === active.id);
      const newIndex = prev.stops.findIndex((s) => s.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return { ...prev, stops: arrayMove(prev.stops, oldIndex, newIndex) };
    });
  };

  const stopsRef = useRef(trip.stops);
  stopsRef.current = trip.stops;

  // Only the public OSRM driving endpoint is configured, so the route key intentionally
  // excludes transport mode to reuse the shared driving geometry and avoid redundant requests.
  const routeKey = useMemo(
    () => trip.stops.map((s) => `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`).join(";"),
    [trip.stops]
  );

  useEffect(() => {
    const activeStops = stopsRef.current;
    if (activeStops.length < 2) {
      setRoadRoute(null);
      return;
    }

    const controller = new AbortController();
    fetchRoadRoute(activeStops, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setRoadRoute(data ? { key: routeKey, data } : null);
      }
    });

    return () => controller.abort();
  }, [routeKey]);

  useEffect(() => {
    for (const stop of trip.stops) {
      const key = coordKey(stop.lat, stop.lon);
      if (fetchedWeatherKeysRef.current.has(key)) continue;
      fetchedWeatherKeysRef.current.add(key);

      getWeather(String(stop.lat), String(stop.lon)).then((data) => {
        if (!data) {
          fetchedWeatherKeysRef.current.delete(key);
        }
        setWeatherCache((prev) => ({ ...prev, [key]: data }));
      });
    }
  }, [trip.stops]);

  const activeRoadRoute = roadRoute?.key === routeKey ? roadRoute.data : null;
  const hasRoadRoute = Boolean(activeRoadRoute?.path && activeRoadRoute.path.length >= 2);

  const recWaypoints = useMemo(() => {
    if (trip.stops.length < 2) return [];
    if (activeRoadRoute?.path && activeRoadRoute.path.length >= 2) {
      return activeRoadRoute.path.map(([lat, lon]) => ({ lat, lon }));
    }
    return trip.stops.map((s) => ({ lat: s.lat, lon: s.lon }));
  }, [trip.stops, activeRoadRoute]);

  const recWaypointsRef = useRef(recWaypoints);
  recWaypointsRef.current = recWaypoints;
  const recRadiusRef = useRef(recRadiusMeters);
  recRadiusRef.current = recRadiusMeters;

  const recRouteSignature = useMemo(
    () =>
      `${recRadiusMeters}@${hasRoadRoute ? "road" : "air"}@${trip.stops
        .map((s) => `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`)
        .join(";")}`,
    [recRadiusMeters, hasRoadRoute, trip.stops]
  );

  useEffect(() => {
    const activeWaypoints = recWaypointsRef.current;
    if (trip.stops.length < 2 || activeWaypoints.length === 0) {
      setRawRecommendedPlaces([]);
      setIsRecLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsRecLoading(true);

    const timer = window.setTimeout(() => {
      searchOnRoutePlaces(recWaypointsRef.current, recRadiusRef.current, controller.signal)
        .then((places) => {
          if (!controller.signal.aborted) {
            setRawRecommendedPlaces(places);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsRecLoading(false);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [recRouteSignature, trip.stops.length]);

  const schedule = useMemo(
    () =>
      computeTripSchedule(
        trip.stops,
        trip.departureTime,
        trip.transportMode,
        activeRoadRoute?.legs
      ),
    [trip.stops, trip.departureTime, trip.transportMode, activeRoadRoute]
  );

  const recommendations = useMemo<RecommendedPlace[]>(() => {
    if (trip.stops.length < 2 || rawRecommendedPlaces.length === 0) return [];

    const maxKm = recRadiusMeters / 1000;
    const routePath = activeRoadRoute?.path;
    const ranked: RecommendedPlace[] = [];

    for (const place of rawRecommendedPlaces) {
      if (!matchesCategoryFilter(place.category, recCategoryFilter)) continue;

      const isDuplicateStop = trip.stops.some(
        (s) =>
          s.id === place.id ||
          s.id.startsWith(`${place.id}-`) ||
          haversineKm(s.lat, s.lon, place.lat, place.lon) < 0.08
      );
      if (isDuplicateStop) continue;

      const { distanceKm, insertAfterIndex } = minDistanceToRouteKm(
        place.lat,
        place.lon,
        trip.stops,
        routePath
      );
      if (distanceKm > maxKm) continue;

      const baseEta = schedule.stopEtaMinutes[insertAfterIndex] ?? 0;
      const stayOffset =
        insertAfterIndex === 0 ? 0 : (trip.stops[insertAfterIndex]?.stayMinutes ?? 0);
      const legHalfTravel = Math.round((schedule.legs[insertAfterIndex]?.travelMinutes ?? 0) / 2);
      const etaMinutes = baseEta + stayOffset + legHalfTravel;
      const estimatedArrivalTime = formatClock(etaMinutes);

      const { label: timeSlotLabel, matched: timeMatched } = evaluateTimeSlot(
        etaMinutes,
        place.category
      );

      const segStop = trip.stops[insertAfterIndex] ?? trip.stops[0]!;
      const nextStop = trip.stops[insertAfterIndex + 1];
      const weather =
        weatherCache[coordKey(segStop.lat, segStop.lon)] ??
        (nextStop ? weatherCache[coordKey(nextStop.lat, nextStop.lon)] : null);

      const outdoorCheck = sliceStopWeather(weather?.hourly, trip.date, etaMinutes, "outdoor");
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
      const weatherScore = weatherCompatible
        ? hasBadWeather && place.spaceType === "indoor"
          ? 30
          : 20
        : -25;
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
  }, [
    rawRecommendedPlaces,
    trip.stops,
    trip.date,
    activeRoadRoute,
    recRadiusMeters,
    recCategoryFilter,
    schedule,
    weatherCache,
  ]);

  useEffect(() => {
    if (highlightedPlaceId && !recommendations.some((r) => r.place.id === highlightedPlaceId)) {
      setHighlightedPlaceId(null);
    }
  }, [highlightedPlaceId, recommendations]);

  const stopIds = useMemo(() => trip.stops.map((s) => s.id), [trip.stops]);

  const stopWeatherSlices = useMemo(
    () =>
      trip.stops.map((stop, idx) => {
        const weather = weatherCache[coordKey(stop.lat, stop.lon)];
        return sliceStopWeather(
          weather?.hourly,
          trip.date,
          schedule.stopEtaMinutes[idx] ?? 0,
          stop.spaceType
        );
      }),
    [trip.stops, weatherCache, trip.date, schedule.stopEtaMinutes]
  );

  const availableTrips = useMemo(
    () => [trip, ...savedTrips.filter((t) => t.id !== trip.id)],
    [trip, savedTrips]
  );

  const googleMapsUrl = useMemo(
    () => buildGoogleMapsDirectionsUrl(trip.stops, trip.transportMode),
    [trip.stops, trip.transportMode]
  );

  const focusMapSearch = () => {
    setActiveTab("map");
    window.setTimeout(() => {
      searchInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      searchInputRef.current?.focus();
    }, 180);
  };

  return (
    <>
      <Header />

      <main className="planner-main">
        <section className="planner-title-row">
          <div className="planner-title-left">
            <span className="planner-eyebrow">LẬP LỘ TRÌNH</span>
            <input
              type="text"
              className="planner-title-input"
              value={trip.name}
              aria-label="Tên chuyến đi"
              placeholder="Nhập tên chuyến đi..."
              onChange={(e) => setTrip((prev) => ({ ...prev, name: e.target.value }))}
            />

            <div className="planner-meta-chips">
              <label className="meta-chip">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="18" height="18" x="3" y="4" rx="2" />
                  <path d="M16 2v4M8 2v4M3 10h18" />
                </svg>
                <input
                  type="date"
                  aria-label="Ngày xuất phát"
                  value={trip.date}
                  onChange={(e) => {
                    setTemplateNotice(null);
                    setTrip((prev) => ({ ...prev, date: e.target.value }));
                  }}
                />
              </label>

              <Time24Picker
                value={trip.departureTime}
                onChange={(nextHHMM) =>
                  setTrip((prev) => ({ ...prev, departureTime: nextHHMM }))
                }
                ariaLabel="Giờ xuất phát"
                prefixLabel="Xuất phát"
              />

              <GlassSelect<TripType>
                variant="chip"
                ariaLabel="Loại hình chuyến đi"
                value={trip.tripType}
                options={TRIP_TYPE_OPTIONS}
                onChange={(nextType) => setTrip((prev) => ({ ...prev, tripType: nextType }))}
                leadingIcon={
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2Z" />
                  </svg>
                }
              />

              <GlassSelect<TransportMode>
                variant="chip"
                ariaLabel="Phương tiện di chuyển"
                value={trip.transportMode}
                options={TRANSPORT_MODE_OPTIONS}
                onChange={(nextMode) =>
                  setTrip((prev) => ({ ...prev, transportMode: nextMode }))
                }
                leadingIcon={<TransportIcon mode={trip.transportMode} />}
              />
            </div>
          </div>

          <div className="planner-actions">
            <div className="saved-trips-wrap" ref={savedMenuRef}>
              <button
                type="button"
                className="btn-secondary-glass btn-saved-trips"
                aria-expanded={isSavedMenuOpen}
                aria-label={`Chuyến đi đã lưu (${savedTrips.length})`}
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsSavedMenuOpen((prev) => !prev);
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
                </svg>
                <span className="btn-saved-label-full">Chuyến đi đã lưu ({savedTrips.length})</span>
                <span className="btn-saved-label-short" aria-hidden="true">{savedTrips.length}</span>
              </button>

              {isSavedMenuOpen && (
                <div className="saved-trips-dropdown">
                  {savedTrips.length === 0 ? (
                    <p className="saved-trips-empty">Chưa có chuyến đi nào được lưu.</p>
                  ) : (
                    savedTrips.map((item) => (
                      <div
                        key={item.id}
                        className={`saved-trip-item${item.id === trip.id ? " is-current" : ""}`}
                      >
                        <button
                          type="button"
                          className="saved-trip-select"
                          onClick={() => {
                            setTemplateNotice(null);
                            setTrip(item);
                            setIsSavedMenuOpen(false);
                          }}
                        >
                          <span className="saved-trip-name">{item.name}</span>
                          <span className="saved-trip-meta">
                            {item.date} · {item.departureTime} · {item.stops.length} điểm
                          </span>
                        </button>
                        <button
                          type="button"
                          className="saved-trip-delete"
                          aria-label={`Xóa chuyến đi ${item.name}`}
                          onClick={() => handleDeleteSaved(item.id)}
                        >
                          ×
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn-secondary-glass planner-desktop-action"
              onClick={handleCreateNew}
            >
              + Tạo mới
            </button>

            <button
              type="button"
              className="btn-secondary-glass planner-desktop-action"
              disabled={!googleMapsUrl}
              title={
                googleMapsUrl
                  ? "Mở lộ trình chỉ đường trên Google Maps"
                  : "Cần ít nhất 2 điểm dừng để mở Google Maps"
              }
              onClick={() => {
                if (googleMapsUrl) {
                  window.open(googleMapsUrl, "_blank", "noopener,noreferrer");
                }
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>Mở Google Maps</span>
            </button>

            <button
              type="button"
              className="btn-secondary-glass btn-share-route planner-desktop-action"
              onClick={() => void handleShareTrip()}
              disabled={shareStatus === "sharing"}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              <span>
                {shareStatus === "copied"
                  ? "Đã copy link ✓"
                  : shareStatus === "sharing"
                    ? "Đang tạo link..."
                    : "Chia sẻ"}
              </span>
            </button>

            <div className="planner-more-wrap" ref={moreMenuRef}>
              <button
                type="button"
                className="btn-secondary-glass planner-more-trigger"
                aria-haspopup="menu"
                aria-expanded={isMoreMenuOpen}
                aria-label="Thao tác khác"
                title="Thao tác khác"
                onClick={() => {
                  setIsSavedMenuOpen(false);
                  setIsMoreMenuOpen((prev) => !prev);
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.9" />
                  <circle cx="12" cy="12" r="1.9" />
                  <circle cx="19" cy="12" r="1.9" />
                </svg>
              </button>

              {isMoreMenuOpen && (
                <div className="planner-more-menu" role="menu" aria-label="Thao tác phụ">
                  <button
                    type="button"
                    role="menuitem"
                    className="planner-more-item"
                    onClick={handleCreateNew}
                  >
                    + Tạo mới
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="planner-more-item"
                    disabled={!googleMapsUrl}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      if (googleMapsUrl) {
                        window.open(googleMapsUrl, "_blank", "noopener,noreferrer");
                      }
                    }}
                  >
                    Mở Google Maps
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="planner-more-item"
                    disabled={shareStatus === "sharing"}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      void handleShareTrip();
                    }}
                  >
                    {shareStatus === "copied"
                      ? "Đã copy link ✓"
                      : shareStatus === "sharing"
                        ? "Đang tạo link..."
                        : "Chia sẻ liên kết"}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn-primary-indigo btn-save-cta"
              disabled={trip.stops.length < 2}
              title={
                trip.stops.length < 2
                  ? "Cần ít nhất 2 điểm dừng (điểm bắt đầu 1 và điểm đến 2) để lưu chuyến đi"
                  : "Lưu hoặc đăng chuyến đi"
              }
              onClick={() => {
                if (trip.stops.length < 2) {
                  setStorageError("Cần ít nhất 2 điểm dừng (điểm bắt đầu 1 và điểm đến 2) để lưu chuyến đi.");
                  return;
                }
                setStorageError(null);
                setIsSaveModalOpen(true);
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
              </svg>
              <span>
                {saveFeedback === "published"
                  ? "Đã đăng ✓"
                  : saveFeedback === "saved"
                    ? "Đã lưu ✓"
                    : "Lưu chuyến đi"}
              </span>
            </button>
          </div>
        </section>

        {templateNotice && (
          <div className="planner-template-notice" role="status">
            <span>{templateNotice}</span>
            <button
              type="button"
              className="planner-notice-close"
              onClick={() => setTemplateNotice(null)}
              aria-label="Đóng thông báo"
            >
              ×
            </button>
          </div>
        )}

        {storageError && (
          <p className="planner-storage-error" role="alert">
            {storageError}
          </p>
        )}

        <div className="planner-mobile-tabs" role="tablist" aria-label="Chế độ xem lập lộ trình">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "itinerary"}
            className={`planner-mobile-tab ${activeTab === "itinerary" ? "is-active" : ""}`}
            onClick={() => setActiveTab("itinerary")}
          >
            Lộ trình ({trip.stops.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "recommendations"}
            className={`planner-mobile-tab ${activeTab === "recommendations" ? "is-active" : ""}`}
            onClick={() => setActiveTab("recommendations")}
          >
            Gợi ý
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "map"}
            className={`planner-mobile-tab ${activeTab === "map" ? "is-active" : ""}`}
            onClick={() => setActiveTab("map")}
          >
            Bản đồ
          </button>
        </div>

        <section className="planner-workspace" data-mobile-tab={activeTab}>
          <aside className="route-panel">
            <div className="route-panel-tabs" role="tablist" aria-label="Bảng lộ trình và gợi ý">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab !== "recommendations"}
                className={`route-panel-tab ${activeTab !== "recommendations" ? "is-active" : ""}`}
                onClick={() => setActiveTab("itinerary")}
              >
                Lộ trình ({trip.stops.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "recommendations"}
                className={`route-panel-tab ${activeTab === "recommendations" ? "is-active" : ""}`}
                onClick={() => setActiveTab("recommendations")}
              >
                Gợi ý dọc đường
              </button>
            </div>

            {activeTab === "recommendations" ? (
              <RouteRecommendations
                recommendations={recommendations}
                stopsCount={trip.stops.length}
                hasRoadRoute={hasRoadRoute}
                transportMode={trip.transportMode}
                radiusMeters={recRadiusMeters}
                categoryFilter={recCategoryFilter}
                isLoading={isRecLoading}
                highlightedPlaceId={highlightedPlaceId}
                onChangeRadius={setRecRadiusMeters}
                onChangeCategory={setRecCategoryFilter}
                onHoverPlace={setHighlightedPlaceId}
                onAddStop={handleAddStop}
              />
            ) : (
              <>
                <div className="route-panel-header">
                  <h2>Lộ trình</h2>
                  <span className="route-count-badge">{trip.stops.length} điểm</span>
                </div>

                <div className="route-timeline">
                  {trip.stops.length === 0 ? (
                    <div className="route-empty">
                      <p>Chưa có điểm dừng nào.</p>
                      <span>Tìm kiếm trên bản đồ hoặc bấm trực tiếp vào bản đồ để thêm điểm.</span>
                    </div>
                  ) : (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEnd}
                    >
                      <SortableContext
                        items={stopIds}
                        strategy={verticalListSortingStrategy}
                      >
                        {trip.stops.map((stop, idx) => {
                          const leg = schedule.legs[idx];
                          const weatherSlice = stopWeatherSlices[idx] ?? null;
                          return (
                            <div key={stop.id} className="timeline-node">
                              <SortableStopCard
                                stop={stop}
                                index={idx}
                                timeLabel={schedule.stopLabels[idx] ?? ""}
                                weatherSlice={weatherSlice}
                                onChangeStay={handleChangeStay}
                                onToggleSpace={handleToggleSpace}
                                onSwitchIndoor={handleSwitchIndoor}
                                onRemove={handleRemoveStop}
                              />

                              {leg && (
                                <div className="route-leg">
                                  <span className="route-leg-line" aria-hidden="true" />
                                  <span className="route-leg-info">
                                    <TransportIcon mode={trip.transportMode} />
                                    <span className="route-leg-distance">
                                      {formatDistance(leg.distanceKm)}
                                    </span>
                                    <span className="route-leg-sep" aria-hidden="true">·</span>
                                    <span className="route-leg-duration">
                                      ~{formatDuration(leg.travelMinutes)}
                                    </span>
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </SortableContext>
                    </DndContext>
                  )}
                </div>

                <button type="button" className="btn-add-stop-dashed" onClick={focusMapSearch}>
                  + Thêm điểm dừng hoặc chọn trên bản đồ
                </button>

                {trip.stops.length === 1 && (
                  <p className="route-min-hint">
                    Thêm ít nhất 1 điểm nữa để vẽ tuyến đường, lưu chuyến đi và mở Google Maps.
                  </p>
                )}

                <div className="route-summary">
                  <div className="summary-stat">
                    <span className="summary-label">Quãng đường</span>
                    <strong className="summary-value">
                      {trip.stops.length >= 2 ? formatDistance(schedule.totalDistanceKm) : "0 km"}
                    </strong>
                  </div>
                  <div className="summary-stat">
                    <span className="summary-label">Tổng thời lượng</span>
                    <strong className="summary-value">
                      {trip.stops.length >= 2 ? `~${formatDuration(schedule.totalDurationMinutes)}` : "0p"}
                    </strong>
                    {trip.stops.length >= 2 && schedule.totalStayMinutes > 0 && (
                      <span className="summary-breakdown">
                        Đi ~{formatDuration(schedule.totalTravelMinutes)} · Dừng {formatDuration(schedule.totalStayMinutes)}
                      </span>
                    )}
                  </div>
                  <div className="summary-stat">
                    <span className="summary-label">Điểm dừng</span>
                    <strong className="summary-value">{trip.stops.length} điểm</strong>
                  </div>
                </div>

                {trip.stops.length >= 2 && (
                  <p className="route-estimate-note" role="note">
                    {getRouteEstimateNotice(trip.transportMode, Boolean(activeRoadRoute))}
                  </p>
                )}
              </>
            )}
          </aside>

          <TripMap
            stops={trip.stops}
            routePath={activeRoadRoute?.path}
            recommendations={recommendations}
            highlightedPlaceId={highlightedPlaceId}
            onHoverPlace={setHighlightedPlaceId}
            onAddStop={handleAddStop}
            searchInputRef={searchInputRef}
            isVisible={activeTab === "map"}
          />
        </section>
      </main>

      {isSaveModalOpen && (
        <PublishRouteModal
          isOpen={isSaveModalOpen}
          onClose={() => setIsSaveModalOpen(false)}
          mode="save"
          initialTrip={trip}
          availableTrips={availableTrips}
          weatherCache={weatherCache}
          roadLegs={activeRoadRoute?.legs}
          onSaveLocalTrip={handleCommitSaveTrip}
          onRequireAuth={openAuthModal}
        />
      )}

      {isNewTripConfirmOpen && (
        <div
          className="route-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-trip-confirm-title"
          onClick={() => setIsNewTripConfirmOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setIsNewTripConfirmOpen(false);
          }}
        >
          <div
            className="route-modal-card confirm-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="confirm-modal-head">
              <span className="confirm-modal-icon" aria-hidden="true">!</span>
              <div>
                <h2 id="new-trip-confirm-title" className="confirm-modal-title">
                  Tạo chuyến đi mới?
                </h2>
                <p className="confirm-modal-desc">
                  Lộ trình hiện tại đang có <strong>{trip.stops.length} điểm dừng</strong>. Nếu tạo mới, toàn bộ các điểm chưa lưu sẽ bị xóa khỏi bảng lập lộ trình.
                </p>
              </div>
            </div>
            <div className="confirm-modal-actions">
              <button
                type="button"
                className="btn-secondary-glass"
                autoFocus
                onClick={() => setIsNewTripConfirmOpen(false)}
              >
                Hủy, giữ lại
              </button>
              <button
                type="button"
                className="btn-danger-glass"
                onClick={handleConfirmCreateNew}
              >
                Xóa &amp; tạo mới
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

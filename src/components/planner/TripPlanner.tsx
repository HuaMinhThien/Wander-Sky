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
import { useEffect, useMemo, useRef, useState } from "react";
import { Header } from "@/components/Header";
import { fetchRoadRoute, getWeather, type RoadRouteResult } from "@/services/weatherApi";
import type { PlaceSearchResult, TransportMode, Trip, TripStop, TripType } from "@/types/trip";
import type { WeatherResponse } from "@/types/weather";
import {
  TRANSPORT_LABELS,
  computeTripSchedule,
  formatDistance,
  formatDuration,
  sliceStopWeather,
  type StopWeatherSlice,
} from "@/utils/tripGeometry";
import { getWeatherIcon } from "@/utils/weatherStatus";

const TripMap = dynamic(() => import("./TripMap").then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="map-stage map-loading">Đang tải bản đồ...</div>,
});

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

  return {
    id: r.id,
    name: typeof r.name === "string" && r.name.trim() ? r.name : "Chuyến đi chưa đặt tên",
    date,
    departureTime,
    tripType,
    transportMode,
    stops,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date().toISOString(),
  };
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

function SortableStopCard({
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
            <select
              className="stop-stay-select"
              aria-label={`Thời gian dừng tại ${stop.name}`}
              value={stop.stayMinutes}
              onChange={(e) => onChangeStay(stop.id, Number(e.target.value))}
            >
              {STAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Dừng {opt.label}
                </option>
              ))}
            </select>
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
}

export function TripPlanner() {
  const [trip, setTrip] = useState<Trip>(() => createEmptyTrip());
  const [savedTrips, setSavedTrips] = useState<Trip[]>([]);
  const [isSavedMenuOpen, setIsSavedMenuOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [roadRoute, setRoadRoute] = useState<{ key: string; data: RoadRouteResult } | null>(null);
  const [weatherCache, setWeatherCache] = useState<Record<string, WeatherResponse | null>>({});

  const savedMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fetchedWeatherKeysRef = useRef<Set<string>>(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TRIPS_STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.map(sanitizeTrip).filter((t): t is Trip => t !== null);
        setSavedTrips(valid);
        if (valid[0]) {
          setTrip(valid[0]);
        }
      }
    } catch {
      setSavedTrips([]);
    }
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (savedMenuRef.current && !savedMenuRef.current.contains(e.target as Node)) {
        setIsSavedMenuOpen(false);
      }
    };
    document.addEventListener("click", handleOutside);
    return () => document.removeEventListener("click", handleOutside);
  }, []);

  const persistTrips = (next: Trip[]): boolean => {
    try {
      localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(next));
      setSavedTrips(next);
      setStorageError(null);
      return true;
    } catch {
      setStorageError("Không thể lưu vào bộ nhớ trình duyệt (bộ nhớ đầy hoặc bị chặn).");
      return false;
    }
  };

  const handleSaveTrip = () => {
    const updated: Trip = {
      ...trip,
      name: trip.name.trim() || "Chuyến đi chưa đặt tên",
      updatedAt: new Date().toISOString(),
    };
    setTrip(updated);
    const others = savedTrips.filter((t) => t.id !== updated.id);
    if (persistTrips([updated, ...others])) {
      setSaveFeedback(true);
      window.setTimeout(() => setSaveFeedback(false), 1800);
    }
  };

  const handleCreateNew = () => {
    setTrip(createEmptyTrip());
    setIsSavedMenuOpen(false);
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedTrips.filter((t) => t.id !== id);
    persistTrips(next);
    if (trip.id === id) {
      setTrip(next[0] ?? createEmptyTrip());
    }
  };

  const handleAddStop = (place: PlaceSearchResult) => {
    const newStop: TripStop = {
      id: `${place.id}-${crypto.randomUUID().slice(0, 6)}`,
      name: place.name,
      address: place.displayName,
      lat: place.lat,
      lon: place.lon,
      stayMinutes: 30,
      spaceType: place.spaceType,
    };
    setTrip((prev) => ({ ...prev, stops: [...prev.stops, newStop] }));
  };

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

  const routeKey = useMemo(
    () =>
      `${trip.transportMode}:${trip.stops.map((s) => `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`).join(";")}`,
    [trip.stops, trip.transportMode]
  );

  useEffect(() => {
    if (trip.stops.length < 2) {
      setRoadRoute(null);
      return;
    }

    const controller = new AbortController();
    fetchRoadRoute(trip.stops, trip.transportMode, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setRoadRoute(data ? { key: routeKey, data } : null);
      }
    });

    return () => controller.abort();
  }, [routeKey, trip.stops, trip.transportMode]);

  useEffect(() => {
    for (const stop of trip.stops) {
      const key = coordKey(stop.lat, stop.lon);
      if (fetchedWeatherKeysRef.current.has(key)) continue;
      fetchedWeatherKeysRef.current.add(key);

      getWeather(String(stop.lat), String(stop.lon)).then((data) => {
        setWeatherCache((prev) => ({ ...prev, [key]: data }));
      });
    }
  }, [trip.stops]);

  const activeRoadRoute = roadRoute?.key === routeKey ? roadRoute.data : null;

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

  const focusMapSearch = () => {
    searchInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => searchInputRef.current?.focus(), 180);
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
                  onChange={(e) => setTrip((prev) => ({ ...prev, date: e.target.value }))}
                />
              </label>

              <label className="meta-chip">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>Xuất phát</span>
                <input
                  type="time"
                  aria-label="Giờ xuất phát"
                  value={trip.departureTime}
                  onChange={(e) => setTrip((prev) => ({ ...prev, departureTime: e.target.value }))}
                />
              </label>

              <label className="meta-chip">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2Z" />
                </svg>
                <select
                  aria-label="Loại hình chuyến đi"
                  value={trip.tripType}
                  onChange={(e) =>
                    setTrip((prev) => ({ ...prev, tripType: e.target.value as TripType }))
                  }
                >
                  {TRIP_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>

              <label className="meta-chip">
                <TransportIcon mode={trip.transportMode} />
                <select
                  aria-label="Phương tiện di chuyển"
                  value={trip.transportMode}
                  onChange={(e) =>
                    setTrip((prev) => ({ ...prev, transportMode: e.target.value as TransportMode }))
                  }
                >
                  {TRANSPORT_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {TRANSPORT_LABELS[mode]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="planner-actions">
            <div className="saved-trips-wrap" ref={savedMenuRef}>
              <button
                type="button"
                className="btn-secondary-glass"
                aria-expanded={isSavedMenuOpen}
                onClick={() => setIsSavedMenuOpen((prev) => !prev)}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
                </svg>
                <span>Chuyến đi đã lưu ({savedTrips.length})</span>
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
                            setTrip(item);
                            setIsSavedMenuOpen(false);
                          }}
                        >
                          <span className="saved-trip-name">{item.name}</span>
                          <span className="saved-trip-meta">
                            {item.date} · {item.stops.length} điểm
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

            <button type="button" className="btn-secondary-glass" onClick={handleCreateNew}>
              + Tạo mới
            </button>

            <button type="button" className="btn-primary-indigo" onClick={handleSaveTrip}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
              </svg>
              <span>{saveFeedback ? "Đã lưu ✓" : "Lưu chuyến đi"}</span>
            </button>
          </div>
        </section>

        {storageError && (
          <p className="planner-storage-error" role="alert">
            {storageError}
          </p>
        )}

        <section className="planner-workspace">
          <aside className="route-panel">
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
                    items={trip.stops.map((s) => s.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {trip.stops.map((stop, idx) => {
                      const leg = schedule.legs[idx];
                      const weather = weatherCache[coordKey(stop.lat, stop.lon)];
                      const weatherSlice = sliceStopWeather(
                        weather?.hourly,
                        trip.date,
                        schedule.stopEtaMinutes[idx] ?? 0,
                        stop.spaceType
                      );
                      return (
                        <div key={stop.id} className="timeline-node">
                          <SortableStopCard
                            stop={stop}
                            index={idx}
                            timeLabel={schedule.stopLabels[idx] ?? ""}
                            weatherSlice={weatherSlice}
                            onChangeStay={(id, stayMinutes) =>
                              setTrip((prev) => ({
                                ...prev,
                                stops: prev.stops.map((s) =>
                                  s.id === id ? { ...s, stayMinutes } : s
                                ),
                              }))
                            }
                            onToggleSpace={(id) =>
                              setTrip((prev) => ({
                                ...prev,
                                stops: prev.stops.map((s) =>
                                  s.id === id
                                    ? {
                                        ...s,
                                        spaceType: s.spaceType === "indoor" ? "outdoor" : "indoor",
                                      }
                                    : s
                                ),
                              }))
                            }
                            onSwitchIndoor={(id) =>
                              setTrip((prev) => ({
                                ...prev,
                                stops: prev.stops.map((s) =>
                                  s.id === id ? { ...s, spaceType: "indoor" } : s
                                ),
                              }))
                            }
                            onRemove={(id) =>
                              setTrip((prev) => ({
                                ...prev,
                                stops: prev.stops.filter((s) => s.id !== id),
                              }))
                            }
                          />

                          {leg && (
                            <div className="route-leg">
                              <span className="route-leg-line" aria-hidden="true" />
                              <span className="route-leg-info">
                                <TransportIcon mode={trip.transportMode} />
                                {formatDistance(leg.distanceKm)} · {formatDuration(leg.travelMinutes)}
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

            <div className="route-summary">
              <div className="summary-stat">
                <span className="summary-label">Quãng đường</span>
                <strong className="summary-value">
                  {trip.stops.length >= 2 ? formatDistance(schedule.totalDistanceKm) : "0 km"}
                </strong>
              </div>
              <div className="summary-stat">
                <span className="summary-label">Thời gian đi</span>
                <strong className="summary-value">
                  {trip.stops.length >= 2 ? formatDuration(schedule.totalTravelMinutes) : "0p"}
                </strong>
              </div>
              <div className="summary-stat">
                <span className="summary-label">Điểm dừng</span>
                <strong className="summary-value">{trip.stops.length} điểm</strong>
              </div>
            </div>
          </aside>

          <TripMap
            stops={trip.stops}
            routePath={activeRoadRoute?.path}
            onAddStop={handleAddStop}
            searchInputRef={searchInputRef}
          />
        </section>
      </main>
    </>
  );
}

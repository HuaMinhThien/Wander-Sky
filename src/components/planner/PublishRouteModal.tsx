"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import "@/app/planner/planner.css";
import { openAuthModal } from "@/components/AuthButton";
import { GlassSelect } from "@/components/ui/GlassSelect";
import {
  getCurrentUser,
  publishCommunityRoute,
  type AuthUserSummary,
} from "@/services/supabaseRoutes";
import { getWeather } from "@/services/weatherApi";
import {
  PUBLISH_CATEGORIES,
  SUGGESTED_COMMUNITY_TAGS,
  type CommunityRoute,
  type CommunityStopWeatherPreview,
} from "@/types/community";
import type { Trip, TripType } from "@/types/trip";
import type { WeatherResponse } from "@/types/weather";
import {
  TRANSPORT_LABELS,
  computeTripSchedule,
  formatDistance,
  formatDuration,
  getRouteEstimateNotice,
  sliceStopWeather,
  type StopWeatherSlice,
} from "@/utils/tripGeometry";
import { getWeatherIcon } from "@/utils/weatherStatus";

export interface PublishRouteModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableTrips?: Trip[];
  initialTrip?: Trip | null;
  onRequireAuth?: () => void;
  onPublished?: (route: CommunityRoute) => void;
  mode?: "save" | "publish";
  weatherCache?: Record<string, WeatherResponse | null>;
  roadLegs?: import("@/utils/tripGeometry").LegSummary[];
  onSaveLocalTrip?: (
    savedTrip: Trip,
    options: { publishToCommunity: boolean; includeWeatherSnapshot: boolean }
  ) => Promise<void> | void;
}

const MAX_TAGS = 8;

function coordKey(lat: number, lon: number): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}

function formatClock24(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function defaultCategoryForTrip(trip: Trip): string {
  if (
    trip.category &&
    (PUBLISH_CATEGORIES as readonly string[]).includes(trip.category)
  ) {
    return trip.category;
  }
  const map: Partial<Record<TripType, string>> = {
    "Hẹn hò": "Hẹn hò & Chill",
    "Nhóm bạn": "Nhóm bạn",
    "Dạo phố": "Cuối tuần",
  };
  return map[trip.tripType] ?? "Road trip";
}

function normalizeTag(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return null;
  const withHash = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
  return withHash.length > 1 ? withHash.slice(0, 32) : null;
}

function computeWeatherFitScore(
  slices: Array<StopWeatherSlice | null>,
  stopsCount: number
): number {
  if (stopsCount === 0) return 90;
  const okSlices = slices.filter(
    (s): s is StopWeatherSlice & { status: "ok" } => s?.status === "ok"
  );
  if (okSlices.length === 0) return 92;

  let score = 100;
  for (const slice of okSlices) {
    if (slice.alert) {
      score -= 18;
    } else if ((slice.weatherCode ?? 0) >= 51 || (slice.precipitationProbability ?? 0) >= 50) {
      score -= 6;
    } else if ((slice.precipitationProbability ?? 0) >= 30) {
      score -= 3;
    }
  }
  return Math.max(35, Math.min(100, score));
}

export function PublishRouteModal({
  isOpen,
  onClose,
  availableTrips,
  initialTrip,
  onRequireAuth,
  onPublished,
  mode = "publish",
  weatherCache,
  roadLegs,
  onSaveLocalTrip,
}: PublishRouteModalProps) {
  const [mounted, setMounted] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(PUBLISH_CATEGORIES[0] ?? "Road trip");
  const [tags, setTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState("");
  const [includeWeatherSnapshot, setIncludeWeatherSnapshot] = useState(true);
  const [modalWeatherCache, setModalWeatherCache] = useState<
    Record<string, WeatherResponse | null>
  >({});
  const [submittingAction, setSubmittingAction] = useState<"save" | "publish" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const fetchedKeysRef = useRef<Set<string>>(new Set());
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const titleId = useId();
  const routeTitleInputId = useId();
  const descInputId = useId();
  const customTagInputId = useId();

  const tripChoices = useMemo<Trip[]>(() => {
    const base = availableTrips ? [...availableTrips] : [];
    if (initialTrip && !base.some((t) => t.id === initialTrip.id)) {
      return [initialTrip, ...base];
    }
    return base;
  }, [availableTrips, initialTrip]);

  const selectedTrip = useMemo<Trip | null>(() => {
    if (tripChoices.length === 0) return initialTrip ?? null;
    return tripChoices.find((t) => t.id === selectedTripId) ?? tripChoices[0] ?? null;
  }, [tripChoices, selectedTripId, initialTrip]);

  const syncFormFromTrip = useCallback((source: Trip | null) => {
    if (!source) {
      setTitle("");
      setDescription("");
      setCategory(PUBLISH_CATEGORIES[0] ?? "Road trip");
      setTags([]);
      return;
    }
    setTitle(source.name);
    setDescription(source.description ?? "");
    setCategory(defaultCategoryForTrip(source));
    setTags(source.tags ? [...source.tags] : []);
    setCustomTagInput("");
    setIncludeWeatherSnapshot(true);
    setErrorMsg(null);
  }, []);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const firstTrip = initialTrip ?? tripChoices[0] ?? null;
    setSelectedTripId(firstTrip?.id ?? "");
    syncFormFromTrip(firstTrip);
    setSubmittingAction(null);
    setErrorMsg(null);
    // Only reset form state when modal opens or target initialTrip changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTrip?.id]);

  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    const refreshAuth = () => {
      void getCurrentUser().then((user) => {
        if (active) setAuthUser(user);
      });
    };
    refreshAuth();
    window.addEventListener("weather-app:auth-changed", refreshAuth);

    return () => {
      active = false;
      window.removeEventListener("weather-app:auth-changed", refreshAuth);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    lastFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const timer = window.setTimeout(() => titleInputRef.current?.focus(), 0);

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector(".auth-modal-backdrop")) return;
      e.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener("keydown", handleEscape);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleEscape);
      lastFocusRef.current?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !selectedTrip || selectedTrip.stops.length === 0) return;
    let active = true;

    for (const stop of selectedTrip.stops) {
      const key = coordKey(stop.lat, stop.lon);
      if (
        weatherCache?.[key] !== undefined ||
        modalWeatherCache[key] !== undefined ||
        fetchedKeysRef.current.has(key)
      ) {
        continue;
      }
      fetchedKeysRef.current.add(key);
      void getWeather(String(stop.lat), String(stop.lon)).then((data) => {
        if (!active || !data) {
          fetchedKeysRef.current.delete(key);
        }
        if (active) {
          setModalWeatherCache((prev) => ({ ...prev, [key]: data }));
        }
      });
    }

    return () => {
      active = false;
    };
  }, [isOpen, selectedTrip, weatherCache, modalWeatherCache]);

  const activeRoadLegs =
    selectedTrip && selectedTrip.id === initialTrip?.id ? roadLegs : undefined;

  const hasRoadRoute = Boolean(
    selectedTrip &&
      selectedTrip.stops.length >= 2 &&
      activeRoadLegs?.length === selectedTrip.stops.length - 1
  );

  const schedule = useMemo(() => {
    if (!selectedTrip) {
      return {
        stopLabels: [],
        stopEtaMinutes: [],
        legs: [],
        totalDistanceKm: 0,
        totalTravelMinutes: 0,
        totalStayMinutes: 0,
        totalDurationMinutes: 0,
      };
    }
    return computeTripSchedule(
      selectedTrip.stops,
      selectedTrip.departureTime,
      selectedTrip.transportMode,
      activeRoadLegs
    );
  }, [selectedTrip, activeRoadLegs]);

  const stopWeatherItems = useMemo(() => {
    if (!selectedTrip) return [];
    return selectedTrip.stops.map((stop, idx) => {
      const key = coordKey(stop.lat, stop.lon);
      const weather = weatherCache?.[key] ?? modalWeatherCache[key];
      const slice = sliceStopWeather(
        weather?.hourly,
        selectedTrip.date,
        schedule.stopEtaMinutes[idx] ?? 0,
        stop.spaceType
      );
      return {
        stop,
        timeLabel: schedule.stopLabels[idx] ?? "",
        slice,
      };
    });
  }, [selectedTrip, weatherCache, modalWeatherCache, schedule]);

  const weatherFitScore = useMemo(
    () =>
      computeWeatherFitScore(
        stopWeatherItems.map((item) => item.slice),
        selectedTrip?.stops.length ?? 0
      ),
    [stopWeatherItems, selectedTrip?.stops.length]
  );

  const timeRangeLabel = useMemo(() => {
    if (!selectedTrip) return "";
    const startClock =
      schedule.stopEtaMinutes.length > 0
        ? formatClock24(schedule.stopEtaMinutes[0] ?? 0)
        : selectedTrip.departureTime;
    if (selectedTrip.stops.length < 2) {
      return `Xuất phát ${startClock}`;
    }
    const endMinutes =
      schedule.stopEtaMinutes[selectedTrip.stops.length - 1] ?? schedule.stopEtaMinutes[0] ?? 0;
    return `Xuất phát ${startClock} → Đến nơi ${formatClock24(endMinutes)}`;
  }, [selectedTrip, schedule.stopEtaMinutes]);

  const routeSelectOptions = useMemo(
    () =>
      tripChoices.map((t) => ({
        value: t.id,
        label: `${t.name} (${t.departureTime})`,
      })),
    [tripChoices]
  );

  const handleSelectTripChange = (nextId: string) => {
    setSelectedTripId(nextId);
    const found = tripChoices.find((t) => t.id === nextId) ?? null;
    syncFormFromTrip(found);
  };

  const handleToggleTag = (rawTag: string) => {
    const normalized = normalizeTag(rawTag);
    if (!normalized) return;
    setTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === normalized.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== normalized.toLowerCase());
      }
      if (prev.length >= MAX_TAGS) return prev;
      return [...prev, normalized];
    });
  };

  const handleAddCustomTag = () => {
    const normalized = normalizeTag(customTagInput);
    if (!normalized) {
      setCustomTagInput("");
      return;
    }
    setTags((prev) => {
      if (prev.some((t) => t.toLowerCase() === normalized.toLowerCase())) {
        return prev;
      }
      if (prev.length >= MAX_TAGS) return prev;
      return [...prev, normalized];
    });
    setCustomTagInput("");
  };

  const handleCustomTagKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddCustomTag();
    }
  };

  const buildUpdatedTrip = (): Trip | null => {
    if (!selectedTrip) return null;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg("Vui lòng nhập tiêu đề chuyến đi.");
      titleInputRef.current?.focus();
      return null;
    }
    return {
      ...selectedTrip,
      name: cleanTitle,
      description: description.trim() || undefined,
      category,
      tags: tags.length > 0 ? tags : undefined,
      updatedAt: new Date().toISOString(),
    };
  };

  const handleSaveOnly = async () => {
    if (submittingAction) return;
    const updatedTrip = buildUpdatedTrip();
    if (!updatedTrip) return;

    if (updatedTrip.stops.length < 2) {
      setErrorMsg("Cần ít nhất 2 điểm dừng (điểm bắt đầu 1 và điểm đến 2) để lưu chuyến đi.");
      return;
    }

    setSubmittingAction("save");
    setErrorMsg(null);
    try {
      await onSaveLocalTrip?.(updatedTrip, {
        publishToCommunity: false,
        includeWeatherSnapshot,
      });
      onClose();
    } catch {
      setErrorMsg("Không thể lưu chuyến đi. Vui lòng thử lại.");
    } finally {
      setSubmittingAction(null);
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingAction) return;

    const updatedTrip = buildUpdatedTrip();
    if (!updatedTrip) return;

    if (updatedTrip.stops.length < 2) {
      setErrorMsg("Cần ít nhất 2 điểm dừng (điểm bắt đầu 1 và điểm đến 2) để đăng lộ trình.");
      return;
    }

    setSubmittingAction("publish");
    setErrorMsg(null);

    try {
      const weatherPreview: CommunityStopWeatherPreview[] = includeWeatherSnapshot
        ? stopWeatherItems.flatMap((item) => {
            if (
              item.slice?.status === "ok" &&
              item.slice.temperature !== undefined &&
              item.slice.weatherCode !== undefined
            ) {
              return [
                {
                  name: item.stop.name,
                  temperature: Math.round(item.slice.temperature),
                  weatherCode: item.slice.weatherCode,
                },
              ];
            }
            return [];
          })
        : [];

      const res = await publishCommunityRoute({
        title: updatedTrip.name,
        description: updatedTrip.description ?? "",
        category,
        tags,
        stops: updatedTrip.stops,
        weatherPreview,
        weatherFitScore,
        distanceKm: schedule.totalDistanceKm,
        // Keep DB duration_minutes strictly as travel time so existing rows stay consistent;
        // UI computes total trip duration by adding stop stayMinutes.
        durationMinutes: schedule.totalTravelMinutes,
        departureDate: updatedTrip.date,
        departureTime: updatedTrip.departureTime,
        tripType: updatedTrip.tripType,
        transportMode: updatedTrip.transportMode,
        includeWeatherSnapshot,
      });

      if (res.requiresAuth) {
        if (mode === "save") {
          setErrorMsg("Vui lòng đăng nhập để đăng lộ trình lên cộng đồng.");
          openAuthModal();
        } else if (onRequireAuth) {
          onRequireAuth();
        } else {
          openAuthModal();
        }
        return;
      }

      if (!res.route) {
        setErrorMsg(res.error ?? "Không thể đăng lộ trình. Vui lòng thử lại.");
        return;
      }

      if (onSaveLocalTrip) {
        try {
          await onSaveLocalTrip(updatedTrip, {
            publishToCommunity: true,
            includeWeatherSnapshot,
          });
        } catch {
          // Community publish already succeeded; do not report a failed post
        }
      }

      onPublished?.(res.route);
      onClose();
    } catch {
      setErrorMsg("Đã xảy ra lỗi khi lưu/đăng lộ trình. Vui lòng thử lại.");
    } finally {
      setSubmittingAction(null);
    }
  };

  if (!isOpen || !mounted) return null;

  const isSaveMode = mode === "save";
  const customOnlyTags = tags.filter(
    (tag) => !SUGGESTED_COMMUNITY_TAGS.some((s) => s.toLowerCase() === tag.toLowerCase())
  );

  return createPortal(
    <div
      className="route-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="route-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="route-modal-header">
          <div className="route-modal-heading">
            <span className="route-modal-eyebrow">
              {isSaveMode ? "LƯU CHUYẾN ĐI" : "ĐĂNG LỘ TRÌNH CỘNG ĐỒNG"}
            </span>
            <h2 id={titleId} className="route-modal-title">
              {isSaveMode ? "Lưu chuyến đi của bạn" : "Chia sẻ lộ trình theo thời tiết"}
            </h2>
          </div>

          <button
            type="button"
            className="route-modal-close"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {!selectedTrip ? (
          <div className="route-modal-empty">
            <p>Bạn chưa có lộ trình nào để đăng lên cộng đồng.</p>
            <span>Hãy thiết kế ít nhất 2 điểm dừng trong trang Lập lộ trình trước khi chia sẻ.</span>
            <div className="route-modal-empty-actions">
              <button type="button" className="btn-secondary-glass" onClick={onClose}>
                Đóng
              </button>
              <Link href="/planner" className="btn-primary-indigo" onClick={onClose}>
                Mở Lập lộ trình
              </Link>
            </div>
          </div>
        ) : (
          <form
            className="route-modal-body"
            onSubmit={
              isSaveMode
                ? (e) => {
                    e.preventDefault();
                    void handleSaveOnly();
                  }
                : handlePublish
            }
            noValidate
          >
            {!isSaveMode && authUser && tripChoices.length > 0 ? (
              <div className="route-modal-field">
                <span className="route-modal-label">
                  Lộ trình đã lưu ({tripChoices.length})
                </span>
                <div
                  className="saved-routes-compact-list"
                  role="listbox"
                  aria-label="Chọn lộ trình đã lưu"
                >
                  {tripChoices.map((choice) => {
                    const isSelected = choice.id === selectedTrip.id;
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        title={choice.name}
                        className={`saved-route-compact-item ${isSelected ? "is-active" : ""}`}
                        onClick={() => handleSelectTripChange(choice.id)}
                      >
                        <span className="saved-route-compact-name">{choice.name}</span>
                        <span className="saved-route-compact-meta">
                          {choice.departureTime}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              tripChoices.length > 1 && (
                <div className="route-modal-field">
                  <span className="route-modal-label">Chọn lộ trình</span>
                  <GlassSelect<string>
                    variant="modal"
                    ariaLabel="Chọn lộ trình để lưu hoặc đăng"
                    value={selectedTrip.id}
                    options={routeSelectOptions}
                    onChange={handleSelectTripChange}
                  />
                </div>
              )
            )}

            <div className="route-modal-field">
              <label htmlFor={routeTitleInputId} className="route-modal-label">
                Tiêu đề chuyến đi
              </label>
              <input
                ref={titleInputRef}
                id={routeTitleInputId}
                type="text"
                maxLength={120}
                className="route-modal-input"
                placeholder="VD: Cuối tuần săn mây Đà Lạt..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="route-modal-field">
              <label htmlFor={descInputId} className="route-modal-label">
                Mô tả ngắn
              </label>
              <textarea
                id={descInputId}
                rows={2}
                maxLength={500}
                className="route-modal-textarea"
                placeholder="Ghi chú nhanh về khung giờ đẹp, quán xá hoặc lưu ý thời tiết..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="route-modal-field">
              <span className="route-modal-label">Danh mục</span>
              <div className="route-modal-pills" role="group" aria-label="Danh mục lộ trình">
                {PUBLISH_CATEGORIES.map((cat) => {
                  const isActive = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`route-modal-pill${isActive ? " is-active" : ""}`}
                      aria-pressed={isActive}
                      onClick={() => setCategory(cat)}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="route-modal-field">
              <div className="route-modal-label-row">
                <span className="route-modal-label">Thẻ (Tags)</span>
                <span className="route-modal-hint">Tối đa {MAX_TAGS} thẻ</span>
              </div>

              <div className="route-modal-pills" role="group" aria-label="Thẻ gợi ý">
                {SUGGESTED_COMMUNITY_TAGS.map((tag) => {
                  const isActive = tags.some((t) => t.toLowerCase() === tag.toLowerCase());
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={`route-modal-pill is-tag${isActive ? " is-active" : ""}`}
                      aria-pressed={isActive}
                      onClick={() => handleToggleTag(tag)}
                    >
                      {tag}
                    </button>
                  );
                })}
                {customOnlyTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="route-modal-pill is-tag is-active"
                    aria-label={`Bỏ thẻ ${tag}`}
                    onClick={() => handleToggleTag(tag)}
                  >
                    <span>{tag}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>

              <div className="route-modal-tag-add">
                <label htmlFor={customTagInputId} className="sr-only">
                  Thêm thẻ tùy chỉnh
                </label>
                <input
                  id={customTagInputId}
                  type="text"
                  maxLength={32}
                  className="route-modal-input is-compact"
                  placeholder="Nhập #tag tùy chỉnh..."
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={handleCustomTagKeyDown}
                />
                <button
                  type="button"
                  className="route-modal-tag-btn"
                  onClick={handleAddCustomTag}
                  disabled={!customTagInput.trim() || tags.length >= MAX_TAGS}
                >
                  + Thêm
                </button>
              </div>
            </div>

            <section
              className="route-modal-summary"
              aria-label="Tóm tắt lộ trình, thời gian và thời tiết"
            >
              <div className="route-modal-summary-head">
                <span className="route-modal-summary-title">
                  Tóm tắt lộ trình, Thời gian (24h) &amp; Thời tiết
                </span>
                <span className="route-modal-fit-badge">{weatherFitScore}% Hợp thời tiết</span>
              </div>

              <div className="route-modal-chain">
                {selectedTrip.stops.length === 0
                  ? "Chưa có điểm dừng nào trong lộ trình."
                  : selectedTrip.stops.map((s) => s.name).join(" → ")}
              </div>

              <div className="route-modal-stats">
                <span>{selectedTrip.stops.length} điểm dừng</span>
                <span>·</span>
                <span>
                  {selectedTrip.stops.length >= 2
                    ? formatDistance(schedule.totalDistanceKm)
                    : "0 km"}
                </span>
                <span>·</span>
                <span>
                  {selectedTrip.stops.length >= 2
                    ? schedule.totalStayMinutes > 0
                      ? `Di chuyển ~${formatDuration(schedule.totalTravelMinutes)} · Dừng ${formatDuration(schedule.totalStayMinutes)} · Tổng ~${formatDuration(schedule.totalDurationMinutes)}`
                      : `Di chuyển ~${formatDuration(schedule.totalTravelMinutes)}`
                    : "0p"}
                </span>
                <span>·</span>
                <span>{TRANSPORT_LABELS[selectedTrip.transportMode]}</span>
              </div>

              <div className="route-modal-clock-row">
                <span>Ngày {selectedTrip.date}</span>
                <span>·</span>
                <strong>{timeRangeLabel}</strong>
              </div>

              {selectedTrip.stops.length >= 2 && (
                <p className="route-estimate-note" role="note">
                  {getRouteEstimateNotice(selectedTrip.transportMode, hasRoadRoute)}
                </p>
              )}

              {stopWeatherItems.length > 0 && (
                <div className="route-modal-weather-list">
                  {stopWeatherItems.map(({ stop, timeLabel, slice }) => (
                    <div key={stop.id} className="route-modal-weather-row">
                      <div className="route-modal-weather-stop">
                        <span className="route-modal-weather-name">{stop.name}</span>
                        <span className="route-modal-weather-time">{timeLabel}</span>
                      </div>

                      <div className="route-modal-weather-info">
                        {slice?.status === "ok" &&
                        slice.weatherCode !== undefined &&
                        slice.temperature !== undefined ? (
                          <>
                            <span className="stop-weather-badge">
                              <img
                                src={getWeatherIcon(slice.weatherCode)}
                                alt=""
                                width={16}
                                height={16}
                                aria-hidden="true"
                              />
                              <span>{Math.round(slice.temperature)}°C</span>
                              {slice.precipitationProbability !== undefined && (
                                <span className="stop-weather-rain">
                                  · {slice.precipitationProbability}%
                                </span>
                              )}
                            </span>
                            {slice.alert && (
                              <span className="route-modal-weather-warn">
                                ⚠ {slice.alert.reason}
                              </span>
                            )}
                          </>
                        ) : slice?.status === "out-of-range" ? (
                          <span className="stop-weather-note">Ngoài phạm vi 7 ngày</span>
                        ) : (
                          <span className="stop-weather-note">Đang cập nhật thời tiết...</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <label className="route-modal-checkbox">
                <input
                  type="checkbox"
                  checked={includeWeatherSnapshot}
                  onChange={(e) => setIncludeWeatherSnapshot(e.target.checked)}
                />
                <span>
                  {isSaveMode
                    ? "Đính kèm ảnh chụp thời tiết khi lưu"
                    : "Đính kèm ảnh chụp thời tiết khi đăng"}
                </span>
              </label>
            </section>

            {isSaveMode && (
              <div className="route-modal-storage-box">
                <div className="route-modal-storage-row">
                  <span className="route-modal-storage-dot is-local" aria-hidden="true" />
                  <span>Lưu vào trình duyệt (localStorage)</span>
                </div>
                <div className="route-modal-storage-row">
                  <span
                    className={`route-modal-storage-dot ${authUser ? "is-cloud" : "is-guest"}`}
                    aria-hidden="true"
                  />
                  {authUser ? (
                    <span className="route-modal-cloud-ok">
                      Tự động đồng bộ Cloud &amp; tạo link chia sẻ ({authUser.displayName})
                    </span>
                  ) : (
                    <div className="route-modal-cloud-guest">
                      <span>Chưa đăng nhập Cloud</span>
                      <button
                        type="button"
                        className="route-modal-auth-btn"
                        onClick={() => openAuthModal()}
                      >
                        Đăng nhập Google / Email để đồng bộ Cloud
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="route-modal-error" role="alert">
                {errorMsg}
              </p>
            )}

            <div className="route-modal-footer">
              {isSaveMode ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary-glass"
                    disabled={submittingAction !== null}
                    onClick={onClose}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="btn-primary-indigo"
                    disabled={submittingAction !== null}
                  >
                    {submittingAction === "save" ? "Đang lưu..." : "Lưu chuyến đi"}
                  </button>
                </>
              ) : (
                <>
                  {!authUser && (
                    <button
                      type="button"
                      className="route-modal-auth-btn"
                      onClick={() => openAuthModal()}
                    >
                      Đăng nhập Google / Email
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary-glass"
                    disabled={submittingAction !== null}
                    onClick={onClose}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="btn-primary-indigo"
                    disabled={submittingAction !== null}
                  >
                    {submittingAction === "publish" ? "Đang đăng..." : "Đăng lộ trình"}
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}

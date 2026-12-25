"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openAuthModal } from "@/components/AuthButton";
import { Header } from "@/components/Header";
import { GlassSelect } from "@/components/ui/GlassSelect";

const PublishRouteModal = dynamic(
  () => import("@/components/planner/PublishRouteModal").then((m) => m.PublishRouteModal),
  { ssr: false }
);
import {
  deleteCommunityRoute,
  fetchCommunityRoutes,
  getCurrentUser,
  listCloudTrips,
  toggleCommunityReaction,
} from "@/services/supabaseRoutes";
import {
  type CommunityCategory,
  type CommunityRoute,
  type CommunitySortOption,
  type CommunityStopWeatherPreview,
  COMMUNITY_CATEGORIES,
} from "@/types/community";
import type { TransportMode, Trip, TripStop, TripType } from "@/types/trip";
import { formatDistance, formatDuration, getStopsStayMinutes } from "@/utils/tripGeometry";
import { getWeatherIcon } from "@/utils/weatherStatus";

const TRIPS_STORAGE_KEY = "weather-app-trips";

const SORT_OPTIONS: readonly { value: CommunitySortOption; label: string }[] = [
  { value: "most_liked", label: "Yêu thích nhất" },
  { value: "newest", label: "Mới nhất" },
  { value: "most_saved", label: "Lưu nhiều nhất" },
];

const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #6366f1, #8b5cf6)",
  "linear-gradient(135deg, #0ea5e9, #4455da)",
  "linear-gradient(135deg, #8b5cf6, #ec4899)",
  "linear-gradient(135deg, #14b8a6, #3b82f6)",
  "linear-gradient(135deg, #4f46e5, #06b6d4)",
];

const VALID_TRIP_TYPES: readonly TripType[] = ["Đi chơi", "Hẹn hò", "Nhóm bạn", "Du lịch", "Dạo phố"];
const VALID_TRANSPORT_MODES: readonly TransportMode[] = ["car", "motorbike", "bike", "walk"];

function sanitizeLocalStop(raw: unknown): TripStop | null {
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
  return {
    id: r.id,
    name: r.name.trim(),
    address: typeof r.address === "string" ? r.address : undefined,
    lat: r.lat,
    lon: r.lon,
    stayMinutes:
      typeof r.stayMinutes === "number" && Number.isFinite(r.stayMinutes) && r.stayMinutes >= 0
        ? r.stayMinutes
        : 30,
    spaceType: r.spaceType === "indoor" || r.spaceType === "outdoor" ? r.spaceType : "outdoor",
  };
}

function readLocalTrips(): Trip[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(TRIPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const trips: Trip[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      if (typeof r.id !== "string" || !r.id || !Array.isArray(r.stops)) continue;
      const stops = r.stops.map(sanitizeLocalStop).filter((s): s is TripStop => s !== null);
      trips.push({
        id: r.id,
        name: typeof r.name === "string" && r.name.trim() ? r.name : "Chuyến đi chưa đặt tên",
        date: typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : "",
        departureTime:
          typeof r.departureTime === "string" && /^\d{2}:\d{2}$/.test(r.departureTime)
            ? r.departureTime
            : "06:30",
        tripType: VALID_TRIP_TYPES.includes(r.tripType as TripType)
          ? (r.tripType as TripType)
          : "Du lịch",
        transportMode: VALID_TRANSPORT_MODES.includes(r.transportMode as TransportMode)
          ? (r.transportMode as TransportMode)
          : "car",
        stops,
        updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : new Date().toISOString(),
      });
    }
    return trips;
  } catch {
    return [];
  }
}

function mergeTrips(cloudTrips: Trip[], localTrips: Trip[]): Trip[] {
  const byId = new Map<string, Trip>();
  for (const trip of [...localTrips, ...cloudTrips]) {
    const existing = byId.get(trip.id);
    if (!existing || trip.updatedAt >= existing.updatedAt) {
      byId.set(trip.id, trip);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function getAuthorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ND";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function getAvatarGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length] ?? AVATAR_GRADIENTS[0]!;
}

function formatRelativeTimeVi(isoDate: string): string {
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return "Gần đây";
  const diffMs = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Vừa xong";
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} tuần trước`;
  return new Date(ms).toLocaleDateString("vi-VN");
}

function formatTagLabel(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function normalizeStopName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function formatShortDateVi(isoDate: string): string {
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
}

function resolveStopWeatherPreview(
  stops: TripStop[],
  weatherPreview: CommunityStopWeatherPreview[]
): {
  byStopIndex: Array<CommunityStopWeatherPreview | undefined>;
  unmatched: CommunityStopWeatherPreview[];
} {
  const byStopIndex: Array<CommunityStopWeatherPreview | undefined> = new Array(stops.length);
  const used = new Set<number>();

  // 1. Exact normalized match at same index (preserves duplicate stop names accurately)
  stops.forEach((stop, idx) => {
    const candidate = weatherPreview[idx];
    if (candidate && normalizeStopName(candidate.name) === normalizeStopName(stop.name)) {
      byStopIndex[idx] = candidate;
      used.add(idx);
    }
  });

  // 2. Match remaining stops by normalized name to first unconsumed snapshot entry
  stops.forEach((stop, idx) => {
    if (byStopIndex[idx]) return;
    const key = normalizeStopName(stop.name);
    const matchIdx = weatherPreview.findIndex(
      (item, wIdx) => !used.has(wIdx) && normalizeStopName(item.name) === key
    );
    if (matchIdx !== -1) {
      byStopIndex[idx] = weatherPreview[matchIdx];
      used.add(matchIdx);
    }
  });

  // 3. Positional fallback only when counts match exactly (handles minor renaming)
  if (weatherPreview.length === stops.length) {
    stops.forEach((_, idx) => {
      if (!byStopIndex[idx] && !used.has(idx)) {
        byStopIndex[idx] = weatherPreview[idx];
        used.add(idx);
      }
    });
  }

  const unmatched = weatherPreview.filter((_, wIdx) => !used.has(wIdx));
  return { byStopIndex, unmatched };
}

function RouteMiniMap({ stops }: { stops: TripStop[] }) {
  const validStops = stops.filter(
    (s) => Number.isFinite(s.lat) && Number.isFinite(s.lon)
  );
  if (validStops.length < 2) return null;

  const width = 280;
  const height = 54;
  const padX = 16;
  const padY = 12;

  const avgLat = validStops.reduce((sum, s) => sum + s.lat, 0) / validStops.length;
  const cosLat = Math.max(0.2, Math.cos((avgLat * Math.PI) / 180));

  const projected = validStops.map((s) => ({
    x: s.lon * cosLat,
    y: -s.lat,
  }));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of projected) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const spanX = Math.max(maxX - minX, 0.0001);
  const spanY = Math.max(maxY - minY, 0.0001);
  const drawW = width - padX * 2;
  const drawH = height - padY * 2;
  const scale = Math.min(drawW / spanX, drawH / spanY);
  const offsetX = padX + (drawW - (maxX - minX) * scale) / 2;
  const offsetY = padY + (drawH - (maxY - minY) * scale) / 2;

  const points = projected.map((p) => ({
    x: Math.round((offsetX + (p.x - minX) * scale) * 10) / 10,
    y: Math.round((offsetY + (p.y - minY) * scale) * 10) / 10,
  }));

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="route-minimap" aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`} className="route-minimap-svg" preserveAspectRatio="xMidYMid meet">
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="rgba(56, 189, 248, 0.24)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((pt, idx) => {
          const isStart = idx === 0;
          const isEnd = idx === points.length - 1;
          return (
            <circle
              key={idx}
              cx={pt.x}
              cy={pt.y}
              r={isStart || isEnd ? 4.2 : 2.8}
              fill={isStart ? "#38bdf8" : isEnd ? "#4ade80" : "#e2e8f0"}
              stroke="#0b1038"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>
    </div>
  );
}

export function CommunityFeed() {
  const router = useRouter();
  const [routes, setRoutes] = useState<CommunityRoute[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<CommunityCategory>("Tất cả");
  const [sortBy, setSortBy] = useState<CommunitySortOption>("most_liked");
  const [scopeFilter, setScopeFilter] = useState<"all" | "bookmarked" | "mine">("all");
  const [previewRoute, setPreviewRoute] = useState<CommunityRoute | null>(null);

  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [isPreparingPublish, setIsPreparingPublish] = useState(false);
  const [availableTrips, setAvailableTrips] = useState<Trip[]>([]);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const requestCounterRef = useRef(0);
  const pendingReactionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const delay = searchQuery.trim() ? 220 : 0;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, delay);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadRoutes = useCallback(async () => {
    const reqId = ++requestCounterRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchCommunityRoutes({
        category: activeCategory,
        search: debouncedSearch,
        sort: sortBy,
      });
      if (reqId !== requestCounterRef.current) return;
      setRoutes(data);
    } catch {
      if (reqId !== requestCounterRef.current) return;
      setLoadError("Không thể tải danh sách lộ trình cộng đồng. Vui lòng thử lại.");
    } finally {
      if (reqId === requestCounterRef.current) {
        setIsLoading(false);
      }
    }
  }, [activeCategory, debouncedSearch, sortBy]);

  useEffect(() => {
    void loadRoutes();
  }, [loadRoutes]);

  const loadRoutesRef = useRef(loadRoutes);
  loadRoutesRef.current = loadRoutes;

  useEffect(() => {
    let active = true;
    const syncViewer = async () => {
      const user = await getCurrentUser().catch(() => null);
      if (active) setViewerId(user?.id ?? null);
    };
    void syncViewer();
    const handleAuthChanged = () => {
      void syncViewer();
      void loadRoutesRef.current();
    };
    window.addEventListener("weather-app:auth-changed", handleAuthChanged);
    return () => {
      active = false;
      window.removeEventListener("weather-app:auth-changed", handleAuthChanged);
    };
  }, []);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => setConfirmDeleteId(null), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  const handleDeleteRoute = async (routeId: string) => {
    if (confirmDeleteId !== routeId) {
      setConfirmDeleteId(routeId);
      return;
    }
    if (deletingId) return;
    setDeletingId(routeId);
    setActionError(null);
    try {
      const res = await deleteCommunityRoute(routeId);
      if (!res.ok) {
        setActionError(res.error ?? "Không thể xóa lộ trình này.");
        return;
      }
      setRoutes((prev) => prev.filter((r) => r.id !== routeId));
      setConfirmDeleteId(null);
    } catch {
      setActionError("Không thể xóa lộ trình lúc này. Vui lòng thử lại.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenPublish = async () => {
    if (isPreparingPublish) return;
    setIsPreparingPublish(true);
    setActionError(null);
    try {
      const user = await getCurrentUser();
      if (!user) {
        openAuthModal();
        return;
      }
      const localTrips = readLocalTrips();
      const cloudTrips = await listCloudTrips().catch(() => [] as Trip[]);
      setAvailableTrips(mergeTrips(cloudTrips, localTrips));
      setIsPublishOpen(true);
    } catch {
      setActionError("Không thể kiểm tra tài khoản lúc này. Vui lòng thử lại.");
    } finally {
      setIsPreparingPublish(false);
    }
  };

  const handleToggleReaction = async (routeId: string, reactionType: "like" | "bookmark") => {
    const key = `${routeId}:${reactionType}`;
    if (pendingReactionsRef.current.has(key)) return;
    pendingReactionsRef.current.add(key);
    setActionError(null);

    const previousSnapshot = routes.find((r) => r.id === routeId);
    const applyReactionValue = (targetActive: boolean) => {
      setRoutes((prev) =>
        prev.map((route) => {
          if (route.id !== routeId) return route;
          if (reactionType === "like") {
            const delta = (targetActive ? 1 : 0) - (route.viewerLiked ? 1 : 0);
            return {
              ...route,
              viewerLiked: targetActive,
              likesCount: Math.max(0, route.likesCount + delta),
            };
          }
          const delta = (targetActive ? 1 : 0) - (route.viewerBookmarked ? 1 : 0);
          return {
            ...route,
            viewerBookmarked: targetActive,
            bookmarksCount: Math.max(0, route.bookmarksCount + delta),
          };
        })
      );
    };

    const optimisticTarget = previousSnapshot
      ? reactionType === "like"
        ? !previousSnapshot.viewerLiked
        : !previousSnapshot.viewerBookmarked
      : true;
    applyReactionValue(optimisticTarget);

    try {
      const result = await toggleCommunityReaction(routeId, reactionType);
      if (result.requiresAuth) {
        if (previousSnapshot) {
          applyReactionValue(
            reactionType === "like"
              ? previousSnapshot.viewerLiked
              : previousSnapshot.viewerBookmarked
          );
        }
        openAuthModal();
        return;
      }
      if (result.error) {
        if (previousSnapshot) {
          applyReactionValue(
            reactionType === "like"
              ? previousSnapshot.viewerLiked
              : previousSnapshot.viewerBookmarked
          );
        }
        setActionError(result.error);
        return;
      }
      applyReactionValue(result.active);
    } catch {
      if (previousSnapshot) {
        applyReactionValue(
          reactionType === "like"
            ? previousSnapshot.viewerLiked
            : previousSnapshot.viewerBookmarked
        );
      }
      setActionError("Không thể cập nhật tương tác. Vui lòng thử lại.");
    } finally {
      pendingReactionsRef.current.delete(key);
    }
  };

  useEffect(() => {
    if (!previewRoute) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewRoute(null);
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [previewRoute]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setActiveCategory("Tất cả");
    setScopeFilter("all");
  };

  const displayedRoutes = useMemo(
    () =>
      routes.filter((route) => {
        if (scopeFilter === "bookmarked") return route.viewerBookmarked;
        if (scopeFilter === "mine") return Boolean(viewerId && route.authorId === viewerId);
        return true;
      }),
    [routes, scopeFilter, viewerId]
  );

  const hasActiveFilter =
    activeCategory !== "Tất cả" || searchQuery.trim().length > 0 || scopeFilter !== "all";

  return (
    <>
      <Header />

      <main className="community-main">
        <section className="community-title-row" aria-label="Giới thiệu cộng đồng lộ trình">
          <div className="community-title-left">
            <span className="community-eyebrow">CỘNG ĐỒNG LỘ TRÌNH</span>
            <h1 className="community-heading">Khám phá &amp; chia sẻ lộ trình theo thời tiết</h1>
            <p className="community-subtitle">
              Sao chép lộ trình thực tế từ cộng đồng kèm dự báo thời tiết theo từng giờ xuất phát.
            </p>
          </div>

          <button
            type="button"
            className="community-publish-btn"
            onClick={handleOpenPublish}
            disabled={isPreparingPublish}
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
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span>Đăng lộ trình</span>
          </button>
        </section>

        <section className="community-toolbar" aria-label="Tìm kiếm và lọc lộ trình">
          <div className="community-toolbar-top">
            <div className="community-search-box">
              <svg
                className="community-search-icon"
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
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                className="community-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm lộ trình, thành phố hoặc #tag..."
                aria-label="Tìm kiếm lộ trình, thành phố hoặc thẻ"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  className="community-search-clear"
                  onClick={() => {
                    setSearchQuery("");
                    setDebouncedSearch("");
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <svg
                    width="12"
                    height="12"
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
              )}
            </div>

            <GlassSelect<CommunitySortOption>
              variant="sort"
              ariaLabel="Sắp xếp lộ trình"
              value={sortBy}
              options={SORT_OPTIONS}
              onChange={(nextSort) => setSortBy(nextSort)}
              leadingIcon={
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
              }
            />
          </div>

          <div className="community-toolbar-filters">
            <div className="community-chips" role="group" aria-label="Danh mục lộ trình">
              {COMMUNITY_CATEGORIES.map((category) => {
                const isActive = activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    className={`community-filter-chip${isActive ? " is-active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => setActiveCategory(category)}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <div className="community-scope-chips" role="group" aria-label="Lọc theo cá nhân">
              <button
                type="button"
                className={`community-filter-chip${scopeFilter === "bookmarked" ? " is-active" : ""}`}
                aria-pressed={scopeFilter === "bookmarked"}
                onClick={() =>
                  setScopeFilter((prev) => (prev === "bookmarked" ? "all" : "bookmarked"))
                }
              >
                Đã lưu
              </button>
              <button
                type="button"
                className={`community-filter-chip${scopeFilter === "mine" ? " is-active" : ""}`}
                aria-pressed={scopeFilter === "mine"}
                onClick={() => {
                  if (!viewerId) {
                    openAuthModal();
                    return;
                  }
                  setScopeFilter((prev) => (prev === "mine" ? "all" : "mine"));
                }}
              >
                Của tôi
              </button>
            </div>
          </div>
        </section>

        {actionError && (
          <div className="community-banner-error" role="status">
            <span>{actionError}</span>
            <button
              type="button"
              className="community-banner-retry"
              onClick={() => setActionError(null)}
            >
              Đóng
            </button>
          </div>
        )}

        {loadError && (
          <div className="community-banner-error" role="alert">
            <span>{loadError}</span>
            <button
              type="button"
              className="community-banner-retry"
              onClick={() => void loadRoutes()}
            >
              Thử lại
            </button>
          </div>
        )}

        <section
          className="community-grid"
          aria-label="Danh sách lộ trình cộng đồng"
          aria-busy={isLoading}
        >
          {isLoading ? (
            Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="community-card-skeleton" aria-hidden="true">
                <div className="skeleton-row">
                  <div className="skeleton-circle" />
                  <div className="skeleton-line" style={{ width: "48%", height: 14 }} />
                  <div
                    className="skeleton-line"
                    style={{ width: "26%", height: 22, marginLeft: "auto", borderRadius: 999 }}
                  />
                </div>
                <div className="skeleton-line" style={{ width: "100%", height: 40, borderRadius: 14 }} />
                <div className="skeleton-line" style={{ width: "78%", height: 22 }} />
                <div className="skeleton-line" style={{ width: "100%", height: 38 }} />
                <div className="skeleton-row" style={{ marginTop: "auto" }}>
                  <div className="skeleton-line" style={{ width: "28%", height: 22 }} />
                  <div
                    className="skeleton-line"
                    style={{ width: "36%", height: 32, marginLeft: "auto", borderRadius: 12 }}
                  />
                </div>
              </div>
            ))
          ) : displayedRoutes.length === 0 ? (
            <div className="community-empty">
              <div className="community-empty-icon" aria-hidden="true">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="6" cy="19" r="3" />
                  <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
                  <circle cx="18" cy="5" r="3" />
                </svg>
              </div>
              <h2 className="community-empty-title">
                {hasActiveFilter
                  ? "Không tìm thấy lộ trình phù hợp"
                  : "Chưa có lộ trình cộng đồng nào"}
              </h2>
              <p className="community-empty-desc">
                {hasActiveFilter
                  ? "Hãy thử đổi từ khóa tìm kiếm, chọn danh mục khác hoặc xóa bộ lọc hiện tại."
                  : "Hãy thiết kế một chuyến đi trong Lập lộ trình và chia sẻ cho cộng đồng cùng khám phá."}
              </p>
              {hasActiveFilter ? (
                <button
                  type="button"
                  className="community-empty-btn"
                  onClick={handleResetFilters}
                >
                  Xóa bộ lọc
                </button>
              ) : (
                <button
                  type="button"
                  className="community-empty-btn"
                  onClick={handleOpenPublish}
                >
                  + Đăng lộ trình đầu tiên
                </button>
              )}
            </div>
          ) : (
            displayedRoutes.map((route) => {
              const hasWeatherSnapshot =
                route.includeWeatherSnapshot && route.weatherPreview.length > 0;
              const snapshotDate = formatShortDateVi(route.createdAt);
              const stayMinutes = getStopsStayMinutes(route.stops);
              const travelMinutes = Math.max(0, Math.round(route.durationMinutes));
              const totalTripMinutes = travelMinutes + stayMinutes;
              const stripSource = hasWeatherSnapshot
                ? route.weatherPreview.slice(0, 3).map((item) => ({
                    name: item.name,
                    tempLabel: Number.isFinite(item.temperature)
                      ? `${Math.round(item.temperature)}°`
                      : "",
                    icon: getWeatherIcon(item.weatherCode),
                  }))
                : route.stops.slice(0, 3).map((stop) => ({
                    name: stop.name,
                    tempLabel: "",
                    icon: null as string | null,
                  }));
              const extraStopsCount = Math.max(
                0,
                (hasWeatherSnapshot
                  ? Math.max(route.stops.length, route.weatherPreview.length)
                  : route.stops.length) - 3
              );

              const authorSub = [formatRelativeTimeVi(route.createdAt), route.authorCity.trim()]
                .filter(Boolean)
                .join(" · ");

              return (
                <article key={route.id} className="community-card">
                  <div className="card-author-row">
                    <div className="card-author">
                      <div
                        className="card-avatar"
                        style={{ background: getAvatarGradient(route.authorName || route.id) }}
                        aria-hidden="true"
                      >
                        {getAuthorInitials(route.authorName)}
                      </div>
                      <div className="card-author-meta">
                        <span className="card-author-name">{route.authorName}</span>
                        <span className="card-author-sub">{authorSub}</span>
                      </div>
                    </div>

                    <span className="weather-fit-badge">
                      {Math.round(route.weatherFitScore)}% Hợp thời tiết
                    </span>
                  </div>

                  <RouteMiniMap stops={route.stops} />

                  <div
                    className="route-weather-strip"
                    aria-label={
                      hasWeatherSnapshot
                        ? "Ảnh chụp thời tiết dọc lộ trình lúc đăng"
                        : "Danh sách điểm dừng dọc lộ trình"
                    }
                  >
                    <div className="route-weather-strip-head">
                      <span
                        className={`route-snapshot-label${hasWeatherSnapshot ? " is-snapshot" : " is-none"}`}
                        title={
                          hasWeatherSnapshot
                            ? "Ảnh chụp thời tiết tại thời điểm đăng, có thể khác thời tiết hiện tại"
                            : "Tác giả không đính kèm ảnh chụp thời tiết lúc đăng"
                        }
                      >
                        {hasWeatherSnapshot
                          ? `Lúc đăng${snapshotDate ? ` · ${snapshotDate}` : ""}`
                          : "Không kèm thời tiết lúc đăng"}
                      </span>
                      {extraStopsCount > 0 && (
                        <span className="route-weather-more">+{extraStopsCount} điểm</span>
                      )}
                    </div>

                    {stripSource.length === 0 ? (
                      <span className="route-weather-empty">Chưa có thông tin chặng</span>
                    ) : (
                      <div className="route-weather-list">
                        {stripSource.map((stop, index) => (
                          <div
                            key={`${route.id}-stop-${index}`}
                            className="route-weather-stop"
                            title={stop.tempLabel ? `${stop.name} · ${stop.tempLabel}` : stop.name}
                          >
                            {stop.icon ? (
                              <img src={stop.icon} alt="" width={18} height={18} />
                            ) : (
                              <span className="route-stop-dot" aria-hidden="true">
                                {index + 1}
                              </span>
                            )}
                            <span className="route-weather-label">{stop.name}</span>
                            {stop.tempLabel && (
                              <span className="route-weather-temp">{stop.tempLabel}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="card-content">
                    <h2 className="card-title">
                      <button
                        type="button"
                        className="card-title-btn"
                        onClick={() => setPreviewRoute(route)}
                        title="Xem chi tiết toàn bộ chặng"
                      >
                        {route.title}
                      </button>
                    </h2>
                    {route.description && <p className="card-desc">{route.description}</p>}
                  </div>

                  <div className="card-meta-tags">
                    {route.category && (
                      <span className="card-category-pill">{route.category}</span>
                    )}
                    <span className="card-meta-pill">
                      {formatDistance(route.distanceKm)} ·{" "}
                      {stayMinutes > 0
                        ? `Tổng ${formatDuration(totalTripMinutes)}`
                        : `Đi ${formatDuration(travelMinutes)}`}
                    </span>
                    {stayMinutes > 0 && (
                      <span className="card-meta-pill">
                        Đi {formatDuration(travelMinutes)} · Dừng {formatDuration(stayMinutes)}
                      </span>
                    )}
                    <span className="card-meta-pill">
                      {route.stops.length} điểm · {route.departureTime || "06:30"}
                    </span>
                    {route.tags.map((rawTag) => {
                      const tagLabel = formatTagLabel(rawTag);
                      return (
                        <button
                          key={`${route.id}-${tagLabel}`}
                          type="button"
                          className="card-tag-btn"
                          onClick={() => {
                            setSearchQuery(tagLabel);
                            setDebouncedSearch(tagLabel);
                          }}
                          title={`Lọc theo ${tagLabel}`}
                        >
                          {tagLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div className="card-footer">
                    <div className="card-social-stats">
                      <button
                        type="button"
                        className={`card-reaction-btn${route.viewerLiked ? " is-liked" : ""}`}
                        aria-pressed={route.viewerLiked}
                        aria-label={route.viewerLiked ? "Bỏ thích lộ trình" : "Thích lộ trình"}
                        onClick={() => void handleToggleReaction(route.id, "like")}
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill={route.viewerLiked ? "currentColor" : "none"}
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                        </svg>
                        <span>{route.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        className={`card-reaction-btn${route.viewerBookmarked ? " is-bookmarked" : ""}`}
                        aria-pressed={route.viewerBookmarked}
                        aria-label={route.viewerBookmarked ? "Bỏ lưu lộ trình" : "Lưu lộ trình"}
                        onClick={() => void handleToggleReaction(route.id, "bookmark")}
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill={route.viewerBookmarked ? "currentColor" : "none"}
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                        </svg>
                        <span>{route.bookmarksCount}</span>
                      </button>
                    </div>

                    <div className="card-footer-actions">
                      {viewerId && route.authorId === viewerId && (
                        <button
                          type="button"
                          className={`card-delete-btn${confirmDeleteId === route.id ? " is-confirm" : ""}`}
                          disabled={deletingId === route.id}
                          onClick={() => void handleDeleteRoute(route.id)}
                          aria-label={
                            confirmDeleteId === route.id
                              ? "Xác nhận xóa lộ trình"
                              : "Xóa lộ trình của bạn"
                          }
                        >
                          {deletingId === route.id
                            ? "Đang xóa..."
                            : confirmDeleteId === route.id
                              ? "Xác nhận?"
                              : "Xóa"}
                        </button>
                      )}
                      <button
                        type="button"
                        className="card-use-btn"
                        onClick={() =>
                          router.push(`/planner?template=${encodeURIComponent(route.id)}`)
                        }
                      >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="6" cy="19" r="3" />
                        <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
                        <circle cx="18" cy="5" r="3" />
                      </svg>
                      <span>Dùng mẫu này</span>
                    </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>

      {isPublishOpen && (
        <PublishRouteModal
          isOpen={isPublishOpen}
          onClose={() => setIsPublishOpen(false)}
          availableTrips={availableTrips}
          initialTrip={availableTrips[0] ?? null}
          onRequireAuth={() => {
            setIsPublishOpen(false);
            openAuthModal();
          }}
          onPublished={(newRoute) => {
            setIsPublishOpen(false);
            if (activeCategory === "Tất cả" || activeCategory === newRoute.category) {
              setRoutes((prev) => [newRoute, ...prev.filter((r) => r.id !== newRoute.id)]);
            }
            void loadRoutes();
          }}
        />
      )}

      {previewRoute && (() => {
        const hasSnapshot =
          previewRoute.includeWeatherSnapshot && previewRoute.weatherPreview.length > 0;
        const snapshotDate = formatShortDateVi(previewRoute.createdAt);
        const stayMinutes = getStopsStayMinutes(previewRoute.stops);
        const travelMinutes = Math.max(0, Math.round(previewRoute.durationMinutes));
        const totalTripMinutes = travelMinutes + stayMinutes;
        const { byStopIndex, unmatched } = hasSnapshot
          ? resolveStopWeatherPreview(previewRoute.stops, previewRoute.weatherPreview)
          : { byStopIndex: [] as Array<CommunityStopWeatherPreview | undefined>, unmatched: [] as CommunityStopWeatherPreview[] };

        return (
        <div
          className="community-preview-scrim"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewRoute(null);
          }}
        >
          <div
            className="community-preview-card"
            role="dialog"
            aria-modal="true"
            aria-label={`Chi tiết lộ trình ${previewRoute.title}`}
          >
            <div className="community-preview-head">
              <div>
                <span className="community-eyebrow">{previewRoute.category}</span>
                <h2 className="community-preview-title">{previewRoute.title}</h2>
                <p className="community-preview-sub">
                  {previewRoute.authorName}
                  {previewRoute.authorCity ? ` · ${previewRoute.authorCity}` : ""} ·{" "}
                  {previewRoute.departureDate} · {previewRoute.departureTime || "06:30"}
                </p>
              </div>
              <button
                type="button"
                className="community-preview-close"
                onClick={() => setPreviewRoute(null)}
                aria-label="Đóng chi tiết lộ trình"
              >
                ×
              </button>
            </div>

            {previewRoute.description && (
              <p className="community-preview-desc">{previewRoute.description}</p>
            )}

            <div className="community-preview-stats">
              <span className="weather-fit-badge">
                {Math.round(previewRoute.weatherFitScore)}% Hợp thời tiết
              </span>
              <span className="card-meta-pill">
                {formatDistance(previewRoute.distanceKm)}
              </span>
              <span className="card-meta-pill">
                {stayMinutes > 0
                  ? `Tổng ${formatDuration(totalTripMinutes)}`
                  : `Di chuyển ${formatDuration(travelMinutes)}`}
              </span>
              {stayMinutes > 0 && (
                <span className="card-meta-pill">
                  Đi {formatDuration(travelMinutes)} · Dừng {formatDuration(stayMinutes)}
                </span>
              )}
              <span className="card-meta-pill">{previewRoute.stops.length} điểm dừng</span>
            </div>

            <RouteMiniMap stops={previewRoute.stops} />

            <p className="community-preview-snapshot-note">
              {hasSnapshot
                ? `Ảnh chụp thời tiết lúc đăng${snapshotDate ? ` (${snapshotDate})` : ""} — có thể khác thời tiết hiện tại.`
                : "Tác giả không đính kèm ảnh chụp thời tiết lúc đăng."}
            </p>

            <div className="community-preview-stops">
              {previewRoute.stops.map((stop, idx) => {
                const weather = byStopIndex[idx];
                return (
                  <div key={`${stop.id}-${idx}`} className="community-preview-stop">
                    <span className="community-preview-num">{idx + 1}</span>
                    <div className="community-preview-stop-body">
                      <div className="community-preview-stop-name">{stop.name}</div>
                      {stop.address && (
                        <div className="community-preview-stop-addr">{stop.address}</div>
                      )}
                    </div>
                    {weather && (
                      <span
                        className="community-preview-stop-weather"
                        title="Nhiệt độ tại thời điểm đăng bài"
                      >
                        <img
                          src={getWeatherIcon(weather.weatherCode)}
                          alt=""
                          width={16}
                          height={16}
                        />
                        {Math.round(weather.temperature)}°C
                      </span>
                    )}
                  </div>
                );
              })}

              {unmatched.length > 0 && (
                <div className="community-preview-unmatched">
                  <span className="community-preview-unmatched-label">
                    Ảnh chụp thời tiết bổ sung lúc đăng:
                  </span>
                  <div className="community-preview-unmatched-list">
                    {unmatched.map((item, idx) => (
                      <span key={`${item.name}-${idx}`} className="community-preview-stop-weather">
                        <img
                          src={getWeatherIcon(item.weatherCode)}
                          alt=""
                          width={15}
                          height={15}
                        />
                        {item.name} {Math.round(item.temperature)}°C
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="community-preview-footer">
              <button
                type="button"
                className="community-banner-retry"
                onClick={() => setPreviewRoute(null)}
              >
                Đóng
              </button>
              <button
                type="button"
                className="community-publish-btn"
                onClick={() => {
                  const id = previewRoute.id;
                  setPreviewRoute(null);
                  router.push(`/planner?template=${encodeURIComponent(id)}`);
                }}
              >
                Dùng mẫu này
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </>
  );
}

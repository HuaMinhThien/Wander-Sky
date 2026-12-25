import { getSupabaseClient } from "@/lib/supabase";
import type {
  CommunityRoute,
  CommunitySortOption,
  CommunityStopWeatherPreview,
  PublishRouteInput,
} from "@/types/community";
import type { TransportMode, Trip, TripStop, TripType } from "@/types/trip";

export interface AuthUserSummary {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_TRIP_TYPES: readonly TripType[] = ["Đi chơi", "Hẹn hò", "Nhóm bạn", "Du lịch", "Dạo phố"];
const VALID_MODES: readonly TransportMode[] = ["car", "motorbike", "bike", "walk"];

function getLocalTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function ensureUuid(value: string): string {
  return UUID_RE.test(value) ? value : crypto.randomUUID();
}

function pickMetadataString(
  metadata: Record<string, unknown> | undefined,
  keys: readonly string[]
): string {
  if (!metadata) return "";
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
}

function sanitizeAvatarUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

function toUserSummary(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): AuthUserSummary {
  const email = user.email ?? "";
  const rawName = pickMetadataString(user.user_metadata, [
    "display_name",
    "full_name",
    "name",
  ]);
  const displayName = rawName || email.split("@")[0] || "Người dùng";
  const avatarUrl =
    sanitizeAvatarUrl(user.user_metadata?.avatar_url) ??
    sanitizeAvatarUrl(user.user_metadata?.picture);
  return avatarUrl
    ? { id: user.id, email, displayName, avatarUrl }
    : { id: user.id, email, displayName };
}

export function mapAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Email hoặc mật khẩu chưa chính xác.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email chưa được xác nhận. Vui lòng kiểm tra hộp thư của bạn.";
  }
  if (lower.includes("user already registered")) {
    return "Email này đã được đăng ký. Vui lòng chuyển sang đăng nhập.";
  }
  if (
    lower.includes("email rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests")
  ) {
    return "Vượt giới hạn gửi email xác nhận của Supabase (tối đa 2 email/giờ ở gói Free). Vui lòng đợi hoặc tắt 'Confirm email' trong Supabase Dashboard → Authentication → Providers → Email.";
  }
  if (lower.includes("password should be at least 6")) {
    return "Mật khẩu cần tối thiểu 6 ký tự.";
  }
  if (lower.includes("unable to validate email") || lower.includes("invalid email")) {
    return "Địa chỉ email không hợp lệ.";
  }
  if (lower.includes("provider is not enabled") || lower.includes("unsupported provider")) {
    return "Đăng nhập Google chưa được bật trên dự án Supabase. Vào Supabase Dashboard → Authentication → Providers → Google để bật.";
  }
  if (lower.includes("access_denied") || lower.includes("cancel")) {
    return "Bạn đã hủy đăng nhập Google.";
  }
  if (lower.includes("redirect")) {
    return "Đường dẫn chuyển hướng OAuth chưa được cấp phép trong Supabase Redirect URLs.";
  }
  if (lower.includes("code verifier") || lower.includes("exchange") || lower.includes("oauth")) {
    return "Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.";
  }
  if (lower.includes("network") || lower.includes("fetch")) {
    return "Không thể kết nối tới máy chủ xác thực. Vui lòng thử lại.";
  }
  return message;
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
      ? Math.round(r.stayMinutes)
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

function sanitizeStops(raw: unknown): TripStop[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeStop).filter((s): s is TripStop => s !== null);
}

function sanitizeWeatherPreview(raw: unknown): CommunityStopWeatherPreview[] {
  if (!Array.isArray(raw)) return [];
  const items: CommunityStopWeatherPreview[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.name !== "string" || !e.name.trim()) continue;
    if (typeof e.temperature !== "number" || !Number.isFinite(e.temperature)) continue;
    if (typeof e.weatherCode !== "number" || !Number.isFinite(e.weatherCode)) continue;
    items.push({
      name: e.name.trim(),
      temperature: Math.round(e.temperature),
      weatherCode: Math.round(e.weatherCode),
    });
  }
  return items;
}

function toTripType(value: unknown): TripType {
  return VALID_TRIP_TYPES.includes(value as TripType) ? (value as TripType) : "Du lịch";
}

function toTransportMode(value: unknown): TransportMode {
  return VALID_MODES.includes(value as TransportMode) ? (value as TransportMode) : "car";
}

function sanitizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const cleaned = raw.trim().replace(/\s+/g, "");
    if (!cleaned) continue;
    const normalized = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
    const key = normalized.toLowerCase();
    if (normalized.length > 1 && !seen.has(key)) {
      seen.add(key);
      out.push(normalized.slice(0, 32));
    }
    if (out.length >= 8) break;
  }
  return out;
}

interface SavedTripRow {
  id: string;
  name: string;
  trip_date: string;
  departure_time: string;
  trip_type: string;
  transport_mode: string;
  stops: unknown;
  updated_at: string;
}

function mapSavedTripRow(row: SavedTripRow): Trip {
  return {
    id: row.id,
    name: row.name?.trim() || "Chuyến đi chưa đặt tên",
    date: /^\d{4}-\d{2}-\d{2}$/.test(row.trip_date) ? row.trip_date : getLocalTodayDate(),
    departureTime: /^\d{2}:\d{2}$/.test(row.departure_time) ? row.departure_time : "06:30",
    tripType: toTripType(row.trip_type),
    transportMode: toTransportMode(row.transport_mode),
    stops: sanitizeStops(row.stops),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

interface CommunityRouteRow {
  id: string;
  user_id: string | null;
  author_name: string;
  author_city: string;
  title: string;
  description: string;
  category: string;
  tags: string[] | null;
  stops: unknown;
  weather_preview: unknown;
  weather_fit_score: number;
  distance_km: number | string;
  duration_minutes: number;
  departure_date: string;
  departure_time: string;
  trip_type: string;
  transport_mode: string;
  include_weather_snapshot: boolean;
  created_at: string;
}

interface ReactionRow {
  route_id: string;
  user_id: string;
  reaction_type: "like" | "bookmark";
}

function mapCommunityRouteRow(
  row: CommunityRouteRow,
  stats: { likesCount: number; bookmarksCount: number; viewerLiked: boolean; viewerBookmarked: boolean }
): CommunityRoute {
  return {
    id: row.id,
    authorId: row.user_id,
    authorName: row.author_name || "Người dùng",
    authorCity: row.author_city || "",
    title: row.title,
    description: row.description || "",
    category: row.category || "Road trip",
    tags: Array.isArray(row.tags) ? row.tags : [],
    stops: sanitizeStops(row.stops),
    weatherPreview: sanitizeWeatherPreview(row.weather_preview),
    weatherFitScore: Number.isFinite(row.weather_fit_score) ? row.weather_fit_score : 90,
    distanceKm: Number(row.distance_km) || 0,
    durationMinutes: Number(row.duration_minutes) || 0,
    departureDate: row.departure_date || getLocalTodayDate(),
    departureTime: row.departure_time || "06:30",
    tripType: toTripType(row.trip_type),
    transportMode: toTransportMode(row.transport_mode),
    includeWeatherSnapshot: Boolean(row.include_weather_snapshot),
    likesCount: stats.likesCount,
    bookmarksCount: stats.bookmarksCount,
    viewerLiked: stats.viewerLiked,
    viewerBookmarked: stats.viewerBookmarked,
    createdAt: row.created_at,
  };
}

async function getVerifiedAuthUser(): Promise<AuthUserSummary | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return toUserSummary(data.user);
}

export async function getCurrentUser(): Promise<AuthUserSummary | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error || !data.session?.user) return null;
  return toUserSummary(data.session.user);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: AuthUserSummary | null; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) {
    return { user: null, error: "Supabase chưa được cấu hình." };
  }
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    return { user: null, error: "Vui lòng nhập đầy đủ email và mật khẩu." };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error || !data.user) {
    return { user: null, error: mapAuthError(error?.message ?? "Đăng nhập thất bại.") };
  }
  return { user: toUserSummary(data.user), error: null };
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<{ user: AuthUserSummary | null; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) {
    return { user: null, error: "Supabase chưa được cấu hình." };
  }
  const cleanEmail = email.trim();
  const cleanName = displayName.trim();
  if (!cleanName) {
    return { user: null, error: "Vui lòng nhập tên hiển thị." };
  }
  if (!cleanEmail || password.length < 6) {
    return { user: null, error: "Email hợp lệ và mật khẩu tối thiểu 6 ký tự là bắt buộc." };
  }

  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: { display_name: cleanName },
    },
  });
  if (error) {
    return { user: null, error: mapAuthError(error.message) };
  }
  if (!data.session || !data.user) {
    return {
      user: null,
      error: "Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản rồi đăng nhập.",
    };
  }
  return { user: toUserSummary(data.user), error: null };
}

async function isGoogleProviderEnabled(): Promise<boolean | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { external?: { google?: boolean } };
    return typeof data?.external?.google === "boolean" ? data.external.google : null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<{ error: string | null }> {
  const client = getSupabaseClient();
  if (!client) {
    return { error: "Supabase chưa được cấu hình." };
  }
  if (typeof window === "undefined") {
    return { error: "Không thể khởi tạo đăng nhập Google." };
  }

  const googleEnabled = await isGoogleProviderEnabled();
  if (googleEnabled === false) {
    return { error: mapAuthError("Unsupported provider: provider is not enabled") };
  }

  const redirectTo = window.location.origin + window.location.pathname + window.location.search;
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });

  if (error) {
    return { error: mapAuthError(error.message || "Không thể đăng nhập bằng Google.") };
  }
  return { error: null };
}

export async function signOut(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function listCloudTrips(): Promise<Trip[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const user = await getCurrentUser();
  if (!user) return [];

  const { data, error } = await client
    .from("saved_trips")
    .select("id, name, trip_date, departure_time, trip_type, transport_mode, stops, updated_at")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error || !Array.isArray(data)) return [];
  return (data as SavedTripRow[]).map(mapSavedTripRow);
}

export async function upsertCloudTrip(
  trip: Trip,
  options?: { isShared?: boolean }
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase chưa được cấu hình." };
  }
  const user = await getVerifiedAuthUser();
  if (!user) {
    return { ok: false, error: "Vui lòng đăng nhập để lưu chuyến đi lên đám mây." };
  }

  const normalizedId = ensureUuid(trip.id);
  const payload: Record<string, unknown> = {
    id: normalizedId,
    user_id: user.id,
    name: trip.name.trim() || "Chuyến đi chưa đặt tên",
    trip_date: /^\d{4}-\d{2}-\d{2}$/.test(trip.date) ? trip.date : getLocalTodayDate(),
    departure_time: /^\d{2}:\d{2}$/.test(trip.departureTime) ? trip.departureTime : "06:30",
    trip_type: toTripType(trip.tripType),
    transport_mode: toTransportMode(trip.transportMode),
    stops: sanitizeStops(trip.stops),
    updated_at: new Date().toISOString(),
  };

  if (options?.isShared !== undefined) {
    payload.is_shared = options.isShared;
  }

  const { error } = await client.from("saved_trips").upsert(payload, { onConflict: "id" });
  if (error) {
    return { ok: false, error: "Không thể đồng bộ chuyến đi lên đám mây." };
  }
  return { ok: true, id: normalizedId };
}

export async function deleteCloudTrip(tripId: string): Promise<boolean> {
  if (!UUID_RE.test(tripId)) return false;
  const client = getSupabaseClient();
  if (!client) return false;
  const user = await getVerifiedAuthUser();
  if (!user) return false;

  const { error } = await client
    .from("saved_trips")
    .delete()
    .eq("id", tripId)
    .eq("user_id", user.id);

  return !error;
}

export async function fetchSharedTrip(routeId: string): Promise<Trip | null> {
  if (!UUID_RE.test(routeId)) return null;
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from("saved_trips")
    .select("id, name, trip_date, departure_time, trip_type, transport_mode, stops, updated_at")
    .eq("id", routeId)
    .eq("is_shared", true)
    .maybeSingle();

  if (error || !data) return null;
  return mapSavedTripRow(data as SavedTripRow);
}

export async function fetchCommunityRoutes(params?: {
  category?: string;
  search?: string;
  sort?: CommunitySortOption;
}): Promise<CommunityRoute[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  let query = client
    .from("community_routes")
    .select(
      "id, user_id, author_name, author_city, title, description, category, tags, stops, weather_preview, weather_fit_score, distance_km, duration_minutes, departure_date, departure_time, trip_type, transport_mode, include_weather_snapshot, created_at"
    )
    .order("created_at", { ascending: false });

  if (params?.category && params.category !== "Tất cả") {
    query = query.eq("category", params.category);
  }

  const [{ data: routeRows, error }, viewer] = await Promise.all([query, getCurrentUser()]);
  if (error || !Array.isArray(routeRows) || routeRows.length === 0) return [];

  const typedRows = routeRows as CommunityRouteRow[];
  const routeIds = typedRows.map((r) => r.id);

  const { data: reactionRows } = await client
    .from("community_reactions")
    .select("route_id, user_id, reaction_type")
    .in("route_id", routeIds);

  const statsMap = new Map<
    string,
    { likesCount: number; bookmarksCount: number; viewerLiked: boolean; viewerBookmarked: boolean }
  >();

  if (Array.isArray(reactionRows)) {
    for (const r of reactionRows as ReactionRow[]) {
      const current = statsMap.get(r.route_id) ?? {
        likesCount: 0,
        bookmarksCount: 0,
        viewerLiked: false,
        viewerBookmarked: false,
      };
      if (r.reaction_type === "like") {
        current.likesCount += 1;
        if (viewer && r.user_id === viewer.id) current.viewerLiked = true;
      } else if (r.reaction_type === "bookmark") {
        current.bookmarksCount += 1;
        if (viewer && r.user_id === viewer.id) current.viewerBookmarked = true;
      }
      statsMap.set(r.route_id, current);
    }
  }

  let routes = typedRows.map((row) =>
    mapCommunityRouteRow(
      row,
      statsMap.get(row.id) ?? {
        likesCount: 0,
        bookmarksCount: 0,
        viewerLiked: false,
        viewerBookmarked: false,
      }
    )
  );

  const search = params?.search?.trim().toLowerCase();
  if (search) {
    routes = routes.filter((route) => {
      const haystack = [
        route.title,
        route.description,
        route.authorName,
        route.authorCity,
        route.category,
        ...route.tags,
        ...route.stops.map((s) => s.name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(search);
    });
  }

  const sort = params?.sort ?? "most_liked";
  if (sort === "most_saved") {
    routes.sort(
      (a, b) =>
        b.bookmarksCount - a.bookmarksCount ||
        b.likesCount - a.likesCount ||
        b.createdAt.localeCompare(a.createdAt)
    );
  } else if (sort === "most_liked") {
    routes.sort(
      (a, b) =>
        b.likesCount - a.likesCount ||
        b.weatherFitScore - a.weatherFitScore ||
        b.createdAt.localeCompare(a.createdAt)
    );
  }

  return routes;
}

export async function fetchCommunityRouteAsTrip(
  routeId: string,
  onDateAdjusted?: (oldDate: string, newDate: string) => void
): Promise<Trip | null> {
  if (!UUID_RE.test(routeId)) return null;
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from("community_routes")
    .select("title, departure_date, departure_time, trip_type, transport_mode, stops")
    .eq("id", routeId)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as {
    title: string;
    departure_date: string;
    departure_time: string;
    trip_type: string;
    transport_mode: string;
    stops: unknown;
  };

  const today = getLocalTodayDate();
  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(row.departure_date);
  let resolvedDate = isValidDate ? row.departure_date : today;
  if (isValidDate && row.departure_date < today) {
    resolvedDate = today;
    onDateAdjusted?.(row.departure_date, today);
  }

  return {
    id: crypto.randomUUID(),
    name: row.title?.trim() || "Lộ trình từ cộng đồng",
    date: resolvedDate,
    departureTime: /^\d{2}:\d{2}$/.test(row.departure_time) ? row.departure_time : "06:30",
    tripType: toTripType(row.trip_type),
    transportMode: toTransportMode(row.transport_mode),
    stops: sanitizeStops(row.stops).map((stop) => ({
      ...stop,
      id: `${stop.id}-${crypto.randomUUID().slice(0, 6)}`,
    })),
    updatedAt: new Date().toISOString(),
  };
}

export async function toggleCommunityReaction(
  routeId: string,
  reactionType: "like" | "bookmark"
): Promise<{ active: boolean; requiresAuth?: boolean; error?: string }> {
  if (!UUID_RE.test(routeId)) {
    return { active: false, error: "Lộ trình không hợp lệ." };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { active: false, error: "Supabase chưa được cấu hình." };
  }
  const user = await getVerifiedAuthUser();
  if (!user) {
    return { active: false, requiresAuth: true };
  }

  const { data: existing, error: checkError } = await client
    .from("community_reactions")
    .select("route_id")
    .eq("route_id", routeId)
    .eq("user_id", user.id)
    .eq("reaction_type", reactionType)
    .maybeSingle();

  if (checkError) {
    return { active: false, error: "Không thể cập nhật tương tác." };
  }

  if (existing) {
    const { error: delError } = await client
      .from("community_reactions")
      .delete()
      .eq("route_id", routeId)
      .eq("user_id", user.id)
      .eq("reaction_type", reactionType);
    if (delError) {
      return { active: true, error: "Không thể bỏ tương tác." };
    }
    return { active: false };
  }

  const { error: insError } = await client.from("community_reactions").insert({
    route_id: routeId,
    user_id: user.id,
    reaction_type: reactionType,
  });
  if (insError) {
    return { active: false, error: "Không thể lưu tương tác." };
  }
  return { active: true };
}

export async function publishCommunityRoute(
  input: PublishRouteInput
): Promise<{ route: CommunityRoute | null; requiresAuth?: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { route: null, error: "Supabase chưa được cấu hình." };
  }
  const user = await getVerifiedAuthUser();
  if (!user) {
    return { route: null, requiresAuth: true };
  }

  const title = input.title.trim();
  if (!title) {
    return { route: null, error: "Vui lòng nhập tiêu đề lộ trình." };
  }

  const stops = sanitizeStops(input.stops);
  if (stops.length < 2) {
    return { route: null, error: "Lộ trình cần tối thiểu 2 điểm dừng hợp lệ." };
  }

  const weatherPreview = input.includeWeatherSnapshot
    ? sanitizeWeatherPreview(input.weatherPreview)
    : [];

  const payload = {
    user_id: user.id,
    author_name: user.displayName,
    author_city: (input.authorCity ?? "").trim().slice(0, 60),
    title: title.slice(0, 120),
    description: input.description.trim().slice(0, 500),
    category: input.category.trim() || "Road trip",
    tags: sanitizeTags(input.tags),
    stops,
    weather_preview: weatherPreview,
    weather_fit_score: Math.max(0, Math.min(100, Math.round(input.weatherFitScore || 90))),
    distance_km: Math.max(0, Math.round(input.distanceKm * 10) / 10),
    duration_minutes: Math.max(0, Math.round(input.durationMinutes)),
    departure_date: /^\d{4}-\d{2}-\d{2}$/.test(input.departureDate)
      ? input.departureDate
      : getLocalTodayDate(),
    departure_time: /^\d{2}:\d{2}$/.test(input.departureTime) ? input.departureTime : "06:30",
    trip_type: toTripType(input.tripType),
    transport_mode: toTransportMode(input.transportMode),
    include_weather_snapshot: Boolean(input.includeWeatherSnapshot),
  };

  const { data, error } = await client
    .from("community_routes")
    .insert(payload)
    .select(
      "id, user_id, author_name, author_city, title, description, category, tags, stops, weather_preview, weather_fit_score, distance_km, duration_minutes, departure_date, departure_time, trip_type, transport_mode, include_weather_snapshot, created_at"
    )
    .single();

  if (error || !data) {
    return { route: null, error: "Không thể đăng lộ trình. Vui lòng thử lại." };
  }

  return {
    route: mapCommunityRouteRow(data as CommunityRouteRow, {
      likesCount: 0,
      bookmarksCount: 0,
      viewerLiked: false,
      viewerBookmarked: false,
    }),
  };
}

export async function deleteCommunityRoute(
  routeId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!UUID_RE.test(routeId)) {
    return { ok: false, error: "Lộ trình không hợp lệ." };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase chưa được cấu hình." };
  }
  const user = await getVerifiedAuthUser();
  if (!user) {
    return { ok: false, error: "Vui lòng đăng nhập để xóa lộ trình." };
  }

  const { data, error } = await client
    .from("community_routes")
    .delete()
    .eq("id", routeId)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    return { ok: false, error: "Không thể xóa lộ trình. Vui lòng thử lại." };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "Không tìm thấy lộ trình hoặc bạn không có quyền xóa." };
  }
  return { ok: true };
}

import type { TransportMode, TripStop, TripType } from "./trip";

export type CommunityCategory =
  | "Tất cả"
  | "Road trip"
  | "Hẹn hò & Chill"
  | "Hẹn hò"
  | "Chill"
  | "Nhóm bạn"
  | "Tránh mưa"
  | "Cuối tuần"
  | "Đà Lạt";

export const COMMUNITY_CATEGORIES: readonly CommunityCategory[] = [
  "Tất cả",
  "Road trip",
  "Hẹn hò & Chill",
  "Hẹn hò",
  "Chill",
  "Nhóm bạn",
  "Tránh mưa",
  "Cuối tuần",
  "Đà Lạt",
];

export const PUBLISH_CATEGORIES: readonly Exclude<CommunityCategory, "Tất cả">[] = [
  "Road trip",
  "Hẹn hò & Chill",
  "Hẹn hò",
  "Chill",
  "Nhóm bạn",
  "Tránh mưa",
  "Cuối tuần",
  "Đà Lạt",
];

export const SUGGESTED_COMMUNITY_TAGS: readonly string[] = [
  "#DuLichDaLat",
  "#TranhMua",
  "#CaPheChill",
  "#HenHoSaiGon",
  "#CuoiTuan",
];

export type CommunitySortOption = "most_liked" | "newest" | "most_saved";

export interface CommunityStopWeatherPreview {
  name: string;
  temperature: number;
  weatherCode: number;
}

export interface CommunityRoute {
  id: string;
  authorId: string | null;
  authorName: string;
  authorCity: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  stops: TripStop[];
  weatherPreview: CommunityStopWeatherPreview[];
  weatherFitScore: number;
  distanceKm: number;
  durationMinutes: number;
  departureDate: string;
  departureTime: string;
  tripType: TripType;
  transportMode: TransportMode;
  includeWeatherSnapshot: boolean;
  likesCount: number;
  bookmarksCount: number;
  viewerLiked: boolean;
  viewerBookmarked: boolean;
  createdAt: string;
}

export interface PublishRouteInput {
  title: string;
  description: string;
  category: string;
  tags: string[];
  stops: TripStop[];
  weatherPreview: CommunityStopWeatherPreview[];
  weatherFitScore: number;
  distanceKm: number;
  durationMinutes: number;
  departureDate: string;
  departureTime: string;
  tripType: TripType;
  transportMode: TransportMode;
  includeWeatherSnapshot: boolean;
  authorCity?: string;
}

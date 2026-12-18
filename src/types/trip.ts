export type TransportMode = "car" | "motorbike" | "bike" | "walk";

export type TripType = "Đi chơi" | "Hẹn hò" | "Nhóm bạn" | "Du lịch" | "Dạo phố";

export type SpaceType = "indoor" | "outdoor";

export interface TripStop {
  id: string;
  name: string;
  address?: string;
  lat: number;
  lon: number;
  stayMinutes: number;
  spaceType: SpaceType;
}

export interface Trip {
  id: string;
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  date: string;
  departureTime: string;
  tripType: TripType;
  transportMode: TransportMode;
  stops: TripStop[];
  updatedAt: string;
}

export interface PlaceSearchResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lon: number;
  spaceType: SpaceType;
  category?: string;
}

export interface RecommendedPlace {
  place: PlaceSearchResult;
  distanceFromRouteKm: number;
  insertAfterIndex: number;
  estimatedArrivalTime: string;
  timeSlotLabel: string;
  weatherCompatible: boolean;
  weatherNote: string;
  score: number;
}

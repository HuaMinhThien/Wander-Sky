"use client";

import type { CommunityRoute } from "@/types/community";
import type { Trip } from "@/types/trip";

export interface PublishRouteModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableTrips?: Trip[];
  initialTrip?: Trip | null;
  onRequireAuth?: () => void;
  onPublished?: (route: CommunityRoute) => void;
}

export function PublishRouteModal(_props: PublishRouteModalProps) {
  return null;
}

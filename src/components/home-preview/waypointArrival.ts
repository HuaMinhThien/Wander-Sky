export interface WaypointArrivalTransition {
  changed: boolean;
  shouldAnnounce: boolean;
  hasAnnounced: boolean;
  announcement: string | null;
}

export function getWaypointArrivalTransition(
  wasReached: boolean,
  isReached: boolean,
  hasAnnounced: boolean,
  label: string,
  announceOnReach = true
): WaypointArrivalTransition {
  const changed = wasReached !== isReached;
  const shouldAnnounce =
    announceOnReach && isReached && !wasReached && !hasAnnounced;

  return {
    changed,
    shouldAnnounce,
    hasAnnounced: hasAnnounced || shouldAnnounce,
    announcement: shouldAnnounce
      ? label
        ? `Đã đến điểm dừng: ${label}`
        : "Đã đến điểm dừng"
      : null,
  };
}

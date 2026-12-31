export interface WaypointArrivalTransition {
  changed: boolean;
  shouldAnnounce: boolean;
  hasAnnounced: boolean;
}

export function getWaypointArrivalTransition(
  wasReached: boolean,
  isReached: boolean,
  hasAnnounced: boolean,
  announceOnReach = true
): WaypointArrivalTransition {
  const changed = wasReached !== isReached;
  const shouldAnnounce =
    announceOnReach && isReached && !wasReached && !hasAnnounced;

  return {
    changed,
    shouldAnnounce,
    hasAnnounced: hasAnnounced || shouldAnnounce,
  };
}

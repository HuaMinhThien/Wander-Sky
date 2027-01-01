export type CtaVideoPlaybackConditions = {
  mediaAllowed: boolean;
  isIntersecting: boolean;
  isDocumentVisible: boolean;
};

export function isCtaVideoPlaybackEligible({
  mediaAllowed,
  isIntersecting,
  isDocumentVisible,
}: CtaVideoPlaybackConditions): boolean {
  return mediaAllowed && isIntersecting && isDocumentVisible;
}

export type CtaVideoPlaybackTarget = Pick<
  HTMLVideoElement,
  "muted" | "currentTime" | "play" | "pause"
>;

export function syncCtaVideoPlayback(
  video: CtaVideoPlaybackTarget,
  eligible: boolean
): Promise<void> | null {
  if (!eligible) {
    video.pause();
    video.currentTime = 0;
    return null;
  }

  video.muted = true;
  return video.play();
}

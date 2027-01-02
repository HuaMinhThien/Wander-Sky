import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  QUICK_CITY_PRESETS,
  formatPlaceSubtitle,
  rankAndDedupePlaces,
} from "../src/components/home-preview/placeUtils.ts";
import { getWaypointArrivalTransition } from "../src/components/home-preview/waypointArrival.ts";
import {
  isCtaVideoPlaybackEligible,
  syncCtaVideoPlayback,
} from "../src/components/home-preview/ctaVideoPlayback.ts";
import type { PlaceSearchResult } from "../src/types/trip.ts";

test("CTA video eligibility tracks viewport and document visibility transitions", () => {
  const conditions = { mediaAllowed: true, isIntersecting: false, isDocumentVisible: true };
  assert.equal(isCtaVideoPlaybackEligible(conditions), false);
  assert.equal(isCtaVideoPlaybackEligible({ ...conditions, isIntersecting: true }), true);
  assert.equal(
    isCtaVideoPlaybackEligible({ ...conditions, isIntersecting: true, isDocumentVisible: false }),
    false
  );
  assert.equal(
    isCtaVideoPlaybackEligible({ ...conditions, mediaAllowed: false, isIntersecting: true }),
    false,
    "mobile, save-data, and reduced-motion settings keep the poster fallback"
  );
});

test("CTA video playback pauses and resets offscreen, then resumes muted", async () => {
  const calls: string[] = [];
  const video = {
    muted: false,
    currentTime: 5.25,
    pause: () => calls.push("pause"),
    play: async () => {
      calls.push("play");
    },
  };

  syncCtaVideoPlayback(video, false);
  assert.deepEqual(calls, ["pause"]);
  assert.equal(video.currentTime, 0);

  await syncCtaVideoPlayback(video, true);
  assert.equal(video.muted, true);
  assert.deepEqual(calls, ["pause", "play"]);
});

test("waypoint arrival announces once when a leg first becomes reached", () => {
  const beforeArrival = getWaypointArrivalTransition(false, false, false, "Đà Lạt");
  assert.deepEqual(beforeArrival, {
    changed: false,
    shouldAnnounce: false,
    hasAnnounced: false,
    announcement: null,
  });

  const arrival = getWaypointArrivalTransition(false, true, beforeArrival.hasAnnounced, "Đà Lạt");
  assert.deepEqual(arrival, {
    changed: true,
    shouldAnnounce: true,
    hasAnnounced: true,
    announcement: "Đã đến điểm dừng: Đà Lạt",
  });

  const unchangedReached = getWaypointArrivalTransition(true, true, arrival.hasAnnounced, "Đà Lạt");
  assert.deepEqual(unchangedReached, {
    changed: false,
    shouldAnnounce: false,
    hasAnnounced: true,
    announcement: null,
  });

  const scrolledBack = getWaypointArrivalTransition(true, false, unchangedReached.hasAnnounced, "Đà Lạt");
  assert.deepEqual(scrolledBack, {
    changed: true,
    shouldAnnounce: false,
    hasAnnounced: true,
    announcement: null,
  });

  const reachedAgain = getWaypointArrivalTransition(false, true, scrolledBack.hasAnnounced, "Đà Lạt");
  assert.deepEqual(reachedAgain, {
    changed: true,
    shouldAnnounce: false,
    hasAnnounced: true,
    announcement: null,
  });
});

test("rankAndDedupePlaces prioritizes city matches and collapses duplicate expressway noise", () => {
  const noisy: PlaceSearchResult[] = [
    {
      id: "r1",
      name: "Ring Road 3 Expressway (Hanoi)",
      displayName: "Ring Road 3 Expressway (Hanoi), Linh Nam Ward, Hanoi, Vietnam",
      lat: 20.98,
      lon: 105.89,
      spaceType: "outdoor",
    },
    {
      id: "r2",
      name: "Ring Road 3 Expressway (Hanoi)",
      displayName: "Ring Road 3 Expressway (Hanoi), Vinh Hung, Hanoi, Vietnam",
      lat: 20.99,
      lon: 105.88,
      spaceType: "outdoor",
    },
    {
      id: "city",
      name: "Hanoi",
      displayName: "Hanoi, Vietnam",
      lat: 21.0285,
      lon: 105.8542,
      spaceType: "outdoor",
      category: "city",
    },
    {
      id: "landmark",
      name: "Hanoi Old Quarter",
      displayName: "Hanoi Old Quarter, Hoan Kiem, Hanoi, Vietnam",
      lat: 21.0352,
      lon: 105.8498,
      spaceType: "outdoor",
      category: "attraction",
    },
  ];

  const ranked = rankAndDedupePlaces(noisy, "Hà Nội", 5);
  assert.equal(ranked[0]?.id, "city");
  assert.equal(ranked[1]?.id, "landmark");
  assert.equal(
    ranked.some((item) => /expressway/i.test(item.name)),
    false,
    "expressway segments should be filtered out when non-road matches exist"
  );
});

test("rankAndDedupePlaces keeps road results when the user searches for a road", () => {
  const items: PlaceSearchResult[] = [
    {
      id: "road-1",
      name: "Đường cao tốc Vành đai 3",
      displayName: "Đường cao tốc Vành đai 3, Hà Nội, Việt Nam",
      lat: 20.99,
      lon: 105.85,
      spaceType: "outdoor",
    },
    {
      id: "road-2",
      name: "Đường cao tốc Vành đai 3",
      displayName: "Đường cao tốc Vành đai 3, Hoàng Mai, Hà Nội, Việt Nam",
      lat: 20.97,
      lon: 105.86,
      spaceType: "outdoor",
    },
  ];

  const ranked = rankAndDedupePlaces(items, "cao tốc Vành đai 3", 5);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0]?.id, "road-1");
});

test("formatPlaceSubtitle removes redundant leading name prefix", () => {
  const place: PlaceSearchResult = {
    id: "p1",
    name: "Đà Lạt",
    displayName: "Đà Lạt, Tỉnh Lâm Đồng, Việt Nam",
    lat: 11.9082632,
    lon: 108.4572089,
    spaceType: "outdoor",
  };

  assert.equal(formatPlaceSubtitle(place), "Tỉnh Lâm Đồng, Việt Nam");
  assert.equal(
    formatPlaceSubtitle({ ...place, displayName: "Đà Lạt" }),
    ""
  );
});

test("QUICK_CITY_PRESETS all include valid coordinates for Planner handoff", () => {
  assert.ok(QUICK_CITY_PRESETS.length >= 4);
  for (const preset of QUICK_CITY_PRESETS) {
    assert.ok(preset.name.trim().length > 0);
    assert.ok(Number.isFinite(preset.lat) && Math.abs(preset.lat) <= 90);
    assert.ok(Number.isFinite(preset.lon) && Math.abs(preset.lon) <= 180);
  }
});

test("home-preview uses existing web assets, alternating route markers, and reduced-motion fallbacks", () => {
  const tsx = readFileSync(
    new URL("../src/components/home-preview/HomePreview.tsx", import.meta.url),
    "utf8"
  );
  const css = readFileSync(
    new URL("../src/app/home-preview/home-preview.css", import.meta.url),
    "utf8"
  );

  // Route inspiration cards use real product screenshots instead of bg-today-large.svg
  const routeBlock = tsx.match(/const ROUTE_INSPIRATIONS = \[[\s\S]*?\] as const;/)?.[0] ?? "";
  assert.ok(routeBlock.length > 0);
  assert.equal(routeBlock.includes("bg-today-large.svg"), false);
  assert.ok(routeBlock.includes("/img-thumbnail/tab1.png"));
  assert.ok(routeBlock.includes("/img-thumbnail/tab2.png"));
  assert.ok(routeBlock.includes("/img-thumbnail/tab3.png"));

  // Alternating left/right/center route markers
  assert.match(tsx, /markerSide:\s*"left"/);
  assert.match(tsx, /markerSide:\s*"right"/);
  assert.match(tsx, /markerSide:\s*"center"/);

  // Distinct route leg variants, geometries, colors, and progress-gated waypoint dots
  const specsBlock = tsx.match(/const ROUTE_LEG_SPECS[\s\S]*?\n\};/)?.[0] ?? "";
  assert.ok(specsBlock.length > 0, "ROUTE_LEG_SPECS should be defined");
  const variants = ["sweep-left", "step-right", "chamfer-left", "wave-right", "hook-center"];
  for (const variant of variants) {
    assert.ok(specsBlock.includes(`"${variant}"`), `missing route leg variant ${variant}`);
    assert.ok(tsx.includes(`variant="${variant}"`), `missing RouteLegConnector usage for ${variant}`);
  }
  const pathMatches = Array.from(specsBlock.matchAll(/pathD:\s*(?:\r?\n\s*)?"([^"]+)"/g)).map(
    (m) => m[1]
  );
  assert.equal(pathMatches.length, 10, "expected 5 desktop + 5 mobile route path strings");
  assert.equal(new Set(pathMatches).size, 10, "every route leg path must be distinct");

  const endColors = Array.from(specsBlock.matchAll(/endColor:\s*"([^"]+)"/g)).map((m) => m[1]);
  assert.equal(endColors.length, 5, "expected 5 arrival stop colors");
  assert.equal(new Set(endColors).size, 5, "each stop waypoint should have its own color");

  // Non-color-only arrival cue (checkmark icon + screen-reader status) and late arrival trigger
  assert.match(tsx, /className="hp-waypoint-check"/);
  assert.match(tsx, /data-hp-leg-status=""/);
  assert.match(tsx, /data-hp-leg-status=""[\s\S]*?role="status"[\s\S]*?aria-live="polite"/);
  assert.match(tsx, /data-hp-leg-label=""/);
  assert.match(tsx, /getWaypointArrivalTransition\(/);
  assert.match(tsx, /statusEl\.textContent = transition\.announcement/);
  assert.match(tsx, /setLegReached\(leg,\s*p >= 0\.95\)/);
  assert.match(css, /\.hp-leg-svg-mobile/);
  assert.match(css, /\.hp-waypoint-dot/);
  assert.match(css, /\.hp-route-leg\.is-reached \.hp-waypoint-check/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-waypoint-dot/);

  // Location picker excludes boxy inner outline and styles :focus-within on shell
  assert.match(css, /\.hp-input-shell input\.hp-place-input:focus-visible/);
  assert.match(css, /input:not\(\.hp-place-input\):not\(\.hp-time-input\)\):focus-visible/);

  // Contained parallax strip + reduced-motion disable rules
  assert.match(css, /\.hp-window-bg-art/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\[data-hp-text-reveal\]/);

  // Hero uses the v4 coastal route backdrop image with decorative semantics only on /home-preview
  const heroBlock = tsx.match(/\{\/\* HERO \*\/\}[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(heroBlock.includes("/images/home-preview-hero-v4.webp"));
  assert.match(heroBlock, /className="hp-hero-backdrop"\s+aria-hidden="true"/);
  assert.match(heroBlock, /alt=""/);
  assert.equal(heroBlock.includes("bg-today-large.svg"), false);
  assert.equal(heroBlock.includes("hp-hero-showcase"), false);
  assert.match(css, /\.hp-hero-photo/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-hero-photo/);

  // Final CTA uses silent looping video with poster/static fallback for mobile, data-saver, and reduced motion
  const ctaBlock = tsx.match(/\{\/\* SECTION 5: CLOSING CTA \*\/\}[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(ctaBlock.includes("/videos/home-preview-cta-loop.mp4"));
  assert.ok(ctaBlock.includes("/images/home-preview-cta-poster.webp"));
  assert.equal(ctaBlock.includes("bg-today-large.svg"), false);
  assert.match(ctaBlock, /className="hp-cta-media"\s+aria-hidden="true"/);
  assert.match(ctaBlock, /<img[\s\S]*?alt=""[\s\S]*?className="hp-cta-poster"/);
  assert.match(ctaBlock, /<video[\s\S]*?autoPlay[\s\S]*?muted[\s\S]*?loop[\s\S]*?playsInline/);
  assert.match(ctaBlock, /aria-hidden="true"/);
  assert.match(ctaBlock, /className="hp-cta-scrim"/);
  assert.match(tsx, /saveData/);
  assert.match(tsx, /mqReduced\.matches/);
  assert.match(tsx, /mqMobile\.matches/);
  assert.match(tsx, /new IntersectionObserver/);
  assert.match(tsx, /document\.visibilityState === "visible"/);
  assert.match(tsx, /syncCtaVideoPlayback\(video, shouldPlayCtaVideo\)/);
  assert.match(css, /\.hp-cta-scrim/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.hp-cta-video\s*\{\s*display:\s*none !important;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-cta-video\s*\{\s*display:\s*none !important;/);

  // Stage 4: balanced 2-column cards, sample route + secondary chips, weather preview + 3 labels, static labels, and subtle border-draw motion
  const stage4Block = tsx.match(/\{\/\* SECTION 4: EXPLORE & QUICK WEATHER \*\/\}[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(stage4Block.includes("STAGE4_SAMPLE_ROUTE.title"));
  assert.ok(stage4Block.includes("STAGE4_SAMPLE_ROUTE.stops.map"));
  assert.ok(stage4Block.includes("hp-topic-chips"));
  assert.ok(stage4Block.includes("STAGE4_WEATHER_PREVIEW.ranges.map"));
  assert.equal((stage4Block.match(/Bản xem trước/g) ?? []).length, 2);
  assert.match(stage4Block, /href="\/community"[\s\S]*?hp-bento-cta/);
  assert.match(stage4Block, /href="\/"[\s\S]*?hp-bento-cta/);
  assert.match(css, /\.hp-bento-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /\.hp-bento-card::before\s*\{[\s\S]*?clip-path:/);
  assert.match(css, /translate3d\(0,\s*-3px,\s*0\)/);
  assert.match(css, /scale\(1\.03\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-bento-card::before/);
});

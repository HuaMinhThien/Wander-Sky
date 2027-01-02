import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  QUICK_CITY_PRESETS,
  formatPlaceSubtitle,
  rankAndDedupePlaces,
} from "../src/components/home-preview/placeUtils.ts";
import {
  STAGE1_FEATURED_CATEGORY,
  STAGE1_SECONDARY_POOL,
  STAGE1_SECONDARY_SLOTS,
  getDefaultStage1Cards,
  pickStage1Cards,
} from "../src/components/home-preview/stage1Categories.ts";
import { getWaypointArrivalTransition } from "../src/components/home-preview/waypointArrival.ts";
import { COMMUNITY_CATEGORIES } from "../src/types/community.ts";
import type { PlaceSearchResult } from "../src/types/trip.ts";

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

test("stage1Categories pins Road trip, samples 4 distinct cards from 6-item pool, and maps real local assets", () => {
  const publicDir = join(process.cwd(), "public");
  const allDefs = [STAGE1_FEATURED_CATEGORY, ...STAGE1_SECONDARY_POOL];

  assert.equal(STAGE1_FEATURED_CATEGORY.key, "Road trip");
  assert.deepEqual(
    STAGE1_SECONDARY_POOL.map((d) => d.key),
    ["Hẹn hò", "Tránh mưa", "Nhóm bạn", "Cuối tuần", "Đà Lạt", "Chill"]
  );
  assert.equal(STAGE1_SECONDARY_SLOTS.length, 4);

  for (const def of allDefs) {
    assert.ok(def.images.length >= 2, `${def.key} should map multiple cover images`);
    assert.equal(def.eyebrow.includes("Ưu tiên mái che"), false);
    assert.equal(def.summary.includes("Ưu tiên mái che"), false);
    assert.ok(
      COMMUNITY_CATEGORIES.includes(def.key),
      `${def.key} must be a supported Community category filter`
    );
    assert.equal(
      def.href,
      `/community?category=${encodeURIComponent(def.key)}`,
      `${def.key} must link to its own exact /community?category= filter`
    );
    for (const imgPath of def.images) {
      assert.ok(imgPath.startsWith("/img-thumbnail/"), `${imgPath} must live in public/img-thumbnail`);
      const fullPath = join(publicDir, imgPath.replace(/^\//, ""));
      assert.equal(existsSync(fullPath), true, `missing asset on disk: ${imgPath}`);
    }
  }
  assert.equal(
    new Set(allDefs.map((d) => d.href)).size,
    allDefs.length,
    "every Stage 1 category card must target a distinct /community filter URL"
  );

  // Deterministic SSR initial selection
  const initialA = getDefaultStage1Cards();
  const initialB = getDefaultStage1Cards();
  assert.deepEqual(initialA, initialB);
  assert.equal(initialA.length, 5);
  assert.equal(initialA[0]?.key, "Road trip");
  assert.equal(initialA[0]?.slot, "featured");

  // Randomized selection keeps Road trip featured and samples 4 distinct secondary categories
  const makeRng = (values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
  };
  const pick1 = pickStage1Cards(makeRng([0.05, 0.9, 0.1, 0.8, 0.2, 0.7, 0.3, 0.6, 0.4, 0.5]));
  const pick2 = pickStage1Cards(makeRng([0.95, 0.15, 0.85, 0.25, 0.75, 0.35, 0.65, 0.45, 0.55, 0.05]));

  for (const pick of [pick1, pick2]) {
    assert.equal(pick.length, 5);
    assert.equal(pick[0]?.key, "Road trip");
    assert.equal(pick[0]?.slot, "featured");
    assert.ok(STAGE1_FEATURED_CATEGORY.images.includes(pick[0].image));

    const secondary = pick.slice(1);
    assert.equal(secondary.length, 4);
    assert.equal(new Set(secondary.map((c) => c.key)).size, 4, "4 secondary cards must be distinct");
    assert.deepEqual(
      secondary.map((c) => c.slot),
      [...STAGE1_SECONDARY_SLOTS]
    );
    for (const card of secondary) {
      const def = STAGE1_SECONDARY_POOL.find((d) => d.key === card.key);
      assert.ok(def, `unknown category ${card.key}`);
      assert.ok(def.images.includes(card.image), `image ${card.image} must belong to ${card.key}`);
    }
  }

  assert.notDeepEqual(
    pick1.map((c) => `${c.key}:${c.image}`),
    pick2.map((c) => `${c.key}:${c.image}`),
    "different RNG seeds should produce different selections/covers"
  );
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

  // Stage 1 uses deterministic SSR state and mount-only shuffle from stage1Categories.ts
  assert.ok(tsx.includes('from "@/components/home-preview/stage1Categories"'));
  assert.ok(tsx.includes("useState<Stage1ResolvedCard[]>(() =>\n    getDefaultStage1Cards()\n  )") || tsx.includes("getDefaultStage1Cards()"));
  assert.match(tsx, /useEffect\(\(\) => \{\s*setStage1Cards\(pickStage1Cards\(\)\);\s*\}, \[\]\);/);
  assert.equal(tsx.includes("ROUTE_INSPIRATIONS"), false, "old ROUTE_INSPIRATIONS should be replaced");
  assert.equal(tsx.includes("Ưu tiên mái che"), false, "awkward copy should be replaced");

  const stage1Block = tsx.match(/\{\/\* SECTION 1: COMMUNITY TRIP-TOPIC CATEGORIES \*\/\}[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(stage1Block.includes('id="journeys"'));
  assert.ok(stage1Block.includes("hp-cat-bento"));
  assert.ok(stage1Block.includes("<CategoryMotif accent={item.accent} />"));
  assert.ok(stage1Block.includes("stage1Cards.map"));
  assert.ok(stage1Block.includes('data-stage1-category={item.key}'));
  assert.match(stage1Block, /href="\/community"[\s\S]*?Xem tất cả chủ đề/);
  assert.match(css, /\.hp-cat-bento\s*\{[\s\S]*?grid-template-columns:\s*repeat\(12,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /\.hp-cat-slot-featured\s*\{[\s\S]*?grid-column:\s*1 \/ span 5;[\s\S]*?grid-row:\s*1 \/ span 2;/);
  assert.match(css, /main\.home-preview a\.hp-cat-card:focus-visible/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-cat-card:hover/);

  // /community page safely parses ?category= against COMMUNITY_CATEGORIES
  const communityPage = readFileSync(
    new URL("../src/app/community/page.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(communityPage.includes("COMMUNITY_CATEGORIES"));
  assert.ok(communityPage.includes("resolveInitialCategory"));
  assert.ok(communityPage.includes("initialCategory={initialCategory}"));
  assert.ok(COMMUNITY_CATEGORIES.includes("Tất cả"));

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

  // Final CTA uses a pure SVG/CSS camping roadtrip loop with tree wipes, mobile detail reduction, and reduced-motion static state
  const roadtripTsx = readFileSync(
    new URL("../src/components/home-preview/CampingRoadtripLoop.tsx", import.meta.url),
    "utf8"
  );
  const ctaBlock = tsx.match(/\{\/\* SECTION 5: CLOSING CTA \*\/\}[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(ctaBlock.includes("<CampingRoadtripLoop isActive={isCtaLoopActive} />"));
  assert.equal(ctaBlock.includes("<video"), false);
  assert.equal(ctaBlock.includes("home-preview-cta-loop.mp4"), false);
  assert.equal(ctaBlock.includes("home-preview-cta-poster.webp"), false);
  assert.equal(ctaBlock.includes("bg-today-large.svg"), false);
  assert.match(ctaBlock, /className="hp-cta-media"\s+aria-hidden="true"/);
  assert.match(ctaBlock, /className="hp-cta-scrim"/);
  assert.match(tsx, /const isCtaLoopActive = isCtaIntersecting && isDocumentVisible && !prefersReducedMotion;/);
  assert.match(tsx, /new IntersectionObserver/);
  assert.match(tsx, /document\.visibilityState === "visible"/);
  assert.match(tsx, /prefers-reduced-motion:\s*reduce/);

  // Ordered scenes: Coast -> Mountains -> Sunset -> Starry Night
  const sceneOrder = Array.from(roadtripTsx.matchAll(/data-scene="([^"]+)"/g)).map((m) => m[1]);
  assert.deepEqual(sceneOrder, ["coast", "mountains", "sunset", "night"]);
  assert.match(roadtripTsx, /className="hp-rt-wipe"/);
  assert.match(roadtripTsx, /className="hp-rt-camper"/);
  assert.match(roadtripTsx, /className="hp-rt-road"/);
  assert.match(roadtripTsx, /data-active=\{isActive \? "true" : "false"\}/);
  assert.equal(roadtripTsx.includes("<mask"), false, "crescent moon should use a plain path instead of SVG mask");

  assert.match(css, /\.hp-cta-scrim/);
  assert.match(css, /\.hp-roadtrip\[data-active="true"\] \.hp-rt-scene-coast/);
  assert.match(css, /@keyframes hpRtTreeWipe/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.hp-rt-detail-secondary/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-rt-scene-coast[\s\S]*opacity:\s*1 !important;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-rt-wipe[\s\S]*display:\s*none !important;/);

  // Stage 4: balanced 2-column cards, sample route + secondary chips, weather preview + 3 labels, static labels, and subtle border-draw motion
  const stage4Block = tsx.match(/\{\/\* SECTION 4: EXPLORE & QUICK WEATHER \*\/\}[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.ok(stage4Block.includes("STAGE4_SAMPLE_ROUTE.title"));
  assert.ok(stage4Block.includes("STAGE4_SAMPLE_ROUTE.stops.map"));
  assert.ok(stage4Block.includes("hp-topic-chips"));
  assert.ok(stage4Block.includes("STAGE4_WEATHER_PREVIEW.ranges.map"));
  assert.equal((stage4Block.match(/Bản xem trước/g) ?? []).length, 2);
  assert.match(stage4Block, /href="\/community"[\s\S]*?hp-bento-cta/);
  assert.match(stage4Block, /href="\/weather"[\s\S]*?hp-bento-cta/);
  assert.match(css, /\.hp-bento-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /\.hp-bento-card::before\s*\{[\s\S]*?clip-path:/);
  assert.match(css, /translate3d\(0,\s*-3px,\s*0\)/);
  assert.match(css, /scale\(1\.03\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hp-bento-card::before/);
});

test("home promotion keeps weather, planner, and community navigation on their own routes", () => {
  const home = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  const weather = readFileSync(new URL("../src/app/weather/page.tsx", import.meta.url), "utf8");
  const preview = readFileSync(new URL("../src/app/home-preview/page.tsx", import.meta.url), "utf8");
  const header = readFileSync(new URL("../src/components/Header.tsx", import.meta.url), "utf8");
  const homeView = readFileSync(
    new URL("../src/components/home-preview/HomePreview.tsx", import.meta.url),
    "utf8"
  );

  assert.ok(home.includes("<HomePreview />"));
  assert.match(layout, /<Header\s*\/>/);
  assert.ok(weather.includes("<WeatherApp />"));
  assert.ok(preview.includes('redirect("/")'));
  const headerLinkTags = [...header.matchAll(/<Link\b[^>]*>/g)].map(([tag]) => tag);
  for (const [href, activeFlag] of [
    ["/weather", "isWeather"],
    ["/planner", "isPlanner"],
    ["/community", "isCommunity"],
  ]) {
    const link = headerLinkTags.find((tag) => tag.includes(`href="${href}"`));
    assert.ok(link, `shared header should link to ${href}`);
    assert.ok(link.includes(activeFlag), `${href} link should use its route active state`);
  }
  assert.match(header, /href="\/" className="header-logo"/);
  assert.equal(header.includes("/home-preview"), false);
  assert.equal(homeView.includes("hp-header"), false, "Home must use the root shared header");
  assert.equal(homeView.includes('href="#start"'), false, "the planner nav must not point to the Home hero");
  assert.equal(homeView.includes("<footer"), false, "the current Home footer has been removed for review");
});

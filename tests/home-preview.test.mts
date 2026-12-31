import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  QUICK_CITY_PRESETS,
  formatPlaceSubtitle,
  rankAndDedupePlaces,
} from "../src/components/home-preview/placeUtils.ts";
import type { PlaceSearchResult } from "../src/types/trip.ts";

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

  // Alternating left/right route markers
  assert.match(tsx, /markerSide="left"/);
  assert.match(tsx, /markerSide="right"/);
  assert.match(tsx, /markerSide="center"/);

  // Location picker excludes boxy inner outline and styles :focus-within on shell
  assert.match(css, /\.hp-input-shell input\.hp-place-input:focus-visible/);
  assert.match(css, /input:not\(\.hp-place-input\):not\(\.hp-time-input\)\):focus-visible/);

  // Contained parallax strip + reduced-motion disable rules
  assert.match(css, /\.hp-window-bg-art/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\[data-hp-text-reveal\]/);
});

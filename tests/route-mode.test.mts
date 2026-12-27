import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fetchRoadRoute, ROUTE_PROFILE } from "../src/services/weatherApi.ts";
import {
  computeTripSchedule,
  estimateTravelMinutes,
  getRouteEstimateNotice,
  haversineKm,
  sliceStopWeather,
} from "../src/utils/tripGeometry.ts";
import type { TransportMode, TripStop } from "../src/types/trip.ts";
import type { HourlyWeather } from "../src/types/weather.ts";

const MODES: TransportMode[] = ["car", "motorbike", "bike", "walk"];

const STOPS: TripStop[] = [
  {
    id: "stop-1",
    name: "Điểm A",
    lat: 10.7769,
    lon: 106.7009,
    stayMinutes: 0,
    spaceType: "outdoor",
  },
  {
    id: "stop-2",
    name: "Điểm B",
    lat: 10.8231,
    lon: 106.6297,
    stayMinutes: 30,
    spaceType: "outdoor",
  },
];

function createHourlyForecast(date: string): HourlyWeather {
  const time: string[] = [];
  const temperature_2m: number[] = [];
  const weather_code: number[] = [];
  const relative_humidity_2m: number[] = [];
  const precipitation_probability: number[] = [];

  for (let h = 0; h < 24; h++) {
    time.push(`${date}T${String(h).padStart(2, "0")}:00`);
    temperature_2m.push(20 + h);
    weather_code.push(h >= 10 ? 61 : 0);
    relative_humidity_2m.push(70);
    precipitation_probability.push(h >= 10 ? 80 : 10);
  }

  return {
    time,
    temperature_2m,
    weather_code,
    relative_humidity_2m,
    precipitation_probability,
  };
}

test("fetchRoadRoute uses configured driving profile and shares cache across repeated calls", async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);
    return new Response(
      JSON.stringify({
        code: "Ok",
        routes: [
          {
            geometry: {
              coordinates: [
                [STOPS[0]!.lon, STOPS[0]!.lat],
                [106.665, 10.8],
                [STOPS[1]!.lon, STOPS[1]!.lat],
              ],
            },
            legs: [{ distance: 10_000, duration: 900 }],
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    assert.equal(ROUTE_PROFILE, "driving");

    const first = await fetchRoadRoute(STOPS);
    const second = await fetchRoadRoute(STOPS);

    assert.ok(first);
    assert.ok(second);
    assert.equal(requestedUrls.length, 1);
    assert.match(requestedUrls[0]!, /router\.project-osrm\.org\/route\/v1\/driving\//);
    assert.equal(first.profile, "driving");
    assert.deepEqual(second, first);
    assert.deepEqual(first.path, [
      [STOPS[0]!.lat, STOPS[0]!.lon],
      [10.8, 106.665],
      [STOPS[1]!.lat, STOPS[1]!.lon],
    ]);
    assert.equal(first.legs[0]?.distanceKm, 10);
    assert.equal(first.legs[0]?.durationSeconds, 900);

    // Different coordinates must miss cache and issue a new driving request.
    const otherStops: TripStop[] = [
      STOPS[0]!,
      { ...STOPS[1]!, id: "stop-3", lat: 10.75, lon: 106.65 },
    ];
    await fetchRoadRoute(otherStops);
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[1]!, /\/route\/v1\/driving\//);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("all four modes share driving distance and apply distinct ETA heuristics", () => {
  const drivingLegs = [{ distanceKm: 10, travelMinutes: 15, durationSeconds: 900 }];
  const schedules = Object.fromEntries(
    MODES.map((mode) => [mode, computeTripSchedule(STOPS, "08:00", mode, drivingLegs)])
  ) as Record<TransportMode, ReturnType<typeof computeTripSchedule>>;

  for (const mode of MODES) {
    assert.equal(schedules[mode].totalDistanceKm, 10);
    assert.equal(schedules[mode].legs.length, 1);
    assert.equal(schedules[mode].legs[0]?.distanceKm, 10);
  }

  // car: max(15 * 1.4 = 21, 10 / 30 * 60 = 20) = 21
  assert.equal(estimateTravelMinutes(10, "car", 900), 21);
  // motorbike: 10 / 32 * 60 = 18.75 -> 19
  assert.equal(estimateTravelMinutes(10, "motorbike", 900), 19);
  // bike: 10 / 15 * 60 = 40
  assert.equal(estimateTravelMinutes(10, "bike", 900), 40);
  // walk: 10 / 5 * 60 = 120
  assert.equal(estimateTravelMinutes(10, "walk", 900), 120);

  assert.equal(schedules.car.totalTravelMinutes, 21);
  assert.equal(schedules.motorbike.totalTravelMinutes, 19);
  assert.equal(schedules.bike.totalTravelMinutes, 40);
  assert.equal(schedules.walk.totalTravelMinutes, 120);
  assert.ok(schedules.car.totalTravelMinutes < schedules.bike.totalTravelMinutes);
  assert.ok(schedules.bike.totalTravelMinutes < schedules.walk.totalTravelMinutes);
});

test("without road route, all four modes fall back to haversine distance", () => {
  const expectedKm = haversineKm(STOPS[0]!.lat, STOPS[0]!.lon, STOPS[1]!.lat, STOPS[1]!.lon);

  for (const mode of MODES) {
    const schedule = computeTripSchedule(STOPS, "08:00", mode);
    assert.equal(schedule.totalDistanceKm, expectedKm);
    assert.equal(schedule.totalTravelMinutes, estimateTravelMinutes(expectedKm, mode));
  }
});

test("route estimate disclosure explicitly states driving basis or fallback for every mode", () => {
  for (const mode of MODES) {
    const withRoute = getRouteEstimateNotice(mode, true);
    assert.match(withRoute, /OSRM/);
    assert.match(withRoute, /ô tô/);
    assert.match(withRoute, /ước tính/);

    const fallback = getRouteEstimateNotice(mode, false);
    assert.match(fallback, /đường chim bay/);
    assert.match(fallback, /ước tính/);
  }
});

test("hourly weather slice tracks all four modes' computed ETAs consistently", () => {
  const date = "2026-12-27";
  const hourly = createHourlyForecast(date);
  const drivingLegs = [{ distanceKm: 25, travelMinutes: 20, durationSeconds: 1200 }];

  const expectedByMode: Record<
    TransportMode,
    { travelMinutes: number; etaHour: number; temperature: number; hasAlert: boolean }
  > = {
    // 08:30 + 23m = 08:53 -> 08:00 bucket (28C, clear)
    car: { travelMinutes: 23, etaHour: 8, temperature: 28, hasAlert: false },
    // 08:30 + 36m = 09:06 -> 09:00 bucket (29C, clear)
    motorbike: { travelMinutes: 36, etaHour: 9, temperature: 29, hasAlert: false },
    // 08:30 + 100m = 10:10 -> 10:00 bucket (30C, rain alert)
    bike: { travelMinutes: 100, etaHour: 10, temperature: 30, hasAlert: true },
    // 08:30 + 300m = 13:30 -> 13:00 bucket (33C, rain alert)
    walk: { travelMinutes: 300, etaHour: 13, temperature: 33, hasAlert: true },
  };

  const departureMinutes = 8 * 60 + 30;
  for (const mode of MODES) {
    const schedule = computeTripSchedule(STOPS, "08:30", mode, drivingLegs);
    const expected = expectedByMode[mode];

    assert.equal(schedule.totalTravelMinutes, expected.travelMinutes, `${mode} travelMinutes`);
    assert.equal(
      schedule.stopEtaMinutes[1],
      departureMinutes + expected.travelMinutes,
      `${mode} stopEtaMinutes[1]`
    );

    const weather = sliceStopWeather(hourly, date, schedule.stopEtaMinutes[1]!, "outdoor");
    assert.equal(weather?.status, "ok", `${mode} weather status`);
    assert.equal(weather.temperature, expected.temperature, `${mode} temperature`);
    assert.equal(
      Math.floor((schedule.stopEtaMinutes[1]! % 1440) / 60),
      expected.etaHour,
      `${mode} hour bucket`
    );
    assert.equal(Boolean(weather.alert), expected.hasAlert, `${mode} weather alert`);
  }
});

test("planner display surfaces reuse getRouteEstimateNotice and estimate prefixes", () => {
  const surfaces = [
    {
      file: new URL("../src/components/planner/TripPlanner.tsx", import.meta.url),
      prefixPattern: /~\{formatDuration\(/,
    },
    {
      file: new URL("../src/components/planner/PublishRouteModal.tsx", import.meta.url),
      prefixPattern: /~\$\{formatDuration\(/,
    },
    {
      file: new URL("../src/components/planner/RouteRecommendations.tsx", import.meta.url),
      prefixPattern: /~\{item\.estimatedArrivalTime\}/,
    },
  ];

  for (const surface of surfaces) {
    const source = readFileSync(surface.file, "utf8");
    assert.match(source, /import[\s\S]*\bgetRouteEstimateNotice\b[\s\S]*from\s+"@\/utils\/tripGeometry"/);
    assert.match(source, /className="route-estimate-note"\s+role="note"/);
    assert.match(source, /getRouteEstimateNotice\(/);
    assert.match(source, surface.prefixPattern);
  }
});

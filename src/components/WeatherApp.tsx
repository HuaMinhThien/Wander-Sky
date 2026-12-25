"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getLocationCoords, getWeather, reverseGeocode } from "@/services/weatherApi";
import type { PlaceSearchResult } from "@/types/trip";
import type { Location, WeatherResponse } from "@/types/weather";
import { getLocationCurrentHour } from "@/utils/weatherStatus";
import { CurrentWeatherCard } from "./CurrentWeatherCard";
import { DailyForecast } from "./DailyForecast";
import { Header } from "./Header";
import { HourlyForecast } from "./HourlyForecast";
import { SearchBar } from "./SearchBar";

const LAST_LOCATION_STORAGE_KEY = "weather-last-location";
const DEFAULT_LOCATION: Location = {
  name: "TP. Hồ Chí Minh",
  lat: "10.7769",
  lon: "106.7009",
};

interface NoticeState {
  type: "error" | "info";
  text: string;
}

export function WeatherApp() {
  const [location, setLocation] = useState<Location | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const weatherReqIdRef = useRef(0);

  const loadLocationWeather = useCallback(async (target: Location, remember = true) => {
    const reqId = ++weatherReqIdRef.current;
    setIsLoading(true);
    setNotice(null);
    try {
      const weatherData = await getWeather(target.lat, target.lon);
      if (reqId !== weatherReqIdRef.current) return;
      if (!weatherData) {
        setNotice({ type: "error", text: "Không thể tải dữ liệu thời tiết. Vui lòng thử lại." });
        return;
      }
      setLocation(target);
      setWeather(weatherData);
      setSelectedDayIndex(0);
      if (remember) {
        try {
          localStorage.setItem(LAST_LOCATION_STORAGE_KEY, JSON.stringify(target));
        } catch {
          // Ignore storage quota errors
        }
      }
    } finally {
      if (reqId === weatherReqIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let initialTarget = DEFAULT_LOCATION;
    try {
      const rawLast = localStorage.getItem(LAST_LOCATION_STORAGE_KEY);
      if (rawLast) {
        const parsed = JSON.parse(rawLast) as Partial<Location>;
        if (parsed.name && parsed.lat && parsed.lon) {
          initialTarget = { name: parsed.name, lat: parsed.lat, lon: parsed.lon };
        }
      }
    } catch {
      initialTarget = DEFAULT_LOCATION;
    }
    void loadLocationWeather(initialTarget, false);
  }, [loadLocationWeather]);

  useEffect(() => {
    if (!notice || notice.type !== "info") return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleSearch = async (query: string) => {
    setIsLoading(true);
    setNotice(null);
    try {
      const loc = await getLocationCoords(query);
      if (!loc) {
        setNotice({ type: "error", text: "Không tìm thấy địa điểm. Vui lòng thử lại." });
        return;
      }
      await loadLocationWeather(loc);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectPlace = async (place: PlaceSearchResult) => {
    await loadLocationWeather({
      name: place.name,
      lat: String(place.lat),
      lon: String(place.lon),
    });
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setNotice({ type: "error", text: "Trình duyệt không hỗ trợ định vị." });
      return;
    }

    setIsLoading(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lon } = pos.coords;
          const place = await reverseGeocode(lat, lon);
          await loadLocationWeather({
            name: place.name,
            lat: String(lat),
            lon: String(lon),
          });
        } finally {
          setIsLoading(false);
        }
      },
      () => {
        setIsLoading(false);
        setNotice({
          type: "error",
          text: "Không thể lấy vị trí hiện tại. Vui lòng kiểm tra quyền truy cập vị trí.",
        });
      }
    );
  };

  const heroMeta = useMemo(() => {
    if (!weather) {
      return {
        current: null,
        precipitationProbability: null as number | null,
        sunrise: undefined as string | undefined,
        sunset: undefined as string | undefined,
      };
    }

    const { daily, hourly } = weather;
    const dayStart = selectedDayIndex * 24;

    if (selectedDayIndex === 0) {
      const currentHour = getLocationCurrentHour(weather.current.time, weather.timezone);
      const dayDate = weather.current.time.slice(0, 10);
      const matchKey = `${dayDate}T${String(currentHour).padStart(2, "0")}:00`;
      const matchIdx = hourly.time.indexOf(matchKey);
      const fallbackIdx = Math.min(currentHour, Math.max(0, hourly.time.length - 1));
      const probIdx = matchIdx !== -1 ? matchIdx : fallbackIdx;
      const rawProb = hourly.precipitation_probability?.[probIdx];
      return {
        current: weather.current,
        precipitationProbability:
          typeof rawProb === "number" && Number.isFinite(rawProb) ? Math.round(rawProb) : null,
        sunrise: daily.sunrise?.[0],
        sunset: daily.sunset?.[0],
      };
    }

    const dateStr = daily.time[selectedDayIndex];
    if (!dateStr) {
      return {
        current: weather.current,
        precipitationProbability: null,
        sunrise: daily.sunrise?.[0],
        sunset: daily.sunset?.[0],
      };
    }

    const dayHumidity = hourly.relative_humidity_2m?.slice(dayStart, dayStart + 24) ?? [];
    const avgHumidity =
      dayHumidity.length > 0
        ? Math.round(dayHumidity.reduce((sum, v) => sum + v, 0) / dayHumidity.length)
        : 0;
    const dayProbs = (hourly.precipitation_probability?.slice(dayStart, dayStart + 24) ?? []).filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v)
    );
    const maxProb = dayProbs.length > 0 ? Math.round(Math.max(...dayProbs)) : null;
    const temp = Math.round(daily.temperature_2m_max[selectedDayIndex] ?? 0);

    return {
      current: {
        time: `${dateStr}T12:00`,
        interval: 0,
        temperature_2m: temp,
        apparent_temperature: Math.round(
          daily.apparent_temperature_max?.[selectedDayIndex] ?? temp
        ),
        relative_humidity_2m: avgHumidity,
        wind_speed_10m: daily.wind_speed_10m_max?.[selectedDayIndex] ?? 0,
        wind_direction_10m: daily.wind_direction_10m_dominant?.[selectedDayIndex],
        precipitation: daily.precipitation_sum?.[selectedDayIndex] ?? 0,
        weather_code: daily.weather_code[selectedDayIndex] ?? 0,
      },
      precipitationProbability: maxProb,
      sunrise: daily.sunrise?.[selectedDayIndex],
      sunset: daily.sunset?.[selectedDayIndex],
    };
  }, [weather, selectedDayIndex]);

  return (
    <>
      <Header />

      <main>
        <h1 id="title">Hôm nay bầu trời thế nào?</h1>

        <SearchBar
          onSearch={handleSearch}
          onSelectPlace={handleSelectPlace}
          onUseCurrentLocation={handleUseCurrentLocation}
          isLoading={isLoading}
        />

        {notice && (
          <div
            className={`weather-notice-banner is-${notice.type}`}
            role={notice.type === "error" ? "alert" : "status"}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              className="weather-notice-close"
              onClick={() => setNotice(null)}
              aria-label="Đóng thông báo"
            >
              ×
            </button>
          </div>
        )}

        <CurrentWeatherCard
          locationName={location?.name ?? null}
          current={heroMeta.current}
          precipitationProbability={heroMeta.precipitationProbability}
          sunrise={heroMeta.sunrise}
          sunset={heroMeta.sunset}
          isDailySummary={selectedDayIndex > 0}
        />

        <DailyForecast
          daily={weather?.daily ?? null}
          selectedDayIndex={selectedDayIndex}
          onSelectDay={setSelectedDayIndex}
        />

        <HourlyForecast
          hourly={weather?.hourly ?? null}
          daily={weather?.daily ?? null}
          selectedDayIndex={selectedDayIndex}
          onSelectDay={setSelectedDayIndex}
          timezone={weather?.timezone}
          currentTime={weather?.current.time}
        />
      </main>
    </>
  );
}

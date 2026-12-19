"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getLocationCoords, getWeather, reverseGeocode } from "@/services/weatherApi";
import type { PlaceSearchResult } from "@/types/trip";
import type { FavouriteLocation, Location, WeatherResponse } from "@/types/weather";
import { CurrentWeatherCard } from "./CurrentWeatherCard";
import { DailyForecast } from "./DailyForecast";
import { FavouriteList } from "./FavouriteList";
import { Header } from "./Header";
import { HourlyForecast } from "./HourlyForecast";
import { SearchBar } from "./SearchBar";

const FAVOURITES_STORAGE_KEY = "favorite-locations";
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
  const [showFavourites, setShowFavourites] = useState(false);
  const [favourites, setFavourites] = useState<FavouriteLocation[]>([]);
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
    try {
      const raw = localStorage.getItem(FAVOURITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        setFavourites(parsed);
      }
    } catch {
      setFavourites([]);
    }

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

  const persistFavourites = (next: FavouriteLocation[]) => {
    setFavourites(next);
    try {
      localStorage.setItem(FAVOURITES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      setNotice({ type: "error", text: "Không thể lưu danh sách yêu thích vào trình duyệt." });
    }
  };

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

  const handleSelectFavourite = async (fav: FavouriteLocation) => {
    await loadLocationWeather({ name: fav.name, lat: fav.lat, lon: fav.lon });
  };

  const handleAddFavourite = () => {
    if (!location) return;
    const name = location.name || "Địa điểm không xác định";
    const exists = favourites.some((item) => item.name === name);
    if (exists) {
      setNotice({ type: "info", text: `Địa điểm "${name}" đã có trong danh sách yêu thích.` });
      return;
    }

    const next = [...favourites, { name, lat: location.lat, lon: location.lon }];
    persistFavourites(next);
    setShowFavourites(true);
    setNotice({ type: "info", text: `Đã thêm "${name}" vào danh sách yêu thích.` });
  };

  const handleDeleteFavourite = (index: number) => {
    const next = favourites.filter((_, i) => i !== index);
    persistFavourites(next);
  };

  const heroCurrent = useMemo(() => {
    if (!weather) return null;
    if (selectedDayIndex === 0) return weather.current;

    const { daily, hourly } = weather;
    const dateStr = daily.time[selectedDayIndex];
    if (!dateStr) return weather.current;

    const dayStart = selectedDayIndex * 24;
    const dayHumidity = hourly.relative_humidity_2m?.slice(dayStart, dayStart + 24) ?? [];
    const avgHumidity =
      dayHumidity.length > 0
        ? Math.round(dayHumidity.reduce((sum, v) => sum + v, 0) / dayHumidity.length)
        : 0;
    const temp = Math.round(daily.temperature_2m_max[selectedDayIndex] ?? 0);

    return {
      time: `${dateStr}T12:00`,
      interval: 0,
      temperature_2m: temp,
      apparent_temperature: Math.round(
        daily.apparent_temperature_max?.[selectedDayIndex] ?? temp
      ),
      relative_humidity_2m: avgHumidity,
      wind_speed_10m: daily.wind_speed_10m_max?.[selectedDayIndex] ?? 0,
      precipitation: daily.precipitation_sum?.[selectedDayIndex] ?? 0,
      weather_code: daily.weather_code[selectedDayIndex] ?? 0,
    };
  }, [weather, selectedDayIndex]);

  return (
    <>
      <Header onToggleFavourites={() => setShowFavourites((prev) => !prev)} />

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

        <FavouriteList
          favourites={favourites}
          visible={showFavourites}
          onSelect={handleSelectFavourite}
          onDelete={handleDeleteFavourite}
        />

        <CurrentWeatherCard
          locationName={location?.name ?? null}
          current={heroCurrent}
          onAddFavourite={handleAddFavourite}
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
        />
      </main>
    </>
  );
}

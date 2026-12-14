"use client";

import { useEffect, useMemo, useState } from "react";
import { getLocationCoords, getWeather, reverseGeocode } from "@/services/weatherApi";
import type { FavouriteLocation, Location, WeatherResponse } from "@/types/weather";
import { CurrentWeatherCard } from "./CurrentWeatherCard";
import { DailyForecast } from "./DailyForecast";
import { FavouriteList } from "./FavouriteList";
import { Header } from "./Header";
import { HourlyForecast } from "./HourlyForecast";
import { SearchBar } from "./SearchBar";

const FAVOURITES_STORAGE_KEY = "favorite-locations";

export function WeatherApp() {
  const [location, setLocation] = useState<Location | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showFavourites, setShowFavourites] = useState(false);
  const [favourites, setFavourites] = useState<FavouriteLocation[]>([]);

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
  }, []);

  const persistFavourites = (next: FavouriteLocation[]) => {
    setFavourites(next);
    localStorage.setItem(FAVOURITES_STORAGE_KEY, JSON.stringify(next));
  };

  const handleSearch = async (query: string) => {
    setIsLoading(true);
    try {
      const loc = await getLocationCoords(query);
      if (!loc) {
        alert("Không tìm thấy địa điểm. Vui lòng thử lại.");
        return;
      }

      const weatherData = await getWeather(loc.lat, loc.lon);
      if (!weatherData) {
        alert("Không thể tải dữ liệu thời tiết. Vui lòng thử lại.");
        return;
      }

      setLocation(loc);
      setWeather(weatherData);
      setSelectedDayIndex(0);
    } finally {
      setIsLoading(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Trình duyệt không hỗ trợ định vị.");
      return;
    }

    setIsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lon } = pos.coords;
          const [place, weatherData] = await Promise.all([
            reverseGeocode(lat, lon),
            getWeather(String(lat), String(lon)),
          ]);

          if (!weatherData) {
            alert("Không thể tải dữ liệu thời tiết. Vui lòng thử lại.");
            return;
          }

          setLocation({
            name: place.name,
            lat: String(lat),
            lon: String(lon),
          });
          setWeather(weatherData);
          setSelectedDayIndex(0);
        } finally {
          setIsLoading(false);
        }
      },
      () => {
        setIsLoading(false);
        alert("Không thể lấy vị trí hiện tại. Vui lòng kiểm tra quyền truy cập vị trí.");
      }
    );
  };

  const handleSelectFavourite = async (fav: FavouriteLocation) => {
    setIsLoading(true);
    try {
      const weatherData = await getWeather(fav.lat, fav.lon);
      if (!weatherData) return;

      setLocation({ name: fav.name, lat: fav.lat, lon: fav.lon });
      setWeather(weatherData);
      setSelectedDayIndex(0);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddFavourite = () => {
    if (!location) return;
    const name = location.name || "Địa điểm không xác định";
    const exists = favourites.some((item) => item.name === name);
    if (exists) {
      alert(`Địa điểm "${name}" đã có trong danh sách yêu thích!`);
      return;
    }

    const next = [...favourites, { name, lat: location.lat, lon: location.lon }];
    persistFavourites(next);
    setShowFavourites(true);
    alert(`Đã thêm "${name}" vào danh sách yêu thích!`);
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
          onUseCurrentLocation={handleUseCurrentLocation}
          isLoading={isLoading}
        />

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

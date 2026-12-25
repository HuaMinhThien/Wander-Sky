"use client";

import { useEffect, useRef } from "react";
import type { DailyWeather, HourlyWeather } from "@/types/weather";
import {
  getHourFromIsoLocal,
  getLocationCurrentHour,
  isNightAtTime,
} from "@/utils/weatherStatus";
import { GlassSelect } from "@/components/ui/GlassSelect";
import { WeatherIcon } from "./WeatherIcon";

interface HourlyForecastProps {
  hourly: HourlyWeather | null;
  daily: DailyWeather | null;
  selectedDayIndex: number;
  onSelectDay: (index: number) => void;
  timezone?: string;
  currentTime?: string;
}

const DEFAULT_WEEKDAYS = [
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
  "Chủ Nhật",
];

const WEEKDAY_LONG_FMT = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  timeZone: "UTC",
});

export function HourlyForecast({
  hourly,
  daily,
  selectedDayIndex,
  onSelectDay,
  timezone,
  currentTime,
}: HourlyForecastProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const nowItemRef = useRef<HTMLDivElement>(null);

  const weekdays = daily
    ? daily.time.map((time) => WEEKDAY_LONG_FMT.format(new Date(`${time}T12:00:00Z`)))
    : DEFAULT_WEEKDAYS;

  const dayOptions = weekdays.map((day, index) => ({
    value: index,
    label: day,
  }));

  const safeSelectedDay =
    selectedDayIndex >= 0 && selectedDayIndex < dayOptions.length
      ? selectedDayIndex
      : 0;

  let hourlyItems: {
    time: string;
    temp: number;
    weatherCode: number;
    isNight: boolean;
    rainProb: number | null;
    label: string;
    isNow: boolean;
  }[] = [];

  if (hourly) {
    const currentHour = getLocationCurrentHour(currentTime, timezone);
    const dayStart = safeSelectedDay * 24;
    const dayTimes = hourly.time.slice(dayStart, dayStart + 24);
    const sunrise = daily?.sunrise?.[safeSelectedDay];
    const sunset = daily?.sunset?.[safeSelectedDay];

    hourlyItems = dayTimes.map((time, i) => {
      const idx = dayStart + i;
      const hour = getHourFromIsoLocal(time) ?? i;
      const isNow = safeSelectedDay === 0 && hour === currentHour;
      const rawProb = hourly.precipitation_probability?.[idx];
      return {
        time,
        temp: Math.round(hourly.temperature_2m[idx] ?? 0),
        weatherCode: hourly.weather_code[idx] ?? 0,
        isNight: isNightAtTime(time, sunrise, sunset),
        rainProb:
          typeof rawProb === "number" && Number.isFinite(rawProb)
            ? Math.round(rawProb)
            : null,
        label: isNow ? "Bây giờ" : `${String(hour).padStart(2, "0")}:00`,
        isNow,
      };
    });
  }

  const firstHourKey = hourly?.time[0];

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;

    if (safeSelectedDay !== 0) {
      container.scrollTop = 0;
      return;
    }

    const nowEl = nowItemRef.current;
    if (!nowEl) return;

    const containerRect = container.getBoundingClientRect();
    const nowRect = nowEl.getBoundingClientRect();
    const targetTop =
      container.scrollTop +
      (nowRect.top - containerRect.top) -
      container.clientHeight / 2 +
      nowRect.height / 2;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [safeSelectedDay, firstHourKey, timezone]);

  return (
    <section className="sec3-hourly-forecast">
      <div className="sec3-title">
        <h3>Dự báo theo giờ</h3>

        <GlassSelect<number>
          value={safeSelectedDay}
          options={dayOptions}
          onChange={onSelectDay}
          ariaLabel="Chọn ngày dự báo theo giờ"
          variant="chip"
          className="hourly-day-select"
        />
      </div>

      <div className="sec3-hourly" ref={listRef}>
        {hourlyItems.length > 0
          ? hourlyItems.map((item) => (
              <div
                key={item.time}
                ref={item.isNow ? nowItemRef : undefined}
                className={`sec3-hourly-box${item.isNow ? " is-now" : ""}`}
              >
                <WeatherIcon
                  weatherCode={item.weatherCode}
                  isNight={item.isNight}
                  className="hourly-weather-icon"
                />
                {item.isNow ? (
                  <span className="hourly-now-badge">
                    <span className="hourly-now-dot" aria-hidden="true" />
                    Bây giờ
                  </span>
                ) : (
                  <p className="hourly-time">{item.label}</p>
                )}
                {item.rainProb !== null && (
                  <span
                    className={`hourly-rain-prob${item.rainProb >= 30 ? " is-high" : ""}`}
                    aria-label={`Xác suất mưa ${item.rainProb}%`}
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 2.5C12 2.5 5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5Z" />
                    </svg>
                    {item.rainProb}%
                  </span>
                )}
                <p className="hourly-temp">{item.temp}°</p>
              </div>
            ))
          : Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="sec3-hourly-box">
                <img src="/images/icon-rain.webp" alt="" className="hourly-weather-icon" />
                <p className="hourly-time">--</p>
                <p className="hourly-temp">--°</p>
              </div>
            ))}
      </div>
    </section>
  );
}

"use client";

import type { DailyWeather, HourlyWeather } from "@/types/weather";
import { getWeatherIcon } from "@/utils/weatherStatus";
import { GlassSelect } from "@/components/ui/GlassSelect";

interface HourlyForecastProps {
  hourly: HourlyWeather | null;
  daily: DailyWeather | null;
  selectedDayIndex: number;
  onSelectDay: (index: number) => void;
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

const WEEKDAY_LONG_FMT = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });

export function HourlyForecast({
  hourly,
  daily,
  selectedDayIndex,
  onSelectDay,
}: HourlyForecastProps) {
  const weekdays = daily
    ? daily.time.map((time) => WEEKDAY_LONG_FMT.format(new Date(`${time}T12:00`)))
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
    icon: string;
    label: string;
    isNow: boolean;
  }[] = [];

  if (hourly) {
    const currentHour = new Date().getHours();
    const dayStart = safeSelectedDay * 24;
    const dayTimes = hourly.time.slice(dayStart, dayStart + 24);

    hourlyItems = dayTimes.map((time, i) => {
      const idx = dayStart + i;
      const hour = new Date(time).getHours();
      const isNow = safeSelectedDay === 0 && hour === currentHour;
      return {
        time,
        temp: Math.round(hourly.temperature_2m[idx] ?? 0),
        icon: getWeatherIcon(hourly.weather_code[idx] ?? 0),
        label: isNow ? "Bây giờ" : `${String(hour).padStart(2, "0")}:00`,
        isNow,
      };
    });
  }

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

      <div className="sec3-hourly">
        {hourlyItems.length > 0
          ? hourlyItems.map((item) => (
              <div
                key={item.time}
                className={`sec3-hourly-box${item.isNow ? " is-now" : ""}`}
              >
                {item.isNow ? (
                  <span className="hourly-now-badge">
                    <span className="hourly-now-dot" aria-hidden="true" />
                    Bây giờ
                  </span>
                ) : (
                  <p className="hourly-time">{item.label}</p>
                )}
                <img src={item.icon} alt="" />
                <p className="hourly-temp">{item.temp}°</p>
              </div>
            ))
          : Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="sec3-hourly-box">
                <p className="hourly-time">--</p>
                <img src="/images/icon-rain.webp" alt="" />
                <p className="hourly-temp">--°</p>
              </div>
            ))}
      </div>
    </section>
  );
}

"use client";

import { useEffect, useRef } from "react";
import type { CurrentWeather } from "@/types/weather";
import { attach3DTilt } from "@/utils/tilt3d";
import { isNightTime, startWeatherCanvas } from "@/utils/weatherCanvas";
import { getWindCardinalVi } from "@/utils/weatherStatus";
import { WeatherIcon } from "./WeatherIcon";

interface CurrentWeatherCardProps {
  locationName: string | null;
  current: CurrentWeather | null;
  precipitationProbability?: number | null;
  sunrise?: string;
  sunset?: string;
  isDailySummary?: boolean;
}

const WEEKDAY_LONG_FMT = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  timeZone: "UTC",
});
const DAY_MONTH_FMT = new Intl.DateTimeFormat("vi-VN", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function CurrentWeatherCard({
  locationName,
  current,
  precipitationProbability = null,
  sunrise,
  sunset,
  isDailySummary = false,
}: CurrentWeatherCardProps) {
  const heroCardRef = useRef<HTMLDivElement>(null);
  const paramRefs = useRef<(HTMLDivElement | null)[]>([]);
  const weatherCanvasRef = useRef<HTMLCanvasElement>(null);

  const isNight =
    current && !isDailySummary ? isNightTime(current.time, sunrise, sunset) : false;

  useEffect(() => {
    const cleanups: (() => void)[] = [];
    if (heroCardRef.current) {
      cleanups.push(attach3DTilt(heroCardRef.current, 8));
    }
    for (const card of paramRefs.current) {
      if (card) {
        cleanups.push(attach3DTilt(card, 5));
      }
    }
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);

  useEffect(() => {
    const canvas = weatherCanvasRef.current;
    if (!canvas) return;
    if (!current) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    return startWeatherCanvas(canvas, current.weather_code, isNight);
  }, [current?.weather_code, current?.time, isNight]);

  let formattedDate = "--, --, ----";
  if (current) {
    const isoDate = current.time.slice(0, 10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
      ? new Date(`${isoDate}T12:00:00Z`)
      : new Date(current.time);
    const weekday = WEEKDAY_LONG_FMT.format(date);
    const dayMonth = DAY_MONTH_FMT.format(date);
    formattedDate = `${weekday}, ${dayMonth}, ${date.getUTCFullYear()}`;
  }

  const tempDiff = current
    ? Math.round(current.apparent_temperature - current.temperature_2m)
    : 0;
  const feelsVariant = !current
    ? "neutral"
    : tempDiff > 1
      ? "warmer"
      : tempDiff < -1
        ? "cooler"
        : "similar";
  const feelsLabel = !current
    ? "--"
    : tempDiff > 1
      ? `+${tempDiff}° Ấm hơn`
      : tempDiff < -1
        ? `${tempDiff}° Mát hơn`
        : "Tương đương";

  const humidityPercent = current
    ? Math.min(Math.max(current.relative_humidity_2m, 0), 100)
    : 0;

  const windSpeed = current ? current.wind_speed_10m : 0;
  const rawWindDir = current?.wind_direction_10m;
  const hasWindDir = typeof rawWindDir === "number" && Number.isFinite(rawWindDir);
  const windAngle = hasWindDir ? ((Math.round(rawWindDir) % 360) + 360) % 360 : 0;
  const windCardinal = hasWindDir ? getWindCardinalVi(windAngle) : null;
  const windDirectionLabel = hasWindDir && windCardinal ? `${windCardinal} · ${windAngle}°` : "Chưa có hướng";
  const windSwayDuration = windSpeed > 0 ? Math.max(1.4, 4.2 - windSpeed * 0.06) : 0;

  const precipValue = current ? current.precipitation : 0;
  const precipPercent =
    precipValue <= 0 ? 0 : Math.min(Math.max((precipValue / 10) * 100, 10), 100);

  return (
    <section className="sec1-today-Weather">
      <div className="sec1-main-box" ref={heroCardRef}>
        <canvas
          ref={weatherCanvasRef}
          className="hero-weather-canvas"
          aria-hidden="true"
        />
        <div className="sec1-m-left">
          <h3>{locationName ?? "---"}</h3>
          <p>{formattedDate}</p>
        </div>
        <div className="sec1-m-right">
          <WeatherIcon
            weatherCode={current ? current.weather_code : 61}
            isNight={isNight}
            className="hero-weather-icon"
          />
          <p>{current ? `${current.temperature_2m}°` : "--°"}</p>
        </div>
      </div>

      <div className="sec1-parameter">
        <div
          className="sec1-param-box"
          id="feelsLike"
          ref={(el) => {
            paramRefs.current[0] = el;
          }}
        >
          <div className="param-header">
            <p className="title-param">Cảm nhận</p>
            <svg
              className="param-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M14 14.76V3.5a2 2 0 1 0-4 0v11.26a4 4 0 1 0 4 0Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="12"
                cy="17"
                r="1.75"
                className={`thermo-bulb thermo-bulb--${feelsVariant}`}
              />
              <line
                x1="12"
                y1={feelsVariant === "warmer" ? "6" : feelsVariant === "cooler" ? "11.5" : "8.5"}
                x2="12"
                y2="16"
                strokeWidth="2"
                strokeLinecap="round"
                className={`thermo-mercury thermo-mercury--${feelsVariant}`}
              />
            </svg>
          </div>
          <div className="param-value-row">
            <p className="current-param">
              {current ? `${current.apparent_temperature}°` : "--°"}
            </p>
            <span className={`feels-badge feels-badge--${feelsVariant}`}>
              {feelsLabel}
            </span>
          </div>
          <div className="param-meter" aria-hidden="true">
            <div
              className={`param-meter-fill param-meter-fill--${feelsVariant}`}
              style={{
                width: current
                  ? `${Math.min(Math.max(((current.apparent_temperature + 10) / 55) * 100, 12), 100)}%`
                  : "0%",
              }}
            />
          </div>
        </div>

        <div
          className="sec1-param-box"
          id="humidty"
          ref={(el) => {
            paramRefs.current[1] = el;
          }}
        >
          <div className="param-header">
            <p className="title-param">Độ ẩm</p>
            <svg
              className="param-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 2.5C12 2.5 5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M9.5 15.5a2.5 2.5 0 0 0 2.5 2.5"
                stroke="#22d3ee"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <p className="current-param">
            {current ? `${current.relative_humidity_2m}%` : "--%"}
          </p>
          <div className="param-meter" aria-hidden="true">
            <div
              className="param-meter-fill param-meter-fill--cyan"
              style={{ width: `${humidityPercent}%` }}
            />
          </div>
        </div>

        <div
          className="sec1-param-box"
          id="wind"
          ref={(el) => {
            paramRefs.current[2] = el;
          }}
        >
          <div className="param-header param-wind-header">
            <p className="title-param">Gió</p>
            <svg
              className="wind-compass"
              viewBox="0 0 64 64"
              fill="none"
              role={hasWindDir ? "img" : undefined}
              aria-label={hasWindDir ? `Hướng gió ${windDirectionLabel}` : undefined}
              aria-hidden={hasWindDir ? undefined : true}
            >
              <circle
                cx="32"
                cy="32"
                r="28"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.25"
                fill="rgba(0,0,0,0.22)"
              />
              <circle
                cx="32"
                cy="32"
                r="22"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <g stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" strokeLinecap="round">
                <line x1="32" y1="5" x2="32" y2="8.5" />
                <line x1="32" y1="55.5" x2="32" y2="59" />
                <line x1="5" y1="32" x2="8.5" y2="32" />
                <line x1="55.5" y1="32" x2="59" y2="32" />
              </g>
              <text x="32" y="16" textAnchor="middle" className="compass-label compass-label--n">B</text>
              <text x="49.5" y="35.5" textAnchor="middle" className="compass-label">Đ</text>
              <text x="32" y="53.5" textAnchor="middle" className="compass-label">N</text>
              <text x="14.5" y="35.5" textAnchor="middle" className="compass-label">T</text>
              {hasWindDir && (
                <g
                  className="compass-needle-wrap"
                  style={{ transform: `rotate(${windAngle}deg)` }}
                >
                  <g
                    className={windSpeed > 0 ? "compass-needle-sway" : undefined}
                    style={
                      windSpeed > 0
                        ? { animationDuration: `${windSwayDuration.toFixed(2)}s` }
                        : undefined
                    }
                  >
                    <polygon
                      points="32,14 35.2,32 32,29.5 28.8,32"
                      fill="#38bdf8"
                    />
                    <polygon
                      points="32,50 35.2,32 32,34.5 28.8,32"
                      fill="rgba(255,255,255,0.45)"
                    />
                    <circle cx="32" cy="32" r="2.6" fill="#ffffff" />
                  </g>
                </g>
              )}
            </svg>
          </div>
          <p className="current-param">
            {current ? `${current.wind_speed_10m} km/h` : "-- km/h"}
          </p>
          <p className="param-sub-meta">
            {current ? windDirectionLabel : "--"}
          </p>
        </div>

        <div
          className="sec1-param-box"
          id="precipitation"
          ref={(el) => {
            paramRefs.current[3] = el;
          }}
        >
          <div className="param-header">
            <p className="title-param">Lượng mưa</p>
            <svg
              className="param-icon"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6.5 14.5a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 16.7 5.2a3.5 3.5 0 0 1 .8 6.8"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M9 16.5v3M12.5 15.5v4M16 16.5v3"
                stroke="#818cf8"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="param-value-row">
            <p className="current-param">
              {current ? `${current.precipitation} mm` : "-- mm"}
            </p>
            {precipitationProbability !== null && (
              <span className="precip-prob-badge" title={isDailySummary ? "Xác suất mưa cao nhất trong ngày" : "Xác suất mưa giờ hiện tại"}>
                {isDailySummary ? `Tối đa ${precipitationProbability}%` : `${precipitationProbability}%`}
              </span>
            )}
          </div>
          <div className="param-meter" aria-hidden="true">
            <div
              className="param-meter-fill param-meter-fill--indigo"
              style={{ width: `${precipPercent}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

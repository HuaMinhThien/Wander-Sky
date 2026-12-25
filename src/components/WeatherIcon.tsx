import { useId } from "react";
import { getWeatherIcon } from "@/utils/weatherStatus";

interface WeatherIconProps {
  weatherCode: number;
  isNight?: boolean;
  className?: string;
}

export function WeatherIcon({ weatherCode, isNight = false, className }: WeatherIconProps) {
  const uid = useId();
  const moonGradId = `${uid}-moon`;
  const cloudGradId = `${uid}-cloud`;

  if (isNight && weatherCode === 0) {
    return (
      <svg
        className={className ? `weather-svg-icon ${className}` : "weather-svg-icon"}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={moonGradId} x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
        <path
          d="M44.5 39.2A18.5 18.5 0 0 1 24.8 19.5c0-2.5.5-4.9 1.4-7.1A19.5 19.5 0 1 0 51.6 37.8c-2.2.9-4.6 1.4-7.1 1.4Z"
          fill={`url(#${moonGradId})`}
        />
        <circle cx="44" cy="18" r="2.2" fill="#e0f2fe" />
        <circle cx="51" cy="26" r="1.4" fill="#bae6fd" />
        <circle cx="37" cy="12" r="1.2" fill="#fef08a" />
      </svg>
    );
  }

  if (isNight && (weatherCode === 1 || weatherCode === 2)) {
    return (
      <svg
        className={className ? `weather-svg-icon ${className}` : "weather-svg-icon"}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={moonGradId} x1="26" y1="10" x2="50" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
          <linearGradient id={cloudGradId} x1="14" y1="26" x2="46" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
        </defs>
        <path
          d="M47 26.8A11.5 11.5 0 0 1 34.7 14.5c0-1.6.3-3.1.9-4.4a12.5 12.5 0 1 0 15.8 15.8c-1.3.6-2.8.9-4.4.9Z"
          fill={`url(#${moonGradId})`}
        />
        <path
          d="M21 48h24a9 9 0 0 0 1.4-17.9A12.5 12.5 0 0 0 22.8 27 8.5 8.5 0 0 0 21 48Z"
          fill={`url(#${cloudGradId})`}
        />
      </svg>
    );
  }

  return <img src={getWeatherIcon(weatherCode)} alt="" className={className} />;
}

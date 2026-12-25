const WEATHER_ICON_MAP: Record<number, string> = {
  0: "/images/icon-sunny.webp",
  1: "/images/icon-partly-cloudy.webp",
  2: "/images/icon-partly-cloudy.webp",
  3: "/images/icon-overcast.webp",
  45: "/images/icon-fog.webp",
  48: "/images/icon-fog.webp",
  51: "/images/icon-drizzle.webp",
  53: "/images/icon-drizzle.webp",
  55: "/images/icon-drizzle.webp",
  56: "/images/icon-drizzle.webp",
  57: "/images/icon-drizzle.webp",
  61: "/images/icon-rain.webp",
  63: "/images/icon-rain.webp",
  65: "/images/icon-rain.webp",
  66: "/images/icon-rain.webp",
  67: "/images/icon-rain.webp",
  71: "/images/icon-snow.webp",
  73: "/images/icon-snow.webp",
  75: "/images/icon-snow.webp",
  77: "/images/icon-snow.webp",
  80: "/images/icon-rain.webp",
  81: "/images/icon-rain.webp",
  82: "/images/icon-rain.webp",
  85: "/images/icon-snow.webp",
  86: "/images/icon-snow.webp",
  95: "/images/icon-storm.webp",
  96: "/images/icon-storm.webp",
  99: "/images/icon-storm.webp",
};

export function getWeatherIcon(weatherCode: number): string {
  return WEATHER_ICON_MAP[weatherCode] ?? "/images/icon-sunny.webp";
}

export function getHourFromIsoLocal(timeString?: string): number | null {
  if (!timeString) return null;
  const match = timeString.match(/T(\d{2}):/);
  if (match) {
    const h = Number(match[1]);
    return Number.isFinite(h) && h >= 0 && h <= 23 ? h : null;
  }
  const parsed = new Date(timeString).getHours();
  return Number.isNaN(parsed) ? null : parsed;
}

export function isNightAtTime(
  timeString?: string,
  sunrise?: string,
  sunset?: string
): boolean {
  if (!timeString) return false;
  if (sunrise && sunset && timeString.length >= 16) {
    const key = timeString.slice(0, 16);
    const rise = sunrise.slice(0, 16);
    const set = sunset.slice(0, 16);
    if (key.slice(0, 10) === rise.slice(0, 10) && key.slice(0, 10) === set.slice(0, 10)) {
      return key < rise || key >= set;
    }
  }
  const hour = getHourFromIsoLocal(timeString);
  if (hour === null) return false;
  return hour < 6 || hour >= 18;
}

export function getLocationCurrentHour(
  currentTime?: string,
  timezone?: string
): number {
  if (timezone) {
    try {
      const formatted = new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        hour12: false,
        timeZone: timezone,
      }).format(new Date());
      const h = Number(formatted) % 24;
      if (Number.isFinite(h)) return h;
    } catch {
      // Fallback below
    }
  }
  const fromCurrent = getHourFromIsoLocal(currentTime);
  if (fromCurrent !== null) return fromCurrent;
  return new Date().getHours();
}

const WIND_DIRECTIONS_VI = ["B", "ĐB", "Đ", "ĐN", "N", "TN", "T", "TB"] as const;

export function getWindCardinalVi(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return WIND_DIRECTIONS_VI[idx] ?? "B";
}

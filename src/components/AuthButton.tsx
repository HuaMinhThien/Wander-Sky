"use client";

export function openAuthModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("weather-app:open-auth"));
  }
}

export function AuthButton() {
  return null;
}

import type { Metadata } from "next";
import { WeatherApp } from "@/components/WeatherApp";

export const metadata: Metadata = {
  title: "Thời tiết — Wander Sky",
  description: "Dự báo thời tiết và điều kiện hiện tại cho điểm đến của bạn.",
};

export default function WeatherPage() {
  return <WeatherApp />;
}

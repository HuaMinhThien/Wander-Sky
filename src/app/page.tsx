import type { Metadata } from "next";
import { HomePreview } from "@/components/home-preview/HomePreview";
import "./home-preview/home-preview.css";

export const metadata: Metadata = {
  title: "Wander Sky — Lộ trình cho hành trình của bạn",
  description: "Khám phá cung đường, lên kế hoạch chuyến đi và theo dõi thời tiết cùng Wander Sky.",
};

export default function HomePage() {
  return <HomePreview />;
}

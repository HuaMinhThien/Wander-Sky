import type { Metadata } from "next";
import "./community.css";
import { CommunityFeed } from "@/components/community/CommunityFeed";

export const metadata: Metadata = {
  title: "Cộng đồng Lộ trình — Ứng dụng Thời tiết",
  description:
    "Khám phá, lưu và sao chép lộ trình thực tế từ cộng đồng kèm dự báo thời tiết theo từng giờ xuất phát.",
};

export default function CommunityPage() {
  return <CommunityFeed />;
}

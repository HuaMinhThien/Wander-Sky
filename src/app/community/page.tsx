import type { Metadata } from "next";
import "./community.css";
import { COMMUNITY_CATEGORIES, type CommunityCategory } from "@/types/community";
import { CommunityFeed } from "@/components/community/CommunityFeed";

export const metadata: Metadata = {
  title: "Cộng đồng Lộ trình — Wander Sky",
  description:
    "Khám phá, lưu và sao chép lộ trình thực tế từ cộng đồng kèm dự báo thời tiết theo từng giờ xuất phát.",
};

function resolveInitialCategory(raw?: string | string[]): CommunityCategory {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return "Tất cả";
  return COMMUNITY_CATEGORIES.includes(value as CommunityCategory)
    ? (value as CommunityCategory)
    : "Tất cả";
}

export default async function CommunityPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialCategory = resolveInitialCategory(params?.category);
  return <CommunityFeed initialCategory={initialCategory} />;
}

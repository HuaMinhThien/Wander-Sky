import type { Metadata } from "next";
import { HomePreview } from "@/components/home-preview/HomePreview";
import "./home-preview.css";

export const metadata: Metadata = {
  title: "Home preview · Wander Sky",
  description: "Bản xem trước Home redesign của Wander Sky.",
};

export default function HomePreviewPage() {
  return <HomePreview />;
}

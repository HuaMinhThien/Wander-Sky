import type { Metadata } from "next";
import "./planner.css";
import { TripPlanner } from "@/components/planner/TripPlanner";

export const metadata: Metadata = {
  title: "Lập lộ trình — Wander Sky",
  description: "Thiết kế lộ trình di chuyển trực quan trên bản đồ tương tác.",
};

export default function PlannerPage() {
  return <TripPlanner />;
}

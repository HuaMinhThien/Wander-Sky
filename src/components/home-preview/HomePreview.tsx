"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { AuthButton } from "@/components/AuthButton";
import {
  QUICK_CITY_PRESETS,
  formatPlaceSubtitle,
  rankAndDedupePlaces,
} from "@/components/home-preview/placeUtils";
import { searchLocations } from "@/services/weatherApi";
import { getWaypointArrivalTransition } from "@/components/home-preview/waypointArrival";
import { CampingRoadtripLoop } from "@/components/home-preview/CampingRoadtripLoop";
import { PUBLISH_CATEGORIES, type CommunityCategory } from "@/types/community";
import type { PlaceSearchResult, TransportMode } from "@/types/trip";
import { TRANSPORT_LABELS } from "@/utils/tripGeometry";

type Segment = "places" | "time" | "transport";
type PlaceFieldKey = "origin" | "destination";

const SEGMENT_ORDER: readonly Segment[] = ["places", "time", "transport"];
const MODES: readonly TransportMode[] = ["car", "motorbike", "bike", "walk"];
const TIME_PRESETS = ["05:30", "06:30", "08:00", "10:00", "14:00", "17:30"] as const;
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

type PublishCategory = (typeof PUBLISH_CATEGORIES)[number];
type Stage1Accent = "roadtrip" | "chill" | "rain" | "friends" | "weekend";

interface Stage1CategoryMeta {
  slot: "featured" | "wide-top" | "compact-top" | "compact-bottom" | "wide-bottom";
  accent: Stage1Accent;
  eyebrow: string;
  summary: string;
  weatherIcon: string;
  weatherLabel: string;
  image: string;
  imagePosition: string;
}

const STAGE1_CATEGORY_META: Record<PublishCategory, Stage1CategoryMeta> = {
  "Road trip": {
    slot: "featured",
    accent: "roadtrip",
    eyebrow: "Nổi bật · Cung đường dài",
    summary:
      "Nhiều điểm dừng nối tiếp trên cùng một tuyến, tiện theo dõi mây, gió và nhiệt độ theo từng chặng.",
    weatherIcon: "/images/icon-partly-cloudy.webp",
    weatherLabel: "Dọc tuyến",
    image: "/images/home-preview-hero-v4.webp",
    imagePosition: "52% 62%",
  },
  "Hẹn hò & Chill": {
    slot: "wide-top",
    accent: "chill",
    eyebrow: "Nhẹ nhàng · Hoàng hôn",
    summary: "Chọn khung giờ nắng dịu, quán ngắm trời và điểm dừng êm ái.",
    weatherIcon: "/images/icon-sunny.webp",
    weatherLabel: "Canh giờ nắng",
    image: "/img-thumbnail/tab3.png",
    imagePosition: "28% 82%",
  },
  "Tránh mưa": {
    slot: "compact-top",
    accent: "rain",
    eyebrow: "Ưu tiên mái che",
    summary: "Gom quán cà phê và không gian trong nhà khi trời trở mưa.",
    weatherIcon: "/images/icon-rain.webp",
    weatherLabel: "Theo dõi mưa",
    image: "/img-thumbnail/tab1.png",
    imagePosition: "22% 24%",
  },
  "Nhóm bạn": {
    slot: "compact-bottom",
    accent: "friends",
    eyebrow: "Đi cùng nhau",
    summary: "Lịch trình dễ chia điểm hẹn, canh giờ gặp thuận tiện.",
    weatherIcon: "/images/icon-partly-cloudy.webp",
    weatherLabel: "Theo giờ hẹn",
    image: "/img-thumbnail/tab2.png",
    imagePosition: "76% 52%",
  },
  "Cuối tuần": {
    slot: "wide-bottom",
    accent: "weekend",
    eyebrow: "Đổi gió 1–2 ngày",
    summary: "Chuyến đi ngắn gần phố, canh sẵn thời tiết đẹp để xuất phát.",
    weatherIcon: "/images/icon-sunny.webp",
    weatherLabel: "Trọn cuối tuần",
    image: "/img-thumbnail/tab3.png",
    imagePosition: "78% 36%",
  },
};

const STAGE1_CATEGORY_ORDER: readonly PublishCategory[] = [
  "Road trip",
  "Hẹn hò & Chill",
  "Tránh mưa",
  "Nhóm bạn",
  "Cuối tuần",
];

function buildCommunityCategoryHref(category: CommunityCategory): string {
  if (category === "Tất cả") return "/community";
  return `/community?category=${encodeURIComponent(category)}`;
}

const STAGE1_CATEGORIES = STAGE1_CATEGORY_ORDER.filter((cat) =>
  PUBLISH_CATEGORIES.includes(cat)
).map((category) => ({
  category,
  href: buildCommunityCategoryHref(category),
  ...STAGE1_CATEGORY_META[category],
}));

function CategoryMotif({ accent }: { accent: Stage1Accent }) {
  if (accent === "roadtrip") {
    return (
      <svg
        className="hp-cat-motif hp-cat-motif-roadtrip"
        viewBox="0 0 420 260"
        fill="none"
        preserveAspectRatio="xMaxYMin slice"
        aria-hidden="true"
        focusable="false"
      >
        <path
          className="hp-motif-contour"
          d="M170 148 C 228 112, 276 134, 326 88 C 362 56, 392 64, 434 38"
        />
        <path
          className="hp-motif-contour hp-motif-contour-soft"
          d="M196 172 C 254 136, 298 156, 348 110 C 380 80, 404 86, 436 66"
        />
        <path
          className="hp-motif-route"
          d="M214 146 C 258 106, 296 126, 336 88 C 362 64, 382 62, 396 48"
        />
        <circle className="hp-motif-pin" cx="214" cy="146" r="4.5" />
        <circle className="hp-motif-pin" cx="336" cy="88" r="5" />
        <circle className="hp-motif-pin hp-motif-pin-end" cx="396" cy="48" r="5.5" />
        <circle className="hp-motif-halo" cx="396" cy="48" r="12" />
      </svg>
    );
  }
  if (accent === "chill") {
    return (
      <svg
        className="hp-cat-motif hp-cat-motif-chill"
        viewBox="0 0 320 180"
        fill="none"
        preserveAspectRatio="xMaxYMin slice"
        aria-hidden="true"
        focusable="false"
      >
        <circle className="hp-motif-sun-ring" cx="264" cy="72" r="40" />
        <circle className="hp-motif-sun-ring hp-motif-ring-outer" cx="264" cy="72" r="64" />
        <path
          className="hp-motif-wave"
          d="M156 126 Q 214 106, 268 122 T 326 112"
        />
      </svg>
    );
  }
  if (accent === "rain") {
    return (
      <svg
        className="hp-cat-motif hp-cat-motif-rain"
        viewBox="0 0 240 180"
        fill="none"
        preserveAspectRatio="xMaxYMin slice"
        aria-hidden="true"
        focusable="false"
      >
        <line className="hp-motif-streak" x1="146" y1="8" x2="128" y2="46" />
        <line className="hp-motif-streak hp-motif-streak-soft" x1="184" y1="12" x2="164" y2="54" />
        <line className="hp-motif-streak" x1="218" y1="22" x2="196" y2="68" />
        <line className="hp-motif-streak hp-motif-streak-soft" x1="168" y1="62" x2="148" y2="102" />
        <line className="hp-motif-streak" x1="210" y1="74" x2="190" y2="112" />
        <path
          className="hp-motif-shelter"
          d="M148 118 A 38 26 0 0 1 224 118"
        />
      </svg>
    );
  }
  if (accent === "friends") {
    return (
      <svg
        className="hp-cat-motif hp-cat-motif-friends"
        viewBox="0 0 240 180"
        fill="none"
        preserveAspectRatio="xMaxYMin slice"
        aria-hidden="true"
        focusable="false"
      >
        <path
          className="hp-motif-link"
          d="M142 98 L 178 68 L 214 84 L 224 48"
        />
        <circle className="hp-motif-node-ring" cx="178" cy="68" r="15" />
        <circle className="hp-motif-node" cx="142" cy="98" r="4" />
        <circle className="hp-motif-node hp-motif-node-hub" cx="178" cy="68" r="5" />
        <circle className="hp-motif-node" cx="214" cy="84" r="4" />
        <circle className="hp-motif-node" cx="224" cy="48" r="4" />
      </svg>
    );
  }
  return (
    <svg
      className="hp-cat-motif hp-cat-motif-weekend"
      viewBox="0 0 320 180"
      fill="none"
      preserveAspectRatio="xMaxYMin slice"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="hp-motif-dawn" cx="262" cy="68" r="28" />
      <path
        className="hp-motif-ridge-back"
        d="M148 134 L 194 92 L 236 118 L 278 78 L 320 108 L 320 180 L 148 180 Z"
      />
      <path
        className="hp-motif-ridge-front"
        d="M174 150 L 224 114 L 266 138 L 304 108 L 320 120 L 320 180 L 174 180 Z"
      />
      <path className="hp-motif-trail" d="M188 128 C 228 112, 260 122, 300 94" />
    </svg>
  );
}

const STORY_STEPS = [
  {
    id: "01",
    title: "Chọn tuyến đường và thứ tự điểm dừng",
    desc: "Khởi tạo từ thanh tìm kiếm phía trên hoặc mở trực tiếp bản đồ OpenStreetMap trong Planner.",
    previewTag: "BƯỚC 01 · PLANNER",
    image: "/img-thumbnail/tab2.png",
    imageAlt: "Màn hình lập lộ trình Wander Sky trên bản đồ",
    imagePosition: "left top",
  },
  {
    id: "02",
    title: "Xem dự báo gắn theo giờ đến ước tính",
    desc: "Mỗi chặng hiển thị điều kiện dự kiến dựa trên thời gian di chuyển ước tính để bạn chủ động.",
    previewTag: "BƯỚC 02 · THỜI TIẾT THEO ETA",
    image: "/img-thumbnail/tab2.png",
    imageAlt: "Minh họa lộ trình trên bản đồ kèm dự báo tại từng điểm dừng",
    imagePosition: "86% 52%",
  },
  {
    id: "03",
    title: "Đối chiếu dự báo và điều chỉnh giờ đi",
    desc: "Kết hợp trang thời tiết 24 giờ và 7 ngày để dời lịch trình sang khung giờ dễ chịu hơn.",
    previewTag: "BƯỚC 03 · ĐIỀU CHỈNH",
    image: "/img-thumbnail/tab1.png",
    imageAlt: "Màn hình dự báo thời tiết Wander Sky",
    imagePosition: "center top",
  },
] as const;

const WINDOW_STAGES = [
  {
    step: "XUẤT PHÁT",
    title: "Khởi hành thoáng",
    desc: "Ưu tiên khung giờ sáng sớm trước khi nắng gắt hoặc có dông chiều.",
    icon: "/images/icon-sunny.webp",
    alt: "Biểu tượng trời nắng",
  },
  {
    step: "DỌC ĐƯỜNG",
    title: "Theo dõi theo ETA",
    desc: "Đối chiếu mây, gió và nhiệt độ ước tính tại từng điểm dừng trên tuyến.",
    icon: "/images/icon-partly-cloudy.webp",
    alt: "Biểu tượng có mây",
  },
  {
    step: "DỰ PHÒNG MƯA",
    title: "Đổi điểm linh hoạt",
    desc: "Ưu tiên quán cà phê hoặc địa điểm trong nhà trong tab Gợi ý dọc đường.",
    icon: "/images/icon-rain.webp",
    alt: "Biểu tượng trời mưa",
  },
] as const;

const COMMUNITY_TOPICS = [
  "Road trip",
  "Cuối tuần",
  "Hẹn hò & Chill",
  "Tránh mưa",
] as const;

const STAGE4_SAMPLE_ROUTE = {
  title: "Đà Nẵng → Đèo Hải Vân → Hội An",
  meta: "88 km · 2h 15p · 3 điểm · 08:00",
  stops: [
    { name: "Đà Nẵng", temp: "26°", icon: "/images/icon-partly-cloudy.webp" },
    { name: "Hải Vân", temp: "22°", icon: "/images/icon-overcast.webp" },
    { name: "Hội An", temp: "25°", icon: "/images/icon-sunny.webp" },
  ],
} as const;

const STAGE4_WEATHER_PREVIEW = {
  location: "TP. Hồ Chí Minh",
  condition: "Mưa nhẹ",
  temp: "33.5°",
  icon: "/images/icon-rain.webp",
  ranges: [
    { code: "01", label: "Hiện tại" },
    { code: "24", label: "Theo giờ" },
    { code: "07", label: "Ngày tới" },
  ],
} as const;

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDisplayDateVi(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Chọn ngày";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "Chọn ngày";
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

const BRAND_SUN_PATHS = (
  <>
    <path fill="#FF820A" d="M25.093 1.054 21.16 0l-3.315 12.37-2.992-11.168-3.933 1.054 3.233 12.066L6.1 6.269l-2.88 2.88 8.834 8.832-11-2.947L0 18.967l12.019 3.22a8.144 8.144 0 1 1 15.869-.011l10.922 2.926 1.054-3.933-12.066-3.233 11-2.947-1.054-3.934-12.066 3.234 8.053-8.053-2.88-2.88-8.71 8.711 2.952-11.013Z" />
    <path fill="#FF820A" d="M27.877 22.221a8.127 8.127 0 0 1-2.026 3.733l7.913 7.913 2.88-2.88-8.767-8.766ZM25.771 26.037a8.137 8.137 0 0 1-3.639 2.151l2.88 10.746 3.933-1.054-3.174-11.843ZM21.985 28.227a8.157 8.157 0 0 1-2.033.256c-.753 0-1.481-.102-2.173-.293l-2.881 10.756L18.83 40l3.154-11.773ZM17.64 28.15a8.142 8.142 0 0 1-3.574-2.183L6.133 33.9l2.88 2.88 8.628-8.63ZM14 25.897a8.125 8.125 0 0 1-1.976-3.686L1.066 25.147 2.12 29.08 14 25.897Z" />
  </>
);

function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill="none" viewBox="0 0 40 40" aria-hidden="true" className="hp-brand-logo">
      {BRAND_SUN_PATHS}
    </svg>
  );
}

function TransportIcon({ mode }: { mode: TransportMode }) {
  if (mode === "car") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 17h14M6 12l2-5h8l2 5M4 12h16v5H4z" />
        <circle cx="7.5" cy="17" r="1.5" />
        <circle cx="16.5" cy="17" r="1.5" />
      </svg>
    );
  }
  if (mode === "motorbike") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="5.5" cy="16.5" r="3" />
        <circle cx="18.5" cy="16.5" r="3" />
        <path d="M8.5 16.5h4l2-6h3.5M14.5 10.5l-2-3H9" />
      </svg>
    );
  }
  if (mode === "bike") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="5.5" cy="17" r="3.5" />
        <circle cx="18.5" cy="17" r="3.5" />
        <path d="M5.5 17 9 9h5l4.5 8M9 9l2.5 8M14 9l1.5-2.5H18" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="13" cy="5" r="2" />
      <path d="M12 8l-2 5 4 3 1 5M10 13l-3 2-1 5M12 9l4 3" />
    </svg>
  );
}

type RouteLegVariant =
  | "sweep-left"
  | "step-right"
  | "chamfer-left"
  | "wave-right"
  | "hook-center";

interface RouteLegSpec {
  variant: RouteLegVariant;
  markerSide: "left" | "right" | "center";
  startColor: string;
  endColor: string;
  glowColor: string;
  haloColor: string;
  checkColor: string;
  desktop: {
    height: number;
    viewBox: string;
    pathD: string;
    endX: number;
    endY: number;
  };
  mobile: {
    height: number;
    viewBox: string;
    pathD: string;
    endX: number;
    endY: number;
  };
}

const ROUTE_LEG_SPECS: Record<RouteLegVariant, RouteLegSpec> = {
  "sweep-left": {
    variant: "sweep-left",
    markerSide: "left",
    startColor: "#7dd3fc",
    endColor: "#38bdf8",
    glowColor: "rgba(56, 189, 248, 0.62)",
    haloColor: "rgba(56, 189, 248, 0.24)",
    checkColor: "#051c30",
    desktop: {
      height: 124,
      viewBox: "0 0 1200 124",
      pathD: "M 600 0 C 600 40, 412 18, 254 54 C 178 71, 132 72, 132 98",
      endX: 132,
      endY: 98,
    },
    mobile: {
      height: 76,
      viewBox: "0 0 360 76",
      pathD: "M 180 0 C 180 28, 96 14, 48 34 C 30 41, 24 44, 24 54",
      endX: 24,
      endY: 54,
    },
  },
  "step-right": {
    variant: "step-right",
    markerSide: "right",
    startColor: "#38bdf8",
    endColor: "#818cf8",
    glowColor: "rgba(129, 140, 248, 0.62)",
    haloColor: "rgba(129, 140, 248, 0.24)",
    checkColor: "#0c1030",
    desktop: {
      height: 152,
      viewBox: "0 0 1200 152",
      pathD:
        "M 132 0 L 132 16 Q 132 40, 156 40 L 496 40 C 562 40, 594 88, 660 88 L 1038 88 Q 1068 88, 1068 114 L 1068 126",
      endX: 1068,
      endY: 126,
    },
    mobile: {
      height: 94,
      viewBox: "0 0 360 94",
      pathD:
        "M 24 0 L 24 14 Q 24 26, 36 26 L 148 26 C 174 26, 188 46, 214 46 L 322 46 Q 336 46, 336 58 L 336 70",
      endX: 336,
      endY: 70,
    },
  },
  "chamfer-left": {
    variant: "chamfer-left",
    markerSide: "left",
    startColor: "#818cf8",
    endColor: "#fbbf24",
    glowColor: "rgba(251, 191, 36, 0.58)",
    haloColor: "rgba(251, 191, 36, 0.24)",
    checkColor: "#2e1902",
    desktop: {
      height: 140,
      viewBox: "0 0 1200 140",
      pathD:
        "M 1068 0 L 1068 16 Q 1068 30, 1054 32 L 332 84 Q 302 86, 272 86 L 154 86 Q 132 86, 132 104 L 132 114",
      endX: 132,
      endY: 114,
    },
    mobile: {
      height: 90,
      viewBox: "0 0 360 90",
      pathD:
        "M 336 0 L 336 12 Q 336 20, 326 22 L 92 44 Q 70 46, 52 46 L 34 46 Q 24 46, 24 56 L 24 68",
      endX: 24,
      endY: 68,
    },
  },
  "wave-right": {
    variant: "wave-right",
    markerSide: "right",
    startColor: "#fbbf24",
    endColor: "#a78bfa",
    glowColor: "rgba(167, 139, 250, 0.6)",
    haloColor: "rgba(167, 139, 250, 0.24)",
    checkColor: "#1b0c38",
    desktop: {
      height: 148,
      viewBox: "0 0 1200 148",
      pathD:
        "M 132 0 C 132 76, 304 114, 470 72 C 636 30, 770 16, 916 58 C 1004 84, 1068 78, 1068 122",
      endX: 1068,
      endY: 122,
    },
    mobile: {
      height: 96,
      viewBox: "0 0 360 96",
      pathD:
        "M 24 0 C 24 44, 88 64, 148 40 C 208 16, 252 12, 296 38 C 324 54, 336 52, 336 72",
      endX: 336,
      endY: 72,
    },
  },
  "hook-center": {
    variant: "hook-center",
    markerSide: "center",
    startColor: "#a78bfa",
    endColor: "#34d399",
    glowColor: "rgba(52, 211, 153, 0.6)",
    haloColor: "rgba(52, 211, 153, 0.24)",
    checkColor: "#04241b",
    desktop: {
      height: 152,
      viewBox: "0 0 1200 152",
      pathD: "M 1068 0 C 1068 50, 960 58, 816 50 C 676 42, 600 42, 600 84 L 600 96",
      endX: 600,
      endY: 96,
    },
    mobile: {
      height: 98,
      viewBox: "0 0 360 98",
      pathD: "M 336 0 C 336 28, 286 30, 238 26 C 198 22, 180 24, 180 40 L 180 46",
      endX: 180,
      endY: 46,
    },
  },
};

interface RouteLegConnectorProps {
  variant: RouteLegVariant;
  code: string;
  label: string;
  gradId: string;
}

function RouteLegConnector({ variant, code, label, gradId }: RouteLegConnectorProps) {
  const spec = ROUTE_LEG_SPECS[variant];
  const { markerSide, desktop, mobile } = spec;
  const gradIdMobile = `${gradId}-m`;

  const cssVars = {
    ["--hp-leg-h" as string]: `${desktop.height}px`,
    ["--hp-leg-mh" as string]: `${mobile.height}px`,
    ["--hp-end-x" as string]: `${(desktop.endX / 1200) * 100}%`,
    ["--hp-end-y" as string]: `${(desktop.endY / desktop.height) * 100}%`,
    ["--hp-m-end-x" as string]: `${(mobile.endX / 360) * 100}%`,
    ["--hp-m-end-y" as string]: `${(mobile.endY / mobile.height) * 100}%`,
    ["--hp-leg-color" as string]: spec.endColor,
    ["--hp-leg-glow" as string]: spec.glowColor,
    ["--hp-leg-halo" as string]: spec.haloColor,
    ["--hp-leg-check" as string]: spec.checkColor,
  };

  return (
    <div
      className={`hp-route-leg hp-leg-${markerSide} hp-leg-${variant}`}
      style={cssVars}
      data-hp-leg=""
      data-leg-variant={variant}
      data-reached="false"
      data-announced="false"
    >
      <svg
        className="hp-leg-svg hp-leg-svg-desktop"
        viewBox={desktop.viewBox}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={spec.startColor} stopOpacity="0.88" />
            <stop offset="100%" stopColor={spec.endColor} stopOpacity="1" />
          </linearGradient>
        </defs>
        <path className="hp-leg-track" d={desktop.pathD} />
        <path
          className="hp-leg-active"
          pathLength="100"
          d={desktop.pathD}
          stroke={`url(#${gradId})`}
        />
      </svg>

      <svg
        className="hp-leg-svg hp-leg-svg-mobile"
        viewBox={mobile.viewBox}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={gradIdMobile} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={spec.startColor} stopOpacity="0.88" />
            <stop offset="100%" stopColor={spec.endColor} stopOpacity="1" />
          </linearGradient>
        </defs>
        <path className="hp-leg-track" d={mobile.pathD} />
        <path
          className="hp-leg-active"
          pathLength="100"
          d={mobile.pathD}
          stroke={`url(#${gradIdMobile})`}
        />
      </svg>

      <span className="hp-waypoint-anchor" aria-hidden="true">
        <span className="hp-waypoint-ring" />
        <span className="hp-waypoint-dot">
          <svg
            className="hp-waypoint-check"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M2.5 6.2 4.9 8.6 9.5 3.6"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </span>

      <div className={`hp-leg-marker hp-marker-${markerSide}`}>
        <span className="hp-leg-code">{code}</span>
        <span className="hp-leg-label" data-hp-leg-label="">{label}</span>
        <span
          className="hp-sr-only"
          data-hp-leg-status=""
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
        </span>
      </div>
    </div>
  );
}

interface PlaceInputProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  selected: boolean;
  isDropdownOpen: boolean;
  onDropdownOpenChange: (open: boolean) => void;
  onFocusField: () => void;
  onChange: (value: string) => void;
  onPick: (place: PlaceSearchResult) => void;
  onClear: () => void;
}

function PlaceInput({
  id,
  label,
  placeholder,
  value,
  selected,
  isDropdownOpen,
  onDropdownOpenChange,
  onFocusField,
  onChange,
  onPick,
  onClear,
}: PlaceInputProps) {
  const listboxId = `${id}-listbox`;
  const fieldRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const userEditedRef = useRef(false);

  const [items, setItems] = useState<PlaceSearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const closeDropdown = useCallback(() => {
    cancelPending();
    setBusy(false);
    setHighlightIndex(-1);
    onDropdownOpenChange(false);
  }, [cancelPending, onDropdownOpenChange]);

  // Dismiss dropdown when clicking outside this specific field (including elsewhere in popover)
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (fieldRef.current && !fieldRef.current.contains(event.target as Node)) {
        closeDropdown();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isDropdownOpen, closeDropdown]);

  // Fetch suggestions only after active user typing on an uncommitted field
  useEffect(() => {
    const trimmed = value.trim();
    if (selected || trimmed.length < 2) {
      cancelPending();
      setItems([]);
      setBusy(false);
      setHasSearched(false);
      setHighlightIndex(-1);
      if (isDropdownOpen) onDropdownOpenChange(false);
      return;
    }

    if (!userEditedRef.current) {
      return;
    }

    cancelPending();
    const abort = new AbortController();
    abortRef.current = abort;

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setBusy(true);
      setHasSearched(false);
      onDropdownOpenChange(true);

      void searchLocations(trimmed, { signal: abort.signal })
        .then((places) => {
          if (abort.signal.aborted) return;
          const ranked = rankAndDedupePlaces(places, trimmed, 5);
          setItems(ranked);
          setHasSearched(true);
          setHighlightIndex(ranked.length > 0 ? 0 : -1);
        })
        .catch(() => {
          if (!abort.signal.aborted) {
            setItems([]);
            setHasSearched(true);
            setHighlightIndex(-1);
          }
        })
        .finally(() => {
          if (!abort.signal.aborted) {
            setBusy(false);
            if (abortRef.current === abort) abortRef.current = null;
          }
        });
    }, 240);

    return () => {
      cancelPending();
    };
  }, [value, selected, cancelPending, isDropdownOpen, onDropdownOpenChange]);

  // Cleanup pending search on unmount
  useEffect(() => () => cancelPending(), [cancelPending]);

  const chooseItem = (item: PlaceSearchResult) => {
    userEditedRef.current = false;
    cancelPending();
    setItems([]);
    setBusy(false);
    setHasSearched(false);
    setHighlightIndex(-1);
    onDropdownOpenChange(false);
    onChange(item.name);
    onPick(item);
  };

  const showOverlay = isDropdownOpen && !selected && (busy || items.length > 0 || hasSearched);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      if (showOverlay) {
        event.preventDefault();
        event.stopPropagation();
        userEditedRef.current = false;
        closeDropdown();
      }
      return;
    }

    if (!showOverlay || items.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightIndex((prev) => (prev + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightIndex((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
    } else if (event.key === "Enter" && highlightIndex >= 0 && items[highlightIndex]) {
      event.preventDefault();
      chooseItem(items[highlightIndex]!);
    }
  };

  return (
    <div
      className="hp-place-field"
      ref={fieldRef}
      onBlur={(e) => {
        if (!fieldRef.current?.contains(e.relatedTarget as Node | null)) {
          userEditedRef.current = false;
          closeDropdown();
        }
      }}
    >
      <label htmlFor={id} className="hp-field-label">
        {label}
        {selected && <span className="hp-field-badge">Đã chọn</span>}
      </label>
      <div className={`hp-input-shell${selected ? " is-selected" : ""}`}>
        <input
          id={id}
          type="text"
          className="hp-place-input"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={showOverlay}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            showOverlay && highlightIndex >= 0 && items[highlightIndex]
              ? `${id}-opt-${highlightIndex}`
              : undefined
          }
          onFocus={() => {
            onFocusField();
          }}
          onChange={(e) => {
            userEditedRef.current = true;
            onChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
        />
        {value && (
          <button
            type="button"
            className="hp-input-clear"
            aria-label={`Xóa ${label.toLowerCase()}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              userEditedRef.current = false;
              cancelPending();
              setItems([]);
              setBusy(false);
              setHasSearched(false);
              setHighlightIndex(-1);
              onDropdownOpenChange(false);
              onClear();
              document.getElementById(id)?.focus();
            }}
          >
            ×
          </button>
        )}
      </div>
      {showOverlay && (
        <div
          id={listboxId}
          className="hp-suggestions"
          role="listbox"
          aria-label={`Gợi ý ${label.toLowerCase()}`}
        >
          {busy && items.length === 0 ? (
            <p className="hp-suggest-empty" role="status">
              Đang tìm địa điểm…
            </p>
          ) : items.length === 0 ? (
            <p className="hp-suggest-empty" role="status">
              Không tìm thấy địa điểm phù hợp. Thử thêm quận hoặc tỉnh.
            </p>
          ) : (
            items.map((item, idx) => {
              const subtitle = formatPlaceSubtitle(item);
              return (
                <button
                  type="button"
                  id={`${id}-opt-${idx}`}
                  role="option"
                  aria-selected={idx === highlightIndex}
                  key={item.id}
                  className={idx === highlightIndex ? "is-highlighted" : ""}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  onClick={() => chooseItem(item)}
                >
                  <strong>{item.name}</strong>
                  {subtitle && <small>{subtitle}</small>}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

function CalendarPicker({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (iso: string) => void;
}) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const initialDate = useMemo(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m] = value.split("-").map(Number);
      if (y && m) return new Date(y, m - 1, 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, [value]);

  const [viewMonth, setViewMonth] = useState(initialDate);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const monthLabel = new Intl.DateTimeFormat("vi-VN", {
    month: "long",
    year: "numeric",
  }).format(viewMonth);

  const days = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: ({ iso: string; day: number; disabled: boolean } | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(year, month, d);
      cells.push({ iso, day: d, disabled: iso < todayIso });
    }
    return cells;
  }, [year, month, todayIso]);

  const today = new Date();
  const canGoPrev =
    year > today.getFullYear() ||
    (year === today.getFullYear() && month > today.getMonth());

  return (
    <div className="hp-calendar" aria-label="Lịch chọn ngày khởi hành">
      <div className="hp-calendar-head">
        <button
          type="button"
          className="hp-cal-nav"
          aria-label="Tháng trước"
          disabled={!canGoPrev}
          onClick={() => setViewMonth(new Date(year, month - 1, 1))}
        >
          ‹
        </button>
        <strong>{monthLabel}</strong>
        <button
          type="button"
          className="hp-cal-nav"
          aria-label="Tháng sau"
          onClick={() => setViewMonth(new Date(year, month + 1, 1))}
        >
          ›
        </button>
      </div>
      <div className="hp-calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="hp-calendar-grid">
        {days.map((cell, idx) =>
          cell ? (
            <button
              type="button"
              key={cell.iso}
              disabled={cell.disabled}
              aria-pressed={value === cell.iso}
              aria-label={cell.iso}
              className={[
                "hp-cal-day",
                cell.iso === todayIso ? "is-today" : "",
                value === cell.iso ? "is-selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelect(cell.iso)}
            >
              {cell.day}
            </button>
          ) : (
            <span key={`empty-${idx}`} className="hp-cal-empty" aria-hidden="true" />
          )
        )}
      </div>
    </div>
  );
}

export function HomePreview() {
  const [active, setActive] = useState<Segment | null>(null);
  const [mountedPopover, setMountedPopover] = useState<Segment | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [slideDir, setSlideDir] = useState<"forward" | "backward">("forward");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [origin, setOrigin] = useState<PlaceSearchResult | null>(null);
  const [destination, setDestination] = useState<PlaceSearchResult | null>(null);
  const [focusedPlace, setFocusedPlace] = useState<PlaceFieldKey>("origin");
  const [openDropdown, setOpenDropdown] = useState<PlaceFieldKey | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("08:00");
  const [mode, setMode] = useState<TransportMode>("car");
  const [notice, setNotice] = useState("");
  const [activeStoryStep, setActiveStoryStep] = useState(0);
  const [isMobileSheet, setIsMobileSheet] = useState(false);
  const [isCtaIntersecting, setIsCtaIntersecting] = useState(false);
  const [isDocumentVisible, setIsDocumentVisible] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const isCtaLoopActive = isCtaIntersecting && isDocumentVisible && !prefersReducedMotion;

  const [indicatorStyle, setIndicatorStyle] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    visible: boolean;
  }>({ x: 0, y: 0, width: 0, height: 0, visible: false });

  const [shellStyle, setShellStyle] = useState<{
    x: number;
    width: number;
  }>({ x: 0, width: 580 });
  const [shellHeight, setShellHeight] = useState<number | undefined>(undefined);

  const rootRef = useRef<HTMLElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const segRefs = useRef<Record<Segment, HTMLButtonElement | null>>({
    places: null,
    time: null,
    transport: null,
  });
  const dialogRef = useRef<HTMLDivElement>(null);
  const popoverInnerRef = useRef<HTMLDivElement>(null);
  const popoverCloseRef = useRef<HTMLButtonElement>(null);
  const storyRef = useRef<HTMLElement>(null);
  const windowStripRef = useRef<HTMLElement>(null);
  const ctaSectionRef = useRef<HTMLElement>(null);
  const storyTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const closeTimerRef = useRef<number | null>(null);
  const lastActiveRef = useRef<Segment | null>(null);
  const restoreFocusElRef = useRef<HTMLElement | null>(null);
  const pendingRestoreFocusRef = useRef<HTMLElement | null>(null);
  const openDropdownRef = useRef<PlaceFieldKey | null>(null);

  openDropdownRef.current = openDropdown;

  const popoverId = useId();
  const originInputId = useId();
  const destInputId = useId();
  const storyIdPrefix = useId();

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 760px)");
    const sync = () => setIsMobileSheet(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const ctaSection = ctaSectionRef.current;
    if (!ctaSection) return;

    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncReducedMotion = () => setPrefersReducedMotion(mqReduced.matches);
    syncReducedMotion();
    mqReduced.addEventListener("change", syncReducedMotion);

    const observer = new IntersectionObserver(
      ([entry]) => setIsCtaIntersecting(Boolean(entry?.isIntersecting)),
      { threshold: 0.01 }
    );
    observer.observe(ctaSection);

    const syncDocumentVisibility = () => {
      setIsDocumentVisible(document.visibilityState === "visible");
    };
    syncDocumentVisibility();
    document.addEventListener("visibilitychange", syncDocumentVisibility);

    return () => {
      mqReduced.removeEventListener("change", syncReducedMotion);
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncDocumentVisibility);
    };
  }, []);

  const selectSegment = useCallback(
    (next: Segment | null, options?: { restoreFocus?: boolean }) => {
      setNotice("");
      setOpenDropdown(null);
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }

      if (next === null) {
        const previous = lastActiveRef.current;
        const restoreTarget = restoreFocusElRef.current ?? (previous ? segRefs.current[previous] : null);
        restoreFocusElRef.current = null;
        setActive(null);
        setPopoverOpen(false);
        closeTimerRef.current = window.setTimeout(() => {
          setMountedPopover(null);
        }, 230);
        if (options?.restoreFocus && restoreTarget) {
          pendingRestoreFocusRef.current = restoreTarget;
        }
        return;
      }

      if (!active) {
        restoreFocusElRef.current =
          document.activeElement instanceof HTMLElement &&
          document.activeElement !== document.body
            ? document.activeElement
            : segRefs.current[next];
      }

      if (active && active !== next) {
        const prevIdx = SEGMENT_ORDER.indexOf(active);
        const nextIdx = SEGMENT_ORDER.indexOf(next);
        setSlideDir(nextIdx >= prevIdx ? "forward" : "backward");
      }

      lastActiveRef.current = next;
      setActive(next);
      setMountedPopover(next);
      window.requestAnimationFrame(() => setPopoverOpen(true));
    },
    [active]
  );

  // Measure active segment indicator pill geometry
  const updatePillGeometry = useCallback(() => {
    const pill = pillRef.current;
    const wrap = searchWrapRef.current;
    if (!pill || !wrap) return;

    const current = active;
    if (!current) {
      setIndicatorStyle((prev) => ({ ...prev, visible: false }));
      return;
    }

    const btn = segRefs.current[current];
    if (!btn) return;

    const pillRect = pill.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    setIndicatorStyle({
      x: btnRect.left - pillRect.left,
      y: btnRect.top - pillRect.top,
      width: btnRect.width,
      height: btnRect.height,
      visible: true,
    });

    const wrapWidth = wrap.getBoundingClientRect().width;
    const desiredWidth =
      current === "places"
        ? Math.min(640, wrapWidth)
        : current === "time"
          ? Math.min(480, wrapWidth)
          : Math.min(390, wrapWidth);

    const btnCenter = btnRect.left - wrap.getBoundingClientRect().left + btnRect.width / 2;
    let targetX =
      current === "places"
        ? 0
        : current === "transport"
          ? wrapWidth - desiredWidth
          : btnCenter - desiredWidth / 2;

    targetX = Math.max(0, Math.min(targetX, wrapWidth - desiredWidth));
    setShellStyle({ x: targetX, width: desiredWidth });
  }, [active]);

  useLayoutEffect(() => {
    updatePillGeometry();
  }, [updatePillGeometry]);

  useEffect(() => {
    const pill = pillRef.current;
    const wrap = searchWrapRef.current;
    if (!pill || !wrap || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => updatePillGeometry());
    ro.observe(pill);
    ro.observe(wrap);
    window.addEventListener("resize", updatePillGeometry, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updatePillGeometry);
    };
  }, [updatePillGeometry]);

  // Smoothly animate popover shell height as content switches
  useEffect(() => {
    const inner = popoverInnerRef.current;
    if (!inner || !mountedPopover || typeof ResizeObserver === "undefined") {
      setShellHeight(undefined);
      return;
    }
    const updateHeight = () => setShellHeight(inner.offsetHeight);
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [mountedPopover, from, to, origin, destination, date, time, mode]);

  // Close popover on outside click & Escape (Escape closes active autocomplete first)
  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target as Node)) {
        selectSegment(null, { restoreFocus: isMobileSheet });
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (openDropdownRef.current) {
        event.preventDefault();
        setOpenDropdown(null);
        return;
      }
      if (active) {
        event.preventDefault();
        selectSegment(null, { restoreFocus: true });
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [active, isMobileSheet, selectSegment]);

  // Mobile modal sheet focus entry, focus trap, and body scroll lock
  useEffect(() => {
    if (!isMobileSheet || !active) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusable = (): HTMLElement[] => {
      const dialog = dialogRef.current;
      if (!dialog) return [];
      const selector = [
        "button:not([disabled])",
        "a[href]",
        "input:not([disabled])",
        "select:not([disabled])",
        "textarea:not([disabled])",
        '[tabindex]:not([tabindex="-1"])',
      ].join(",");
      return Array.from(dialog.querySelectorAll<HTMLElement>(selector)).filter(
        (el) =>
          el.getAttribute("aria-hidden") !== "true" &&
          el.tabIndex >= 0 &&
          !el.closest("[inert]") &&
          el.getClientRects().length > 0 &&
          window.getComputedStyle(el).visibility !== "hidden"
      );
    };

    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      (popoverCloseRef.current ?? getFocusable()[0] ?? dialog).focus({
        preventScroll: true,
      });
    }

    const handleTrapKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const items = getFocusable();
      if (items.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const current = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!current || current === dialog || current === first || !dialog.contains(current)) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (!current || current === last || !dialog.contains(current)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (event.target instanceof Node && !dialog.contains(event.target)) {
        (popoverCloseRef.current ?? getFocusable()[0] ?? dialog).focus({
          preventScroll: true,
        });
      }
    };

    document.addEventListener("keydown", handleTrapKeyDown, true);
    document.addEventListener("focusin", handleFocusIn);
    return () => {
      document.removeEventListener("keydown", handleTrapKeyDown, true);
      document.removeEventListener("focusin", handleFocusIn);
      document.body.style.overflow = prevOverflow;
    };
  }, [active, isMobileSheet, mountedPopover]);

  // Restore focus after close commits so sibling inert and focusin traps are cleared first
  useEffect(() => {
    if (active || !pendingRestoreFocusRef.current) return;
    const target = pendingRestoreFocusRef.current;
    pendingRestoreFocusRef.current = null;
    if (target.isConnected) {
      target.focus({ preventScroll: true });
    }
  }, [active]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Scroll-driven CSS variables + sticky story step tracking + contained parallax + route legs
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const legNodes = Array.from(root.querySelectorAll<HTMLElement>("[data-hp-leg]"));
    const revealNodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-hp-reveal], [data-hp-text-reveal]")
    );
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const setLegReached = (leg: HTMLElement, reached: boolean, announceOnReach = true) => {
      const next = reached ? "true" : "false";
      const transition = getWaypointArrivalTransition(
        leg.getAttribute("data-reached") === "true",
        reached,
        leg.getAttribute("data-announced") === "true",
        leg.querySelector<HTMLElement>("[data-hp-leg-label]")?.textContent?.trim() ?? "",
        announceOnReach
      );
      if (!transition.changed) return;
      leg.classList.toggle("is-reached", reached);
      leg.setAttribute("data-reached", next);
      if (transition.shouldAnnounce) {
        leg.setAttribute("data-announced", String(transition.hasAnnounced));
        const statusEl = leg.querySelector<HTMLElement>("[data-hp-leg-status]");
        if (statusEl) statusEl.textContent = transition.announcement;
      }
    };

    if (prefersReduced) {
      root.style.setProperty("--hp-hero-p", "0");
      root.style.setProperty("--hp-story-p", "0.5");
      root.style.setProperty("--hp-window-p", "0.5");
      legNodes.forEach((leg) => {
        leg.style.setProperty("--hp-leg-p", "1");
        setLegReached(leg, true, false);
      });
      revealNodes.forEach((node) => node.classList.add("is-visible"));
      return;
    }

    root.setAttribute("data-hp-ready", "true");

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries, obs) => {
              entries.forEach((entry) => {
                if (entry.isIntersecting) {
                  entry.target.classList.add("is-visible");
                  obs.unobserve(entry.target);
                }
              });
            },
            { threshold: 0.02, rootMargin: "0px 0px -2% 0px" }
          )
        : null;

    revealNodes.forEach((node) => {
      if (observer) observer.observe(node);
      else node.classList.add("is-visible");
    });

    let rafId = 0;
    const updateScrollVars = () => {
      rafId = 0;
      const scrollY = window.scrollY;
      const vh = window.innerHeight || 1;
      const heroP = Math.max(0, Math.min(1, scrollY / (vh * 0.9)));
      root.style.setProperty("--hp-hero-p", heroP.toFixed(4));

      // Eagerly reveal any node already near/above viewport so fast scrolls never hide content
      revealNodes.forEach((node) => {
        if (!node.classList.contains("is-visible") && node.getBoundingClientRect().top < vh * 1.02) {
          node.classList.add("is-visible");
          observer?.unobserve(node);
        }
      });

      // Route legs draw progressively as they traverse the viewport
      legNodes.forEach((leg) => {
        const rect = leg.getBoundingClientRect();
        const start = vh * 0.94;
        const end = vh * 0.56;
        const p = Math.max(0, Math.min(1, (start - rect.top) / Math.max(1, start - end)));
        leg.style.setProperty("--hp-leg-p", p.toFixed(4));
        setLegReached(leg, p >= 0.95);
      });

      // Sticky story step progression
      const storyEl = storyRef.current;
      if (storyEl) {
        const rect = storyEl.getBoundingClientRect();
        const total = Math.max(1, rect.height - vh * 0.45);
        const passed = Math.max(0, Math.min(total, vh * 0.4 - rect.top));
        const storyP = passed / total;
        root.style.setProperty("--hp-story-p", storyP.toFixed(4));
        const nextStep = storyP < 0.34 ? 0 : storyP < 0.68 ? 1 : 2;
        setActiveStoryStep((prev) => (prev === nextStep ? prev : nextStep));
      }

      // Contained parallax window strip progress (0 entering bottom -> 1 exiting top)
      const windowEl = windowStripRef.current;
      if (windowEl) {
        const rect = windowEl.getBoundingClientRect();
        const span = Math.max(1, vh + rect.height);
        const windowP = Math.max(0, Math.min(1, (vh - rect.top) / span));
        root.style.setProperty("--hp-window-p", windowP.toFixed(4));
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScrollVars);
    };

    updateScrollVars();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const handleSegmentKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, seg: Segment) => {
    const idx = SEGMENT_ORDER.indexOf(seg);
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = SEGMENT_ORDER[(idx + 1) % SEGMENT_ORDER.length]!;
      segRefs.current[next]?.focus();
      if (active) selectSegment(next);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev = SEGMENT_ORDER[(idx - 1 + SEGMENT_ORDER.length) % SEGMENT_ORDER.length]!;
      segRefs.current[prev]?.focus();
      if (active) selectSegment(prev);
    }
  };

  const handleStoryTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIdx = (idx + 1) % STORY_STEPS.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + STORY_STEPS.length) % STORY_STEPS.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = STORY_STEPS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    setActiveStoryStep(nextIdx);
    storyTabRefs.current[nextIdx]?.focus();
  };

  const swapLocations = () => {
    setOpenDropdown(null);
    const prevFrom = from;
    const prevOrigin = origin;
    setFrom(to);
    setOrigin(destination);
    setTo(prevFrom);
    setDestination(prevOrigin);
  };

  const applyQuickCityPreset = (preset: PlaceSearchResult) => {
    setOpenDropdown(null);
    setNotice("");
    if (focusedPlace === "origin") {
      setFrom(preset.name);
      setOrigin(preset);
      if (!destination) {
        setFocusedPlace("destination");
      }
    } else {
      setTo(preset.name);
      setDestination(preset);
    }
  };

  const startTrip = () => {
    if (!origin || !destination) {
      setNotice("Chọn điểm đi và điểm đến từ gợi ý (hoặc nút chọn nhanh kèm tọa độ) để sang Planner.");
      selectSegment("places");
      return;
    }
    const params = new URLSearchParams({
      preview: "1",
      from: origin.name,
      fromLat: String(origin.lat),
      fromLon: String(origin.lon),
      to: destination.name,
      toLat: String(destination.lat),
      toLon: String(destination.lon),
      date: date || getTodayIso(),
      time,
      mode,
    });
    window.location.assign(`/planner?${params.toString()}`);
  };

  const activeStepData = STORY_STEPS[activeStoryStep] ?? STORY_STEPS[0];
  const isMobileModal = isMobileSheet && Boolean(active);

  return (
    <main className="home-preview" ref={rootRef}>
      {/* Preview status banner */}
      <div className="hp-ribbon" inert={isMobileModal}>
        <div className="hp-ribbon-inner">
          <div className="hp-ribbon-left">
            <span className="hp-ribbon-tag">BẢN XEM TRƯỚC</span>
            <span className="hp-ribbon-copy">Trang chủ thời tiết tại / vẫn giữ nguyên</span>
          </div>
          <Link href="/" className="hp-ribbon-link">
            Về Home hiện tại
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>

      {/* Sticky preview header */}
      <header className="hp-header" inert={isMobileModal}>
        <div className="hp-header-inner">
          <Link className="hp-brand" href="/" aria-label="Wander Sky">
            <BrandMark size={28} />
            <span>Wander Sky</span>
          </Link>

          <nav className="hp-nav" aria-label="Điều hướng xem trước">
            <a className="hp-nav-link is-active" href="#start">
              Lộ trình
            </a>
            <Link className="hp-nav-link" href="/">
              Thời tiết
            </Link>
            <Link className="hp-nav-link" href="/community">
              Cộng đồng
            </Link>
          </nav>

          <div className="hp-header-actions">
            <AuthButton />
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className={`hp-hero${mountedPopover ? " has-popover" : ""}`} id="start">
        <div className="hp-hero-backdrop" aria-hidden="true">
          <img
            src="/images/home-preview-hero-v4.webp"
            alt=""
            width={1344}
            height={756}
            decoding="async"
            fetchPriority="high"
            className="hp-hero-photo"
          />
          <div className="hp-hero-scrim" />
          <div className="hp-hero-glow" />
        </div>

        <div className="hp-container hp-hero-inner">
          <div className="hp-hero-copy" inert={isMobileModal}>
            <span className="hp-eyebrow hp-hero-enter" style={{ ["--hp-delay" as string]: "0ms" }}>
              <span className="hp-eyebrow-dot" aria-hidden="true" />
              ĐI ĐÂU CŨNG CÓ DỰ BÁO ĐỒNG HÀNH
            </span>
            <h1 className="hp-hero-enter" style={{ ["--hp-delay" as string]: "70ms" }}>
              Lên kế hoạch cho chuyến đi,
              <br />
              <em>nhìn cả thời tiết dọc đường.</em>
            </h1>
            <p className="hp-hero-enter" style={{ ["--hp-delay" as string]: "140ms" }}>
              Chọn điểm đi, điểm đến, giờ khởi hành và phương tiện. Wander Sky kết nối
              tuyến đường với dự báo thời tiết tại từng điểm dừng.
            </p>
          </div>

          {/* Interactive Airbnb-rhythm search bar with sliding active pill & popover */}
          <div className="hp-search-wrap" ref={searchWrapRef}>
            <div
              className={`hp-search-pill${active ? " has-active" : ""}`}
              ref={pillRef}
              role="group"
              aria-label="Thông tin tìm lộ trình"
              inert={isMobileModal}
            >
              <div
                className="hp-pill-indicator"
                aria-hidden="true"
                style={{
                  opacity: indicatorStyle.visible ? 1 : 0,
                  width: indicatorStyle.width || undefined,
                  height: indicatorStyle.height || undefined,
                  transform: `translate3d(${indicatorStyle.x}px, ${indicatorStyle.y}px, 0)`,
                }}
              />

              <button
                type="button"
                ref={(el) => {
                  segRefs.current.places = el;
                }}
                className={`hp-segment hp-segment-places${active === "places" ? " is-active" : ""}`}
                aria-expanded={active === "places"}
                aria-controls={active === "places" ? popoverId : undefined}
                onClick={() => selectSegment(active === "places" ? null : "places")}
                onKeyDown={(e) => handleSegmentKeyDown(e, "places")}
              >
                <span className="hp-seg-label">ĐIỂM ĐI &amp; ĐIỂM ĐẾN</span>
                <strong className="hp-seg-value">
                  <span className={origin ? "is-filled" : ""}>{from || "Thêm điểm đi"}</span>
                  <span className="hp-seg-arrow" aria-hidden="true">→</span>
                  <span className={destination ? "is-filled" : ""}>{to || "Thêm điểm đến"}</span>
                </strong>
              </button>

              <span
                className={`hp-seg-divider${active === "places" || active === "time" ? " is-hidden" : ""}`}
                aria-hidden="true"
              />

              <button
                type="button"
                ref={(el) => {
                  segRefs.current.time = el;
                }}
                className={`hp-segment hp-segment-time${active === "time" ? " is-active" : ""}`}
                aria-expanded={active === "time"}
                aria-controls={active === "time" ? popoverId : undefined}
                onClick={() => selectSegment(active === "time" ? null : "time")}
                onKeyDown={(e) => handleSegmentKeyDown(e, "time")}
              >
                <span className="hp-seg-label">NGÀY &amp; GIỜ ĐI</span>
                <strong className="hp-seg-value">
                  <span className={date ? "is-filled" : ""}>{formatDisplayDateVi(date)}</span>
                  <span className="hp-seg-dot" aria-hidden="true">·</span>
                  <span className="is-filled">{time}</span>
                </strong>
              </button>

              <span
                className={`hp-seg-divider${active === "time" || active === "transport" ? " is-hidden" : ""}`}
                aria-hidden="true"
              />

              <button
                type="button"
                ref={(el) => {
                  segRefs.current.transport = el;
                }}
                className={`hp-segment hp-segment-transport${active === "transport" ? " is-active" : ""}`}
                aria-expanded={active === "transport"}
                aria-controls={active === "transport" ? popoverId : undefined}
                onClick={() => selectSegment(active === "transport" ? null : "transport")}
                onKeyDown={(e) => handleSegmentKeyDown(e, "transport")}
              >
                <span className="hp-seg-label">PHƯƠNG TIỆN</span>
                <strong className="hp-seg-value is-filled">{TRANSPORT_LABELS[mode]}</strong>
              </button>

              <button
                type="button"
                className={`hp-submit${active ? " is-expanded" : ""}`}
                aria-label="Tìm lộ trình"
                onClick={startTrip}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <span className="hp-submit-text">Tìm tuyến</span>
              </button>
            </div>

            {mountedPopover && (
              <div
                className={`hp-scrim${popoverOpen ? " is-open" : ""}`}
                aria-hidden="true"
                onClick={() => selectSegment(null, { restoreFocus: true })}
              />
            )}

            {mountedPopover && (
              <div
                id={popoverId}
                ref={dialogRef}
                role="dialog"
                tabIndex={-1}
                aria-modal={isMobileModal ? "true" : undefined}
                aria-label={
                  mountedPopover === "places"
                    ? "Chọn điểm đi và điểm đến"
                    : mountedPopover === "time"
                      ? "Chọn ngày và giờ khởi hành"
                      : "Chọn phương tiện di chuyển"
                }
                className={`hp-popover-shell${popoverOpen ? " is-open" : ""}`}
                style={{
                  transform: `translate3d(${shellStyle.x}px, ${popoverOpen ? 0 : 10}px, 0) scale(${popoverOpen ? 1 : 0.975})`,
                  width: shellStyle.width,
                  height: shellHeight ? `${shellHeight}px` : undefined,
                }}
              >
                <div className="hp-sheet-handle" aria-hidden="true" />
                <div
                  className={`hp-popover-inner hp-slide-${slideDir}`}
                  ref={popoverInnerRef}
                  key={mountedPopover}
                >
                  <button
                    type="button"
                    ref={popoverCloseRef}
                    className="hp-close"
                    aria-label="Đóng bảng chọn"
                    onClick={() => selectSegment(null, { restoreFocus: true })}
                  >
                    ×
                  </button>

                  {mountedPopover === "places" && (
                    <div className="hp-panel">
                      <div className="hp-panel-head">
                        <h2>Bạn muốn đi đâu?</h2>
                        <p>
                          Gõ từ khóa rồi chọn từ danh sách gợi ý để mang đúng tọa độ sang Planner.
                        </p>
                      </div>

                      <div className="hp-place-grid">
                        <PlaceInput
                          id={originInputId}
                          label="Điểm đi"
                          placeholder="Ví dụ: Hà Nội, Quận 1…"
                          value={from}
                          selected={Boolean(origin)}
                          isDropdownOpen={openDropdown === "origin"}
                          onDropdownOpenChange={(open) => {
                            setOpenDropdown((prev) =>
                              open ? "origin" : prev === "origin" ? null : prev
                            );
                          }}
                          onFocusField={() => setFocusedPlace("origin")}
                          onChange={(val) => {
                            setFrom(val);
                            setOrigin(null);
                          }}
                          onPick={(place) => {
                            setOrigin(place);
                            setNotice("");
                            if (!destination) {
                              setFocusedPlace("destination");
                              document.getElementById(destInputId)?.focus();
                            }
                          }}
                          onClear={() => {
                            setFrom("");
                            setOrigin(null);
                          }}
                        />

                        <button
                          type="button"
                          className="hp-swap-btn"
                          aria-label="Đổi chỗ điểm đi và điểm đến"
                          onClick={swapLocations}
                        >
                          <span className="hp-swap-icon" aria-hidden="true">⇄</span>
                        </button>

                        <PlaceInput
                          id={destInputId}
                          label="Điểm đến"
                          placeholder="Ví dụ: Tam Đảo, Hội An…"
                          value={to}
                          selected={Boolean(destination)}
                          isDropdownOpen={openDropdown === "destination"}
                          onDropdownOpenChange={(open) => {
                            setOpenDropdown((prev) =>
                              open ? "destination" : prev === "destination" ? null : prev
                            );
                          }}
                          onFocusField={() => setFocusedPlace("destination")}
                          onChange={(val) => {
                            setTo(val);
                            setDestination(null);
                          }}
                          onPick={(place) => {
                            setDestination(place);
                            setNotice("");
                          }}
                          onClear={() => {
                            setTo("");
                            setDestination(null);
                          }}
                        />
                      </div>

                      <div className="hp-quick-block">
                        <div className="hp-quick-meta">
                          <span className="hp-quick-label">
                            Chọn nhanh cho{" "}
                            <strong>{focusedPlace === "origin" ? "Điểm đi" : "Điểm đến"}</strong>:
                          </span>
                          <span className="hp-quick-note">Đã kèm tọa độ trung tâm</span>
                        </div>
                        <div className="hp-quick-chips">
                          {QUICK_CITY_PRESETS.map((preset) => {
                            const isPicked =
                              (focusedPlace === "origin" && origin?.id === preset.id) ||
                              (focusedPlace === "destination" && destination?.id === preset.id);
                            return (
                              <button
                                type="button"
                                key={preset.id}
                                aria-pressed={isPicked}
                                className={`hp-chip${isPicked ? " is-active" : ""}`}
                                onClick={() => applyQuickCityPreset(preset)}
                              >
                                {preset.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="hp-panel-foot">
                        <span className="hp-foot-hint">
                          {origin && destination
                            ? "Đã có đủ tọa độ — sẵn sàng chọn giờ đi."
                            : "Chọn cả hai điểm để chuyển sang Planner."}
                        </span>
                        <button
                          type="button"
                          className="hp-next-btn"
                          onClick={() => selectSegment("time")}
                        >
                          Tiếp: Ngày &amp; giờ →
                        </button>
                      </div>
                    </div>
                  )}

                  {mountedPopover === "time" && (
                    <div className="hp-panel">
                      <div className="hp-panel-head">
                        <h2>Thời gian khởi hành</h2>
                        <p>Dùng để tra cứu dự báo thời tiết theo giờ dự kiến đến từng điểm.</p>
                      </div>

                      <div className="hp-time-layout">
                        <CalendarPicker value={date} onSelect={setDate} />

                        <div className="hp-time-side">
                          <label className="hp-field-label">
                            Giờ xuất phát
                            <input
                              type="time"
                              className="hp-time-input"
                              value={time}
                              onChange={(e) => setTime(e.target.value)}
                            />
                          </label>

                          <div className="hp-time-presets">
                            {TIME_PRESETS.map((preset) => (
                              <button
                                type="button"
                                key={preset}
                                aria-pressed={time === preset}
                                className={`hp-chip${time === preset ? " is-active" : ""}`}
                                onClick={() => setTime(preset)}
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="hp-panel-foot">
                        <span className="hp-foot-hint">
                          {date ? `Khởi hành ${formatDisplayDateVi(date)} lúc ${time}` : `Giờ mặc định: ${time}`}
                        </span>
                        <button
                          type="button"
                          className="hp-next-btn"
                          onClick={() => selectSegment("transport")}
                        >
                          Tiếp: Phương tiện →
                        </button>
                      </div>
                    </div>
                  )}

                  {mountedPopover === "transport" && (
                    <div className="hp-panel">
                      <div className="hp-panel-head">
                        <h2>Bạn sẽ đi bằng gì?</h2>
                        <p>Tuyến đường tính theo OSRM; thời lượng &amp; ETA trong Planner là ước tính.</p>
                      </div>

                      <div className="hp-mode-grid">
                        {MODES.map((item) => (
                          <button
                            type="button"
                            key={item}
                            aria-pressed={mode === item}
                            className={`hp-mode-card${mode === item ? " is-selected" : ""}`}
                            onClick={() => setMode(item)}
                          >
                            <span className="hp-mode-icon">
                              <TransportIcon mode={item} />
                            </span>
                            <span className="hp-mode-name">{TRANSPORT_LABELS[item]}</span>
                            <span className="hp-mode-check" aria-hidden="true">
                              {mode === item ? "✓" : ""}
                            </span>
                          </button>
                        ))}
                      </div>

                      <div className="hp-panel-foot">
                        <span className="hp-foot-hint">Đã chọn: {TRANSPORT_LABELS[mode]}</span>
                        <button
                          type="button"
                          className="hp-next-btn is-primary"
                          onClick={startTrip}
                        >
                          Tìm lộ trình →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {notice && (
              <p className="hp-validation" role="alert">
                {notice}
              </p>
            )}
          </div>

          <a className="hp-scroll-cue" href="#journeys" inert={isMobileModal}>
            <span className="hp-mouse" aria-hidden="true" />
            Cuộn để khám phá hành trình
          </a>
        </div>
      </section>

      {/* ROUTE CONNECTOR 01 — SWEEP LEFT */}
      <div className="hp-container" inert={isMobileModal}>
        <RouteLegConnector
          variant="sweep-left"
          code="01"
          label="Cảm hứng lộ trình"
          gradId="hp-leg-grad-1"
        />
      </div>

      {/* SECTION 1: COMMUNITY TRIP-TOPIC CATEGORIES */}
      <section className="hp-section" id="journeys" inert={isMobileModal}>
        <div className="hp-container">
          <div className="hp-section-head">
            <div>
              <span className="hp-eyebrow" data-hp-text-reveal="">
                CHẶNG 01 · CHỦ ĐỀ CỘNG ĐỒNG
              </span>
              <h2 data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "70ms" }}>
                Chuyến đi mẫu, cảm hứng thật.
              </h2>
              <p data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "140ms" }}>
                Chọn đúng chủ đề trong Cộng đồng để lọc các lộ trình thực tế đã được chia sẻ
                kèm thời tiết theo từng chặng.
              </p>
            </div>
            <Link className="hp-text-link" href="/community" data-hp-reveal="">
              Xem tất cả chủ đề <span aria-hidden="true">↗</span>
            </Link>
          </div>

          <ul
            className="hp-cat-bento"
            aria-label="Các chủ đề lộ trình trong Cộng đồng"
          >
            {STAGE1_CATEGORIES.map((item, idx) => {
              const isFeatured = item.slot === "featured";
              return (
                <li
                  key={item.category}
                  className={`hp-cat-item hp-cat-slot-${item.slot}`}
                  data-hp-reveal=""
                  style={{ ["--hp-delay" as string]: `${idx * 65}ms` }}
                >
                  <Link
                    href={item.href}
                    className={`hp-cat-card hp-cat-${item.accent}${isFeatured ? " is-featured" : ""}`}
                    aria-label={`${item.category} — ${item.summary} Mở trong Cộng đồng`}
                  >
                    <div className="hp-cat-bg" aria-hidden="true">
                      <img
                        src={item.image}
                        alt=""
                        loading="lazy"
                        className="hp-cat-img"
                        style={{ objectPosition: item.imagePosition }}
                      />
                      <div className="hp-cat-scrim" />
                      <CategoryMotif accent={item.accent} />
                    </div>

                    <div className="hp-cat-content">
                      <div className="hp-cat-top">
                        <span className="hp-cat-index" aria-hidden="true">
                          0{idx + 1}
                        </span>
                        <span className="hp-cat-weather">
                          <img src={item.weatherIcon} alt="" width={20} height={20} />
                          {item.weatherLabel}
                        </span>
                      </div>

                      <div className="hp-cat-bottom">
                        <span className="hp-cat-eyebrow">{item.eyebrow}</span>
                        <h3>{item.category}</h3>
                        <p className="hp-cat-desc">{item.summary}</p>
                        <span className="hp-cat-cta">
                          {isFeatured ? "Khám phá lộ trình" : "Xem lộ trình"}
                          <span className="hp-cat-arrow" aria-hidden="true">↗</span>
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ROUTE CONNECTOR 02 — STEP RIGHT */}
      <div className="hp-container" inert={isMobileModal}>
        <RouteLegConnector
          variant="step-right"
          code="02"
          label="Thời tiết theo điểm dừng"
          gradId="hp-leg-grad-2"
        />
      </div>

      {/* SECTION 2: STICKY SCROLL STORY */}
      <section className="hp-section hp-story-section" id="story" ref={storyRef} inert={isMobileModal}>
        <div className="hp-container">
          <div className="hp-story-grid">
            <div className="hp-story-left">
              <div>
                <span className="hp-eyebrow" data-hp-text-reveal="">
                  CHẶNG 02 · THỜI TIẾT ĐI CÙNG HÀNH TRÌNH
                </span>
                <h2 data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "70ms" }}>
                  Dự báo đúng nơi,<br />đúng giờ bạn đến.
                </h2>
                <p
                  className="hp-story-intro"
                  data-hp-text-reveal=""
                  style={{ ["--hp-delay" as string]: "140ms" }}
                >
                  Thay vì xem thời tiết rời rạc, Planner ghép tuyến đường với giờ dự kiến đến để
                  bạn cân nhắc đổi giờ hoặc chọn chỗ dừng phù hợp hơn.
                </p>
              </div>

              <div
                className="hp-step-list"
                role="tablist"
                aria-label="Các bước lập lộ trình"
                aria-orientation="vertical"
              >
                {STORY_STEPS.map((step, idx) => (
                  <button
                    type="button"
                    id={`${storyIdPrefix}-tab-${idx}`}
                    ref={(el) => {
                      storyTabRefs.current[idx] = el;
                    }}
                    role="tab"
                    aria-selected={activeStoryStep === idx}
                    aria-controls={`${storyIdPrefix}-panel-${idx}`}
                    tabIndex={activeStoryStep === idx ? 0 : -1}
                    key={step.id}
                    className={`hp-step-card${activeStoryStep === idx ? " is-active" : ""}`}
                    onClick={() => setActiveStoryStep(idx)}
                    onKeyDown={(e) => handleStoryTabKeyDown(e, idx)}
                  >
                    <span className="hp-step-num">{step.id}</span>
                    <span className="hp-step-text">
                      <strong>{step.title}</strong>
                      <small>{step.desc}</small>
                    </span>
                  </button>
                ))}
              </div>

              <Link className="hp-outline-btn" href="/planner" data-hp-reveal="">
                Mở bản đồ Planner <span aria-hidden="true">↗</span>
              </Link>
            </div>

            <div className="hp-story-right">
              <div className="hp-story-sticky">
                <div className="hp-story-frame">
                  <div className="hp-browser-bar" aria-hidden="true">
                    <span className="hp-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="hp-url-pill">{activeStepData.previewTag}</span>
                    <span className="hp-demo-chip">MINH HỌA · KHÔNG PHẢI LIVE</span>
                  </div>

                  <div className="hp-story-media">
                    {STORY_STEPS.map((step, idx) => (
                      <div
                        key={step.id}
                        id={`${storyIdPrefix}-panel-${idx}`}
                        role="tabpanel"
                        aria-labelledby={`${storyIdPrefix}-tab-${idx}`}
                        aria-hidden={activeStoryStep !== idx}
                        hidden={activeStoryStep !== idx}
                        tabIndex={activeStoryStep === idx ? 0 : -1}
                        className={`hp-story-panel${activeStoryStep === idx ? " is-active" : ""}`}
                      >
                        <img
                          src={step.image}
                          alt={step.imageAlt}
                          className="hp-story-img"
                          style={{ objectPosition: step.imagePosition }}
                        />
                      </div>
                    ))}

                    <div
                      className={`hp-story-overlay hp-overlay-step-${activeStoryStep + 1}`}
                      aria-hidden="true"
                    >
                      <div className="hp-overlay-card hp-ov-a">
                        <img src="/images/icon-partly-cloudy.webp" alt="" width={28} height={28} />
                        <div>
                          <small>ĐIỂM DỪNG · MINH HỌA</small>
                          <strong>Theo giờ đến ước tính</strong>
                        </div>
                      </div>
                      <div className="hp-overlay-card hp-ov-b">
                        <img src="/images/icon-rain.webp" alt="" width={28} height={28} />
                        <div>
                          <small>CẢNH BÁO MƯA</small>
                          <strong>Gợi ý dời giờ xuất phát</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="hp-story-progress" aria-hidden="true">
                    <span style={{ transform: `scaleX(${(activeStoryStep + 1) / STORY_STEPS.length})` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROUTE CONNECTOR 03 — CHAMFER LEFT */}
      <div className="hp-container" inert={isMobileModal}>
        <RouteLegConnector
          variant="chamfer-left"
          code="03"
          label="Góc nhìn thời tiết dọc tuyến"
          gradId="hp-leg-grad-3"
        />
      </div>

      {/* SECTION 3 (NEW): CONTAINED PARALLAX CUTOUT WEATHER STRIP */}
      <section
        className="hp-section hp-window-section"
        id="weather-window"
        ref={windowStripRef}
        inert={isMobileModal}
      >
        <div className="hp-container">
          <div className="hp-window-shell">
            {/* Slower background parallax layer using existing project SVG asset */}
            <div className="hp-window-bg" aria-hidden="true">
              <img
                src="/images/bg-today-large.svg"
                alt=""
                className="hp-window-bg-art"
              />
              <div className="hp-window-bg-wash" />
              <div className="hp-window-drift">
                <img
                  src="/images/icon-sunny.webp"
                  alt=""
                  width={54}
                  height={54}
                  className="hp-drift-icon hp-drift-1"
                />
                <img
                  src="/images/icon-partly-cloudy.webp"
                  alt=""
                  width={64}
                  height={64}
                  className="hp-drift-icon hp-drift-2"
                />
                <img
                  src="/images/icon-overcast.webp"
                  alt=""
                  width={58}
                  height={58}
                  className="hp-drift-icon hp-drift-3"
                />
              </div>
            </div>

            {/* Designed sculpted cutout strip */}
            <div className="hp-window-cutout hp-cutout-top" aria-hidden="true" />
            <div className="hp-window-cutout hp-cutout-bottom" aria-hidden="true" />

            {/* Foreground main content layer */}
            <div className="hp-window-content">
              <div className="hp-window-head">
                <div>
                  <span className="hp-eyebrow" data-hp-text-reveal="">
                    CHẶNG 03 · CỬA SỔ THỜI TIẾT
                  </span>
                  <h2 data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "70ms" }}>
                    Nhìn trước cả chuyến đi trong một dải nhìn.
                  </h2>
                  <p data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "140ms" }}>
                    Cấu trúc gợi ý cách Wander Sky ghép thông tin thời tiết với từng nhịp di
                    chuyển — dữ liệu dự báo thật được nạp khi bạn mở Planner.
                  </p>
                </div>
                <Link href="/planner" className="hp-window-cta" data-hp-reveal="">
                  Thử lập tuyến ngay <span aria-hidden="true">→</span>
                </Link>
              </div>

              <div className="hp-window-ribbon">
                <div className="hp-window-rail" aria-hidden="true" />
                {WINDOW_STAGES.map((stage, idx) => (
                  <article
                    key={stage.step}
                    className="hp-window-stage"
                    data-hp-reveal=""
                    style={{ ["--hp-delay" as string]: `${idx * 80}ms` }}
                  >
                    <div className="hp-stage-icon-wrap">
                      <img src={stage.icon} alt={stage.alt} width={34} height={34} />
                    </div>
                    <span className="hp-stage-step">{stage.step}</span>
                    <h3>{stage.title}</h3>
                    <p>{stage.desc}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROUTE CONNECTOR 04 — WAVE RIGHT */}
      <div className="hp-container" inert={isMobileModal}>
        <RouteLegConnector
          variant="wave-right"
          code="04"
          label="Mở rộng trải nghiệm"
          gradId="hp-leg-grad-4"
        />
      </div>

      {/* SECTION 4: EXPLORE & QUICK WEATHER */}
      <section className="hp-section" id="explore" inert={isMobileModal}>
        <div className="hp-container">
          <div className="hp-section-head hp-center-head">
            <div>
              <span className="hp-eyebrow" data-hp-text-reveal="">
                CHẶNG 04 · MỞ RỘNG TRẢI NGHIỆM
              </span>
              <h2 data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "70ms" }}>
                Chọn nhanh hướng bạn muốn bắt đầu.
              </h2>
              <p data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "140ms" }}>
                Đi sâu vào các lộ trình cộng đồng hoặc tra cứu thời tiết trực tiếp.
              </p>
            </div>
          </div>

          <div className="hp-bento-grid">
            <article className="hp-bento-card hp-bento-community-card" data-hp-reveal="">
              <div className="hp-bento-media">
                <img
                  src="/img-thumbnail/tab3.png"
                  alt="Danh sách lộ trình cộng đồng Wander Sky"
                  loading="lazy"
                />
                <div className="hp-card-scrim" aria-hidden="true" />
                <span className="hp-bento-badge">CỘNG ĐỒNG LỘ TRÌNH</span>
              </div>
              <div className="hp-bento-body">
                <div className="hp-bento-copy">
                  <h3>Khám phá lộ trình cộng đồng</h3>
                  <p>
                    Tham khảo chuyến đi mẫu kèm thời tiết từng chặng rồi lọc thêm theo chủ đề.
                  </p>
                </div>

                <div className="hp-sample-route" aria-label="Lộ trình mẫu xem trước">
                  <div className="hp-sample-route-head">
                    <strong>{STAGE4_SAMPLE_ROUTE.title}</strong>
                    <span className="hp-preview-pill">Bản xem trước</span>
                  </div>
                  <p className="hp-sample-route-meta">{STAGE4_SAMPLE_ROUTE.meta}</p>
                  <ol className="hp-sample-stops" aria-label="Các điểm dừng trên tuyến mẫu">
                    {STAGE4_SAMPLE_ROUTE.stops.map((stop, idx) => (
                      <li key={stop.name} className="hp-sample-stop">
                        {idx > 0 && (
                          <span className="hp-stop-arrow" aria-hidden="true">→</span>
                        )}
                        <span className="hp-stop-chip">
                          <img src={stop.icon} alt="" width={18} height={18} />
                          <span className="hp-stop-name">{stop.name}</span>
                          <span className="hp-stop-temp">{stop.temp}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="hp-topic-row" role="group" aria-label="Chủ đề lộ trình">
                  <span className="hp-topic-row-label">Chủ đề:</span>
                  <div className="hp-topic-chips">
                    {COMMUNITY_TOPICS.map((topic) => (
                      <Link href="/community" key={topic} className="hp-topic-chip">
                        {topic}
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="hp-bento-footer">
                  <Link href="/community" className="hp-outline-btn hp-bento-cta">
                    Xem cộng đồng <span aria-hidden="true">↗</span>
                  </Link>
                </div>
              </div>
            </article>

            <article
              className="hp-bento-card hp-bento-weather-card"
              data-hp-reveal=""
              style={{ ["--hp-delay" as string]: "90ms" }}
            >
              <div className="hp-bento-media">
                <img
                  src="/img-thumbnail/tab1.png"
                  alt="Trang thời tiết chi tiết 24 giờ và 7 ngày của Wander Sky"
                  loading="lazy"
                />
                <div className="hp-card-scrim" aria-hidden="true" />
                <span className="hp-bento-badge">THỜI TIẾT TRỰC TIẾP</span>
              </div>
              <div className="hp-bento-body hp-bento-weather-body">
                <div className="hp-bento-copy">
                  <h3>Thời tiết ở nơi bạn sắp đến</h3>
                  <p>
                    Xem nhanh điều kiện hiện tại và dự báo trước khi chốt giờ khởi hành.
                  </p>
                </div>

                <div className="hp-weather-preview" aria-label="Dự báo thời tiết xem trước">
                  <div className="hp-weather-preview-head">
                    <div className="hp-weather-preview-main">
                      <img src={STAGE4_WEATHER_PREVIEW.icon} alt="" width={36} height={36} />
                      <div>
                        <strong>{STAGE4_WEATHER_PREVIEW.location}</strong>
                        <small>{STAGE4_WEATHER_PREVIEW.condition}</small>
                      </div>
                    </div>
                    <span className="hp-weather-temp-group">
                      <span className="hp-weather-temp">{STAGE4_WEATHER_PREVIEW.temp}</span>
                      <span className="hp-preview-pill">Bản xem trước</span>
                    </span>
                  </div>

                  <ul className="hp-weather-range" aria-label="Phạm vi dự báo có sẵn">
                    {STAGE4_WEATHER_PREVIEW.ranges.map((item) => (
                      <li key={item.code}>
                        <span aria-hidden="true">{item.code}</span>
                        {item.label}
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="hp-weather-note">
                  Mở để tìm thành phố bất kỳ và xem dự báo mới nhất.
                </p>

                <div className="hp-bento-footer">
                  <Link href="/" className="hp-solid-btn hp-bento-cta">
                    Mở trang thời tiết <span aria-hidden="true">↗</span>
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ROUTE CONNECTOR 05 — HOOK CENTER */}
      <div className="hp-container" inert={isMobileModal}>
        <RouteLegConnector
          variant="hook-center"
          code="05"
          label="Lên đường"
          gradId="hp-leg-grad-5"
        />
      </div>

      {/* SECTION 5: CLOSING CTA */}
      <section ref={ctaSectionRef} className="hp-cta-section" id="cta" inert={isMobileModal}>
        <div className="hp-container">
          <div className="hp-cta-card" data-hp-reveal="">
            <div className="hp-cta-media" aria-hidden="true">
              <CampingRoadtripLoop isActive={isCtaLoopActive} />
              <div className="hp-cta-scrim" />
            </div>
            <div className="hp-cta-content">
              <span className="hp-eyebrow" data-hp-text-reveal="">
                ĐIỂM ĐẾN ĐANG CHỜ
              </span>
              <h2 data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "70ms" }}>
                Sẵn sàng lên lộ trình mới?
              </h2>
              <p data-hp-text-reveal="" style={{ ["--hp-delay" as string]: "140ms" }}>
                Quay lại thanh tìm kiếm để chọn điểm đi, điểm đến hoặc mở thẳng bản đồ Planner.
              </p>
              <div className="hp-cta-actions">
                <button
                  type="button"
                  className="hp-cta-primary"
                  onClick={() => {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    selectSegment("places");
                  }}
                >
                  Bắt đầu từ thanh tìm kiếm <span aria-hidden="true">↑</span>
                </button>
                <Link href="/planner" className="hp-cta-secondary">
                  Mở Planner trực tiếp
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="hp-footer" inert={isMobileModal}>
        <div className="hp-container hp-footer-inner">
          <Link href="/" className="hp-brand">
            <BrandMark size={22} />
            <span>Wander Sky</span>
          </Link>
          <p className="hp-footer-note">Home redesign preview · Bản xem trước độc lập</p>
          <div className="hp-footer-links">
            <Link href="/">Thời tiết</Link>
            <Link href="/planner">Planner</Link>
            <Link href="/community">Cộng đồng</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}

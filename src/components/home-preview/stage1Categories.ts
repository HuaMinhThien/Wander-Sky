export type Stage1Slot =
  | "featured"
  | "wide-top"
  | "compact-top"
  | "compact-bottom"
  | "wide-bottom";

export type Stage1Accent =
  | "roadtrip"
  | "dating"
  | "rain"
  | "friends"
  | "weekend"
  | "dalat"
  | "chill";

export type Stage1CategoryKey =
  | "Road trip"
  | "Hẹn hò"
  | "Tránh mưa"
  | "Nhóm bạn"
  | "Cuối tuần"
  | "Đà Lạt"
  | "Chill";

export interface Stage1CategoryDefinition {
  key: Stage1CategoryKey;
  title: string;
  href: string;
  accent: Stage1Accent;
  eyebrow: string;
  summary: string;
  weatherIcon: string;
  weatherLabel: string;
  images: readonly [string, ...string[]];
  imagePosition: string;
}

export interface Stage1ResolvedCard extends Omit<Stage1CategoryDefinition, "images"> {
  slot: Stage1Slot;
  image: string;
}

export const STAGE1_SECONDARY_SLOTS: readonly Exclude<Stage1Slot, "featured">[] = [
  "wide-top",
  "compact-top",
  "compact-bottom",
  "wide-bottom",
];

function buildCategoryHref(category?: string): string {
  if (!category) return "/community";
  return `/community?category=${encodeURIComponent(category)}`;
}

export const STAGE1_FEATURED_CATEGORY: Stage1CategoryDefinition = {
  key: "Road trip",
  title: "Road trip",
  href: buildCategoryHref("Road trip"),
  accent: "roadtrip",
  eyebrow: "Cung đường nổi bật",
  summary:
    "Chuỗi điểm dừng nối tiếp trên cùng một tuyến, giúp bạn theo dõi mây, gió và nhiệt độ theo từng chặng.",
  weatherIcon: "/images/icon-partly-cloudy.webp",
  weatherLabel: "Dọc tuyến",
  images: [
    "/img-thumbnail/road-trip-1.jpg",
    "/img-thumbnail/road-trip-2.webp",
  ],
  imagePosition: "50% 58%",
};

export const STAGE1_SECONDARY_POOL: readonly Stage1CategoryDefinition[] = [
  {
    key: "Hẹn hò",
    title: "Hẹn hò",
    href: buildCategoryHref("Hẹn hò & Chill"),
    accent: "dating",
    eyebrow: "Khoảnh khắc đôi",
    summary: "Gợi ý khung giờ nắng dịu, quán ngắm hoàng hôn và điểm dừng yên tĩnh.",
    weatherIcon: "/images/icon-sunny.webp",
    weatherLabel: "Giờ nắng dịu",
    images: [
      "/img-thumbnail/hen-ho-1.jpg",
      "/img-thumbnail/hen-ho-2.avif",
    ],
    imagePosition: "50% 48%",
  },
  {
    key: "Tránh mưa",
    title: "Tránh mưa",
    href: buildCategoryHref("Tránh mưa"),
    accent: "rain",
    eyebrow: "Lịch trình linh hoạt",
    summary: "Những quán cà phê và không gian trong nhà gọn gàng cho ngày trời trở gió.",
    weatherIcon: "/images/icon-rain.webp",
    weatherLabel: "Theo dõi mưa",
    images: [
      "/img-thumbnail/tranh-mua-1.jpg",
      "/img-thumbnail/tranh-mua-2.jpg",
    ],
    imagePosition: "50% 45%",
  },
  {
    key: "Nhóm bạn",
    title: "Nhóm bạn",
    href: buildCategoryHref("Nhóm bạn"),
    accent: "friends",
    eyebrow: "Hẹn nhau lên đường",
    summary: "Lịch trình dễ chia điểm hẹn, canh giờ gặp thuận tiện cho cả nhóm.",
    weatherIcon: "/images/icon-partly-cloudy.webp",
    weatherLabel: "Theo giờ hẹn",
    images: [
      "/img-thumbnail/nhom-ban-1.jpg",
      "/img-thumbnail/nhom-ban-2.jpg",
    ],
    imagePosition: "50% 42%",
  },
  {
    key: "Cuối tuần",
    title: "Cuối tuần",
    href: buildCategoryHref("Cuối tuần"),
    accent: "weekend",
    eyebrow: "Đổi gió ngắn ngày",
    summary: "Chuyến đi 1–2 ngày gần phố, chọn sẵn khung giờ đẹp để xuất phát.",
    weatherIcon: "/images/icon-sunny.webp",
    weatherLabel: "Cuối tuần",
    images: [
      "/img-thumbnail/cuoi-tuan-1.jpg",
      "/img-thumbnail/cuoi-tuan-2.jpg",
      "/img-thumbnail/cuoi-tuan-3.jpg",
    ],
    imagePosition: "50% 50%",
  },
  {
    key: "Đà Lạt",
    title: "Đà Lạt",
    href: buildCategoryHref(),
    accent: "dalat",
    eyebrow: "Phố núi sương lạnh",
    summary: "Lộ trình săn mây, cà phê đồi thông và những khúc cua dịu mắt quanh thành phố.",
    weatherIcon: "/images/icon-partly-cloudy.webp",
    weatherLabel: "Se lạnh",
    images: [
      "/img-thumbnail/da-lat-1.jpg",
      "/img-thumbnail/da-lat-2.avif",
    ],
    imagePosition: "50% 52%",
  },
  {
    key: "Chill",
    title: "Chill",
    href: buildCategoryHref("Hẹn hò & Chill"),
    accent: "chill",
    eyebrow: "Chậm rãi · Nhẹ nhàng",
    summary: "Những cung đường thoáng và góc dừng êm ái để thư giãn cuối ngày.",
    weatherIcon: "/images/icon-sunny.webp",
    weatherLabel: "Nắng nhẹ",
    images: [
      "/img-thumbnail/chill-1.avif",
      "/img-thumbnail/chill-2.avif",
    ],
    imagePosition: "50% 50%",
  },
];

function toResolvedCard(
  def: Stage1CategoryDefinition,
  slot: Stage1Slot,
  image: string
): Stage1ResolvedCard {
  return {
    key: def.key,
    title: def.title,
    href: def.href,
    accent: def.accent,
    eyebrow: def.eyebrow,
    summary: def.summary,
    weatherIcon: def.weatherIcon,
    weatherLabel: def.weatherLabel,
    imagePosition: def.imagePosition,
    slot,
    image,
  };
}

function pickRandomIndex(length: number, rng: () => number): number {
  const value = rng();
  const clamped = Number.isFinite(value) ? Math.min(Math.max(value, 0), 0.999999999999) : 0;
  return Math.floor(clamped * length);
}

function pickImage(images: readonly [string, ...string[]], rng: () => number): string {
  return images[pickRandomIndex(images.length, rng)] ?? images[0];
}

/**
 * Deterministic initial Stage 1 selection used during SSR and first client render
 * so hydration always matches before the mount-time random shuffle runs.
 */
export function getDefaultStage1Cards(): Stage1ResolvedCard[] {
  const featured = toResolvedCard(
    STAGE1_FEATURED_CATEGORY,
    "featured",
    STAGE1_FEATURED_CATEGORY.images[0]
  );
  const secondary = STAGE1_SECONDARY_SLOTS.map((slot, index) => {
    const def = STAGE1_SECONDARY_POOL[index];
    if (!def) {
      throw new Error(`Missing Stage 1 secondary category definition for index ${index}`);
    }
    return toResolvedCard(def, slot, def.images[0]);
  });
  return [featured, ...secondary];
}

/**
 * Keeps Road trip pinned to the featured slot, shuffles the 6-item secondary pool
 * via Fisher-Yates to sample 4 distinct categories, and picks one random cover
 * image per displayed category. Called once on mount per page visit/refresh.
 */
export function pickStage1Cards(rng: () => number = Math.random): Stage1ResolvedCard[] {
  const featured = toResolvedCard(
    STAGE1_FEATURED_CATEGORY,
    "featured",
    pickImage(STAGE1_FEATURED_CATEGORY.images, rng)
  );

  const pool = [...STAGE1_SECONDARY_POOL];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = pickRandomIndex(i + 1, rng);
    const current = pool[i];
    const target = pool[j];
    if (current && target) {
      pool[i] = target;
      pool[j] = current;
    }
  }

  const secondary = STAGE1_SECONDARY_SLOTS.map((slot, index) => {
    const def = pool[index];
    if (!def) {
      throw new Error(`Missing shuffled Stage 1 category for slot ${slot}`);
    }
    return toResolvedCard(def, slot, pickImage(def.images, rng));
  });

  return [featured, ...secondary];
}

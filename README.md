<div align="center">

# 🌤️ Wander Sky — Weather-Adaptive Trip Planner

**Nền tảng tra cứu thời tiết trực quan & thiết kế lộ trình di chuyển thích ứng thời tiết**

[![Live Demo](https://img.shields.io/badge/Live_Demo-wander--sky.vercel.app-4455da?style=for-the-badge&logo=vercel&logoColor=white)](https://wander-sky.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js_15-App_Router-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_DB-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)

</div>

---

## Mục lục

- [Tổng quan](#tổng-quan)
- [3 Phân hệ chính & Giao diện thực tế](#3-phân-hệ-chính--giao-diện-thực-tế)
  - [1. Thời tiết (`/`)](#1-thời-tiết-)
  - [2. Lập lộ trình (`/planner`)](#2-lập-lộ-trình-)
  - [3. Cộng đồng (`/community`)](#3-cộng-đồng-)
- [Công nghệ & API sử dụng](#công-nghệ--api-sử-dụng)
- [Phát triển cùng Agent Google Antigravity](#phát-triển-cùng-agent-google-antigravity)
- [Cài đặt & Chạy dự án](#cài-đặt--chạy-dự-án)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Tác giả & Liên kết](#tác-giả--liên-kết)

---

## Tổng quan

**Wander Sky** là ứng dụng web hiện đại theo ngôn ngữ thiết kế **Dark Glassmorphism**, giúp người dùng không chỉ xem dự báo thời tiết mà còn chủ động lên kế hoạch di chuyển dựa trên điều kiện thời tiết tại **từng điểm dừng theo đúng giờ dự kiến đặt chân tới (ETA)**.

Dự án đã được tối ưu hóa hiệu suất (code-splitting với `next/dynamic`, cache API hai tầng, giảm GPU compositing trên mobile, hỗ trợ `prefers-reduced-motion` và `tabular-nums`) và hỗ trợ responsive mượt mà trên cả Desktop lẫn Mobile.

---

## 3 Phân hệ chính & Giao diện thực tế

### 1. Thời tiết (`/`)

![Tab Thời tiết - Wander Sky](./public/img-thumbnail/tab1.png)

- **Tìm kiếm & Định vị nhanh:** Gợi ý địa điểm theo thời gian thực (Geoapify / Photon / Nominatim) hoặc lấy tọa độ GPS hiện tại chỉ với một chạm.
- **Thẻ thời tiết trung tâm (Hero Card):** Hiệu ứng nghiêng 3D theo con trỏ kết hợp **HTML5 Canvas** mô phỏng thời tiết động (nắng, mây, sương mù, mưa, dông sét, tuyết, ngày/đêm).
- **4 chỉ số trực quan:** Cảm giác thực tế (so sánh ấm/lạnh hơn nhiệt độ thực), độ ẩm, tốc độ gió (la bàn động), lượng mưa.
- **Dự báo 7 ngày & 24 giờ:** Chọn từng ngày trong tuần để xem chi tiết biến động nhiệt độ theo giờ (đồng bộ múi giờ tự động toàn cầu).

---

### 2. Lập lộ trình (`/planner`)

![Tab Lập lộ trình - Wander Sky](./public/img-thumbnail/tab2.png)

- **Bản đồ tương tác (Leaflet + OpenStreetMap):** Chấm điểm trực tiếp trên bản đồ, thêm vị trí hiện tại, hoặc tìm kiếm theo **tên quán** & **tag danh mục** (`Tất cả`, `Quán ăn`, `Cà phê`, `Khách sạn`, `Vui chơi`).
- **Timeline kéo thả (`@dnd-kit`):** Sắp xếp thứ tự điểm dừng, chỉnh thời gian lưu trú, chuyển đổi không gian **Trong nhà / Ngoài trời**.
- **Tính toán tuyến đường & Thời tiết theo ETA:** Kết nối **OSRM API** tính quãng đường/thời gian di chuyển theo phương tiện (ô tô, xe máy, xe đạp, đi bộ) và ánh xạ thời tiết Open-Meteo đúng giờ đến từng chặng, kèm cảnh báo chuyển sang điểm trong nhà khi gặp mưa/nắng gắt.
- **Gợi ý địa điểm dọc tuyến đường:** Tự động tìm quán ăn, cà phê, khách sạn, khu vui chơi trong vùng đệm (`500m – 2km`) dọc cung đường và chấm điểm theo khung giờ + thời tiết; hỗ trợ **thêm vào đúng chặng với 1 click**.
- **Quản lý & Xuất lộ trình:** Lưu trữ localStorage + đồng bộ Cloud (Supabase khi đăng nhập), tạo link chia sẻ, cảnh báo xác nhận trước khi xóa tạo chuyến đi mới, mở nhanh chỉ đường trên Google Maps, và thanh Tab Bar tối ưu thao tác trên mobile (`Lộ trình | Gợi ý | Bản đồ`).

---

### 3. Cộng đồng (`/community`)

![Tab Cộng đồng - Wander Sky](./public/img-thumbnail/tab3.png)

- **Khám phá & Lọc lộ trình thực tế:** Tìm kiếm theo tiêu đề, địa phương hoặc `#tag`; lọc theo danh mục (`Road trip`, `Hẹn hò & Chill`, `Nhóm bạn`, `Tránh mưa`, `Cuối tuần`), sắp xếp theo **Yêu thích nhất / Mới nhất**, xem danh sách **Đã lưu / Của tôi**.
- **Đánh giá độ hợp thời tiết (`% Hợp thời tiết`):** Hiển thị tóm tắt thời tiết tại các điểm dừng chính và xem chi tiết toàn bộ hành trình trong modal.
- **Tương tác & Dùng làm mẫu:** Thích, lưu bookmark, đăng lộ trình từ danh sách đã lưu của tài khoản, hoặc bấm **"Dùng mẫu này"** để clone lộ trình về `/planner` và tự động cập nhật lại dự báo theo ngày/giờ mới.

---

## Công nghệ & API sử dụng

| Nhóm | Công nghệ / Dịch vụ |
| :--- | :--- |
| **Framework & UI** | Next.js 15 (App Router), React 19, TypeScript 5.7, CSS thuần (Dark Glassmorphism) |
| **Bản đồ & Routing** | Leaflet, OpenStreetMap Tiles, OSRM Routing API |
| **Kéo thả & Tiện ích** | `@dnd-kit/core`, `@dnd-kit/sortable`, HTML5 Canvas Weather Engine |
| **Backend & Auth** | Supabase (PostgreSQL, Row Level Security, Google OAuth & Email Auth) |
| **Dữ liệu Địa điểm & Thời tiết** | Open-Meteo Forecast API, Geoapify Places & Autocomplete API, Photon, Nominatim, Overpass Mirrors |
| **Triển khai** | Vercel (Serverless API Routes `/api/places/search`, `/api/places/on-route` & Static/SSR Pages) |

---

## Phát triển cùng Agent Google Antigravity

Dự án được thiết kế, kiểm toán và hoàn thiện theo quy trình cộng tác **Multi-Agent** trên **Google Antigravity**:

- **Kiến trúc UI/UX đa nền tảng:** Phân tích responsive trên mobile/tablet, chuyển Header sang `position: sticky`, thiết kế Tab Bar chuyển nhanh giữa *Lộ trình — Gợi ý — Bản đồ* và giữ trạng thái Leaflet với `ResizeObserver` + `invalidateSize`.
- **QA & Kiểm toán lỗi:** Rà soát race condition, validation tại API Routes (`/api/places/search`, `/api/places/on-route`), xử lý rollback optimistic UI, đồng bộ múi giờ toàn cầu và retry khi fetch lỗi.
- **Tối ưu hiệu suất & Trải nghiệm:** Tách bundle bằng `next/dynamic`, thêm cache server/client + in-flight deduplication, tối ưu Canvas rain batching & `tilt3d`, tinh chỉnh scrollbar, `tabular-nums` và `prefers-reduced-motion`.

---

## Cài đặt & Chạy dự án

### 1. Clone repository & cài đặt dependencies

```bash
git clone https://github.com/HuaMinhThien/Wander-Sky.git
cd Wander-Sky
npm install
```

### 2. Cấu hình biến môi trường

Tạo file `.env.local` ở thư mục gốc:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
GEOAPIFY_API_KEY=your_geoapify_api_key
```

> **Lưu ý:** Nếu chưa cấu hình `GEOAPIFY_API_KEY`, hệ thống vẫn tự động fallback sang Photon, Nominatim và Overpass mirrors.

### 3. Chạy ở môi trường local

```bash
npm run dev       # Chạy development server tại http://localhost:3000
npm run typecheck # Kiểm tra kiểu TypeScript
npm run build     # Build bản production
npm run start     # Chạy production server
```

---

## Cấu trúc thư mục

```text
src/
├── app/
│   ├── api/places/          # API Routes bảo mật key (search & on-route Geoapify/Overpass)
│   ├── community/           # Trang bảng tin Cộng đồng (/community)
│   ├── planner/             # Trang Lập lộ trình (/planner)
│   ├── globals.css          # Theme Glassmorphism & responsive toàn cục
│   └── page.tsx             # Trang Thời tiết (/)
├── components/
│   ├── community/           # CommunityFeed
│   ├── planner/             # TripPlanner, TripMap, RouteRecommendations, PublishRouteModal
│   ├── ui/                  # GlassSelect, Time24Picker
│   └── ...                  # Header, AuthButton, WeatherApp, CurrentWeatherCard, Daily/HourlyForecast
├── lib/                     # Khởi tạo Supabase client
├── services/                # weatherApi.ts, supabaseRoutes.ts
├── types/                   # weather.ts, trip.ts, community.ts
└── utils/                   # weatherCanvas.ts, tripGeometry.ts, tilt3d.ts, weatherStatus.ts
```

---

## Tác giả & Liên kết

- **Live Website:** [https://wander-sky.vercel.app](https://wander-sky.vercel.app)
- **Repository:** [https://github.com/HuaMinhThien/Wander-Sky](https://github.com/HuaMinhThien/Wander-Sky)
- **Tác giả:** Hứa Minh Thiện — [@HuaMinhThien](https://github.com/HuaMinhThien)

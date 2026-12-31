"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthButton } from "@/components/AuthButton";
import { searchLocations } from "@/services/weatherApi";
import type { PlaceSearchResult, TransportMode } from "@/types/trip";
import { TRANSPORT_LABELS } from "@/utils/tripGeometry";

type Segment = "places" | "time" | "transport";
const modes: TransportMode[] = ["car", "motorbike", "bike", "walk"];
const routes = [
  { title: "Một ngày trốn phố", from: "Hà Nội", to: "Tam Đảo", tag: "Đồi núi · cuối tuần", icon: "↗" },
  { title: "Theo gió ra biển", from: "Đà Nẵng", to: "Hội An", tag: "Ven biển · thư thả", icon: "⌁" },
  { title: "Cà phê cao nguyên", from: "Đà Lạt", to: "Cầu Đất", tag: "Cung đường xanh", icon: "☼" },
];

function PlaceInput({ label, value, onChange, onPick }: { label: string; value: string; onChange: (v: string) => void; onPick: (p: PlaceSearchResult) => void }) {
  const [items, setItems] = useState<PlaceSearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (value.trim().length < 2) { setItems([]); return; }
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      setBusy(true);
      void searchLocations(value.trim(), { signal: abort.signal }).then((places) => setItems(places.slice(0, 5))).catch(() => setItems([])).finally(() => { if (!abort.signal.aborted) setBusy(false); });
    }, 250);
    return () => { abort.abort(); window.clearTimeout(timer); };
  }, [value]);
  return <label className="hp-place-field"><span>{label}</span><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={label === "Điểm đi" ? "Bạn khởi hành từ đâu?" : "Bạn muốn đi đâu?"} autoComplete="off" />{(items.length > 0 || busy) && <div className="hp-suggestions" role="listbox">{busy && items.length === 0 ? <p>Đang tìm địa điểm…</p> : items.map((item) => <button type="button" role="option" key={item.id} onClick={() => { onChange(item.name); onPick(item); setItems([]); }}><strong>{item.name}</strong><small>{item.displayName}</small></button>)}</div>}</label>;
}

export function HomePreview() {
  const [active, setActive] = useState<Segment | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [origin, setOrigin] = useState<PlaceSearchResult | null>(null);
  const [destination, setDestination] = useState<PlaceSearchResult | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("08:00");
  const [mode, setMode] = useState<TransportMode>("car");
  const [notice, setNotice] = useState("");
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const outside = (event: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setActive(null); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setActive(null); };
    document.addEventListener("mousedown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
  }, []);
  useEffect(() => {
    const onScroll = () => { const y = Math.min(window.scrollY / 900, 1); document.documentElement.style.setProperty("--hp-scroll", String(y)); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const startTrip = () => {
    if (!origin || !destination) { setNotice("Chọn điểm đi và điểm đến từ danh sách gợi ý để tiếp tục."); setActive("places"); return; }
    const params = new URLSearchParams({ preview: "1", from: origin.name, fromLat: String(origin.lat), fromLon: String(origin.lon), to: destination.name, toLat: String(destination.lat), toLon: String(destination.lon), date: date || new Date().toLocaleDateString("en-CA"), time, mode });
    window.location.assign(`/planner?${params.toString()}`);
  };

  return <main className="home-preview" ref={rootRef}>
    <div className="hp-ribbon"><span>HOME REDESIGN</span><strong>BẢN XEM TRƯỚC</strong><span>Chưa thay đổi trang chủ hiện tại</span><Link href="/">Mở Home hiện tại ↗</Link></div>
    <header className="hp-header"><Link className="hp-brand" href="/" aria-label="Wander Sky"><span className="hp-brand-mark">✳</span>Wander Sky</Link><nav aria-label="Điều hướng"><Link className="selected" href="#start">Lộ trình</Link><Link href="/">Thời tiết</Link><Link href="/community">Cộng đồng</Link></nav><AuthButton /></header>
    <section className="hp-hero" id="start">
      <div className="hp-orbit hp-orbit-one"/><div className="hp-orbit hp-orbit-two"/>
      <div className="hp-hero-copy"><span className="hp-kicker">ĐI ĐÂU CŨNG CÓ DỰ BÁO ĐỒNG HÀNH</span><h1>Lên kế hoạch cho chuyến đi,<br/><em>nhìn cả thời tiết dọc đường.</em></h1><p>Chọn điểm đi, điểm đến và giờ khởi hành. Wander Sky giúp bạn xem điều kiện ở từng chặng.</p></div>
      <div className="hp-search-wrap">
        <div className="hp-search-pill" role="group" aria-label="Thông tin chuyến đi">
          <button className={active === "places" ? "active" : ""} onClick={() => { setNotice(""); setActive(active === "places" ? null : "places"); }} aria-expanded={active === "places"}><span>ĐIỂM ĐI & ĐIỂM ĐẾN</span><strong>{from || "Thêm điểm đi"} <i>→</i> {to || "Thêm điểm đến"}</strong></button>
          <button className={active === "time" ? "active" : ""} onClick={() => { setNotice(""); setActive(active === "time" ? null : "time"); }} aria-expanded={active === "time"}><span>NGÀY & GIỜ KHỞI HÀNH</span><strong>{date || "Chọn ngày"} · {time}</strong></button>
          <button className={active === "transport" ? "active" : ""} onClick={() => { setNotice(""); setActive(active === "transport" ? null : "transport"); }} aria-expanded={active === "transport"}><span>PHƯƠNG TIỆN</span><strong>{TRANSPORT_LABELS[mode]}</strong></button>
          <button className="hp-submit" aria-label="Tìm lộ trình" onClick={startTrip}><span>⌕</span><b>Tìm lộ trình</b></button>
        </div>
        {active && <div className="hp-popover" key={active}>
          <button type="button" className="hp-close" aria-label="Đóng" onClick={() => setActive(null)}>×</button>
          {active === "places" ? <><h2>Bạn muốn đi đâu?</h2><p>Chọn kết quả địa điểm để chuyển chính xác sang planner.</p><div className="hp-place-grid"><PlaceInput label="Điểm đi" value={from} onChange={(v) => { setFrom(v); setOrigin(null); }} onPick={setOrigin}/><PlaceInput label="Điểm đến" value={to} onChange={(v) => { setTo(v); setDestination(null); }} onPick={setDestination}/></div></> : active === "time" ? <><h2>Chọn thời gian khởi hành</h2><p>Ngày và giờ sẽ được mang sang planner.</p><div className="hp-date-row"><label>Ngày<input type="date" min={new Date().toLocaleDateString("en-CA")} value={date} onChange={(e) => setDate(e.target.value)}/></label><label>Giờ<input type="time" value={time} onChange={(e) => setTime(e.target.value)}/></label></div></> : <><h2>Bạn sẽ đi bằng gì?</h2><p>Thời lượng tuyến đường hiển thị trong planner là ước tính.</p><div className="hp-mode-list">{modes.map((item) => <button key={item} className={mode === item ? "chosen" : ""} onClick={() => { setMode(item); setActive(null); }}><span aria-hidden="true">{item === "car" ? "▰" : item === "motorbike" ? "⌁" : item === "bike" ? "◉" : "↗"}</span>{TRANSPORT_LABELS[item]}<b>{mode === item ? "✓" : ""}</b></button>)}</div></>}
        </div>}
        {notice && <p className="hp-validation" role="alert">{notice}</p>}
      </div>
      <a className="hp-scroll" href="#journeys"><span/>Cuộn để khám phá</a>
      <svg className="hp-route-draw" viewBox="0 0 1000 140" preserveAspectRatio="none" aria-hidden="true"><path d="M-20 95 C 180 12, 250 140, 410 70 S 690 12, 790 78 S 940 140, 1020 36"/></svg>
    </section>

    <section className="hp-section hp-journeys" id="journeys"><div className="hp-section-heading"><div><span className="hp-kicker">MỘT HÀNH TRÌNH MỞ RA Ý TƯỞNG</span><h2>Chuyến đi mẫu, cảm hứng thật.</h2><p>Khám phá tuyến đường cộng đồng đã chia sẻ, rồi dùng làm điểm bắt đầu.</p></div><Link className="hp-text-link" href="/community">Khám phá cộng đồng <span>↗</span></Link></div><div className="hp-route-cards">{routes.map((route, i) => <Link className={`hp-route-card route-${i + 1}`} href="/community" key={route.title}><div className="hp-art"><span className="hp-art-sun">☼</span><span className="hp-art-route">{route.icon}</span><span className="hp-art-stop stop-a"/><span className="hp-art-stop stop-b"/><span className="hp-art-index">0{i + 1}</span></div><div className="hp-card-content"><span>{route.tag}</span><h3>{route.title}</h3><p>{route.from} <b>→</b> {route.to}</p><small>Xem tuyến trong cộng đồng <b>↗</b></small></div></Link>)}</div></section>

    <section className="hp-story"><div className="hp-story-copy"><span className="hp-kicker">THỜI TIẾT ĐI CÙNG HÀNH TRÌNH</span><h2>Mỗi điểm dừng,<br/>đúng lúc bạn đến.</h2><p>Planner ước tính thời gian di chuyển và gắn dự báo vào từng điểm dừng để bạn điều chỉnh kế hoạch.</p><ol><li><span>01</span><div><b>Chọn tuyến đường</b><small>Thêm và sắp xếp các điểm dừng.</small></div></li><li><span>02</span><div><b>Xem dự báo theo ETA</b><small>Biết điều kiện thời tiết dự kiến tại mỗi chặng.</small></div></li><li><span>03</span><div><b>Điều chỉnh lịch trình</b><small>Đổi giờ hoặc chọn điểm dừng phù hợp hơn.</small></div></li></ol><Link className="hp-outline-link" href="/planner">Xem planner <span>↗</span></Link></div><div className="hp-weather-visual" aria-label="Minh họa tuyến đường và các điểm dừng"><div className="hp-weather-label">MINH HỌA GIAO DIỆN · KHÔNG PHẢI DỰ BÁO LIVE</div><div className="hp-map-grid"><svg viewBox="0 0 540 400" aria-hidden="true"><path className="map-road" d="M42 305 C110 260 100 192 185 205 S280 285 320 205 S415 130 496 86"/><path className="map-road-dash" d="M42 305 C110 260 100 192 185 205 S280 285 320 205 S415 130 496 86"/></svg><span className="hp-map-pin pin-1">A</span><span className="hp-map-pin pin-2">B</span><span className="hp-map-pin pin-3">C</span><div className="hp-weather-card card-top"><span>ĐIỂM DỪNG 02</span><strong>☁️ <b>24°</b></strong><small>Dự báo gắn theo giờ đến</small></div><div className="hp-weather-card card-bottom"><span>CHẶNG TIẾP THEO</span><strong>◷ <b>~ 1 giờ 20 phút</b></strong><small>Thời lượng chỉ là ước tính</small></div></div></div></section>

    <section className="hp-explore"><div className="hp-explore-top"><span className="hp-kicker">ĐƯỜNG RẼ CỦA CHUYẾN ĐI</span><h2>Đi theo điều bạn thích.</h2><p>Mở cộng đồng để tìm hành trình và chủ đề thực tế do mọi người chia sẻ.</p></div><div className="hp-explore-links"><Link href="/community">☼ <span>Cuối tuần</span><b>↗</b></Link><Link href="/community">♨ <span>Ẩm thực</span><b>↗</b></Link><Link href="/community">⌂ <span>Cà phê</span><b>↗</b></Link><Link href="/community">⌁ <span>Đi xe máy</span><b>↗</b></Link></div><Link className="hp-weather-teaser" href="/"><span className="hp-weather-teaser-icon">☀</span><span><small>THỜI TIẾT HÔM NAY</small><strong>Xem thời tiết tại điểm bạn quan tâm</strong></span><b>Tra cứu thời tiết <i>↗</i></b></Link></section>
    <section className="hp-end"><span className="hp-kicker">ĐIỂM ĐẾN ĐANG CHỜ</span><h2>Sẵn sàng mở bản đồ?</h2><p>Chọn những nơi bạn muốn ghé qua và bắt đầu sắp xếp hành trình.</p><button onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); setActive("places"); }}>Bắt đầu lập lộ trình <span>↗</span></button><Link href="/">Trở về trang thời tiết hiện tại</Link></section>
    <footer className="hp-footer"><Link href="/" className="hp-brand"><span className="hp-brand-mark">✳</span>Wander Sky</Link><span>Home redesign preview · Bản xem trước</span><div><Link href="/planner">Planner</Link><Link href="/community">Cộng đồng</Link></div></footer>
  </main>;
}

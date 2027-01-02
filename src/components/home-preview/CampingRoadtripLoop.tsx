"use client";

import { memo, useId } from "react";

type CampingRoadtripLoopProps = {
  isActive?: boolean;
};

/**
 * Lightweight pure SVG/CSS 2D camping roadtrip background loop for /home-preview CTA.
 * Sequence (28s seamless): Coast -> Mountains -> Sunset -> Starry Night -> Coast,
 * with a giant foreground tree wiping across the frame at each scene transition.
 */
export const CampingRoadtripLoop = memo(function CampingRoadtripLoop({
  isActive = false,
}: CampingRoadtripLoopProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `hp-rt-${uid}-${name}`;

  const treeTile = (suffix: string) => (
    <svg
      key={suffix}
      className="hp-rt-trees-tile"
      viewBox="0 0 1200 130"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      {/* Left cluster */}
      <g className="hp-rt-tree-back" opacity="0.58">
        <path d="M58 130V90h10v40z" fill="#0d1e28" />
        <path d="M63 38 40 76h12L34 102h58L74 76h12z" fill="#14323c" />
        <path d="M168 130V98h8v32z" fill="#0d1e28" />
        <path d="M172 52 152 84h10l-14 22h48l-14-22h10z" fill="#163740" />
        <path d="M520 130V94h9v36z" fill="#0d1e28" />
        <path d="M524.5 44 503 79h11l-16 24h53l-16-24h11z" fill="#132e38" />
        <path d="M742 130V96h8v34z" fill="#0d1e28" />
        <path d="M746 48 725 82h11l-14 22h48l-14-22h11z" fill="#15353e" />
        <path d="M1082 130V92h9v38z" fill="#0d1e28" />
        <path d="M1086.5 42 1064 78h11l-15 24h53l-15-24h11z" fill="#14323c" />
      </g>
      {/* Closer varied pines & rounded trees */}
      <g>
        <path d="M112 130V86h10v44z" fill="#0b1822" />
        <path d="M117 24 91 66h14L84 96h66l-21-30h14z" fill="#0f2832" />
        <path d="M117 24 104 66h13z" fill="#193f4c" opacity="0.55" />

        {/* Broad leafy tree */}
        <path d="M274 130V88h12v42z" fill="#0b1822" />
        <circle cx="280" cy="70" r="24" fill="#123039" />
        <circle cx="261" cy="78" r="17" fill="#0f2931" />
        <circle cx="299" cy="79" r="16" fill="#173a43" />

        {/* Secondary slim pine */}
        <path d="M402 130V96h8v34z" fill="#0b1822" />
        <path d="M406 46 388 78h9l-13 24h44l-13-24h9z" fill="#0f2630" />

        {/* Right-side grove */}
        <path d="M892 130V86h10v44z" fill="#0b1822" />
        <path d="M897 28 872 68h13l-19 28h62l-19-28h13z" fill="#102933" />
        <path d="M897 28 885 68h12z" fill="#1b4350" opacity="0.5" />

        <path d="M988 130V92h11v38z" fill="#0b1822" />
        <circle cx="993" cy="76" r="21" fill="#123039" />
        <circle cx="977" cy="82" r="14" fill="#0e262e" />
        <circle cx="1009" cy="83" r="13" fill="#183d47" />

        <path d="M1148 130V98h7v32z" fill="#0b1822" />
        <path d="M1151.5 54 1134 86h9l-12 20h41l-12-20h9z" fill="#0f2731" />
      </g>
    </svg>
  );

  return (
    <div
      className="hp-roadtrip"
      data-active={isActive ? "true" : "false"}
      aria-hidden="true"
    >
      {/* 4 seamless scenes: Coast -> Mountains -> Sunset -> Starry Night -> Coast */}
      <div className="hp-rt-scenes">
        {/* SCENE 1: COAST */}
        <div className="hp-rt-scene hp-rt-scene-coast" data-scene="coast">
          <svg
            className="hp-rt-scene-svg"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={id("coast-sky")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0f274d" />
                <stop offset="48%" stopColor="#1e5c82" />
                <stop offset="82%" stopColor="#58a3b4" />
                <stop offset="100%" stopColor="#c5ddd5" />
              </linearGradient>
              <radialGradient id={id("coast-sun-glow")} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fff2c2" stopOpacity="0.9" />
                <stop offset="45%" stopColor="#ffd28a" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#ffd28a" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={id("coast-sea")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1f7b96" />
                <stop offset="48%" stopColor="#104e6b" />
                <stop offset="100%" stopColor="#0a293f" />
              </linearGradient>
            </defs>

            <rect width="1200" height="380" fill={`url(#${id("coast-sky")})`} />

            {/* Morning coastal sun */}
            <circle cx="968" cy="148" r="96" fill={`url(#${id("coast-sun-glow")})`} />
            <circle cx="968" cy="148" r="34" fill="#fff1bd" opacity="0.95" />

            {/* Distant birds */}
            <g className="hp-rt-detail-secondary" fill="none" stroke="#dceff4" strokeWidth="2" strokeLinecap="round" opacity="0.48">
              <path d="M842 110q7-7 14 0q7-7 14 0" />
              <path d="M876 94q5-5 10 0q5-5 10 0" />
            </g>

            {/* Distant headland & tiny lighthouse */}
            <path d="M0 248 Q125 184 265 216 Q355 236 420 250 L0 250 Z" fill="#174863" />
            <path d="M180 202h8l3-32h-14z" fill="#e9f1f4" opacity="0.85" />
            <path d="M175 170h18l-9-8z" fill="#d96a56" />
            <circle cx="184" cy="175" r="2.5" fill="#fff2b2" />
            <path d="M770 250 Q870 220 960 232 Q1080 212 1200 226 L1200 250 Z" fill="#1b5470" opacity="0.72" />

            {/* Ocean surface */}
            <rect y="246" width="1200" height="134" fill={`url(#${id("coast-sea")})`} />
            {/* Sun shimmer on water */}
            <g fill="#ffe9a8" opacity="0.28">
              <rect x="920" y="256" width="96" height="3.5" rx="2" />
              <rect x="902" y="268" width="128" height="3.5" rx="2" />
              <rect x="928" y="281" width="76" height="3" rx="1.5" />
              <rect x="912" y="294" width="108" height="2.5" rx="1.2" />
            </g>

            {/* Sandy/coastal verge ridge behind trees */}
            <path d="M0 326 Q240 306 540 320 T1200 316 L1200 380 L0 380 Z" fill="#173847" />
          </svg>
          {/* Separate root SVG layers so Chromium composites transforms on GPU with 0 layout */}
          <svg
            className="hp-rt-layer-svg hp-rt-clouds hp-rt-detail-secondary"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <g fill="#e9f6f8" opacity="0.22">
              <path d="M120 82h110a18 18 0 0 0 0-36 26 26 0 0 0-48-10 20 20 0 0 0-36 8 19 19 0 0 0-26 38Z" />
              <path d="M620 68h92a15 15 0 0 0 0-30 22 22 0 0 0-40-8 16 16 0 0 0-30 6 16 16 0 0 0-22 32Z" />
              <path d="M900 108h86a14 14 0 0 0 0-28 20 20 0 0 0-36-7 15 15 0 0 0-28 6 15 15 0 0 0-22 29Z" />
            </g>
          </svg>
          <svg
            className="hp-rt-layer-svg hp-rt-waves"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <g fill="none" stroke="#9be0ec" strokeWidth="2.4" strokeLinecap="round" opacity="0.42">
              <path d="M20 272q36-7 72 0t72 0t72 0" />
              <path d="M350 286q40-7 80 0t80 0t80 0" />
              <path d="M700 270q38-6 76 0t76 0" />
              <path d="M140 310q46-7 92 0t92 0" />
              <path d="M540 308q44-7 88 0t88 0" />
              <path d="M980 302q40-6 80 0t80 0" />
            </g>
          </svg>
        </div>

        {/* SCENE 2: MOUNTAINS */}
        <div className="hp-rt-scene hp-rt-scene-mountains" data-scene="mountains">
          <svg
            className="hp-rt-scene-svg"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={id("mtn-sky")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#122444" />
                <stop offset="52%" stopColor="#2e4f73" />
                <stop offset="86%" stopColor="#7ca1b8" />
                <stop offset="100%" stopColor="#c7dbe3" />
              </linearGradient>
              <linearGradient id={id("mtn-far")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3c607f" />
                <stop offset="100%" stopColor="#203952" />
              </linearGradient>
              <linearGradient id={id("mtn-mid")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#244257" />
                <stop offset="100%" stopColor="#102536" />
              </linearGradient>
              <linearGradient id={id("mtn-mist")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#d8ebef" stopOpacity="0" />
                <stop offset="55%" stopColor="#d8ebef" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#d8ebef" stopOpacity="0" />
              </linearGradient>
            </defs>

            <rect width="1200" height="380" fill={`url(#${id("mtn-sky")})`} />

            {/* Distant jagged peaks */}
            <path
              d="M0 296 L112 162 L214 238 L342 126 L472 246 L596 144 L732 236 L878 112 L1018 228 L1124 148 L1200 222 L1200 380 L0 380 Z"
              fill={`url(#${id("mtn-far")})`}
            />
            {/* Crisp snow caps */}
            <g fill="#e4eff4" opacity="0.82">
              <path d="M112 162 L76 205 L100 198 L112 211 L126 197 L144 203 Z" />
              <path d="M342 126 L296 180 L326 171 L344 188 L362 170 L392 184 Z" />
              <path d="M596 144 L556 192 L582 184 L598 197 L618 182 L638 188 Z" />
              <path d="M878 112 L826 174 L860 163 L882 182 L904 162 L934 172 Z" />
              <path d="M1124 148 L1088 188 L1110 182 L1126 196 L1144 180 L1164 188 Z" />
            </g>

            {/* Soft valley mist */}
            <rect y="206" width="1200" height="90" fill={`url(#${id("mtn-mist")})`} />

            {/* Closer alpine slopes */}
            <path
              d="M0 286 L156 218 L314 274 L468 232 L632 288 L792 224 L952 276 L1098 214 L1200 264 L1200 380 L0 380 Z"
              fill={`url(#${id("mtn-mid")})`}
            />

            {/* Foothill dark ridge behind trees */}
            <path d="M0 318 Q260 288 580 316 T1200 306 L1200 380 L0 380 Z" fill="#0d2230" />
          </svg>
          <svg
            className="hp-rt-layer-svg hp-rt-clouds hp-rt-detail-secondary"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <g fill="#e5f2f7" opacity="0.2">
              <path d="M220 76h104a16 16 0 0 0 0-32 23 23 0 0 0-42-8 17 17 0 0 0-32 6 17 17 0 0 0-30 34Z" />
              <path d="M760 88h118a17 17 0 0 0 0-34 24 24 0 0 0-44-9 18 18 0 0 0-36 7 18 18 0 0 0-38 36Z" />
            </g>
          </svg>
        </div>

        {/* SCENE 3: SUNSET */}
        <div className="hp-rt-scene hp-rt-scene-sunset" data-scene="sunset">
          <svg
            className="hp-rt-scene-svg"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={id("sun-sky")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1c1540" />
                <stop offset="36%" stopColor="#58285b" />
                <stop offset="68%" stopColor="#c95b53" />
                <stop offset="92%" stopColor="#f39d5b" />
                <stop offset="100%" stopColor="#ffd28a" />
              </linearGradient>
              <radialGradient id={id("sunset-glow")} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fff1c4" stopOpacity="0.96" />
                <stop offset="38%" stopColor="#ffaf5c" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#e85d52" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={id("sun-hill-far")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5f2a4c" />
                <stop offset="100%" stopColor="#2c1733" />
              </linearGradient>
            </defs>

            <rect width="1200" height="380" fill={`url(#${id("sun-sky")})`} />

            {/* Setting sun glowing right side */}
            <circle cx="944" cy="242" r="142" fill={`url(#${id("sunset-glow")})`} />
            <circle cx="944" cy="242" r="52" fill="#ffe6a3" opacity="0.96" />
            <circle cx="944" cy="242" r="46" fill="#ffbe68" opacity="0.45" />

            {/* Layered rolling dusk hills */}
            <path
              d="M0 258 Q180 198 372 248 T756 236 Q936 218 1086 244 L1200 228 L1200 380 L0 380 Z"
              fill={`url(#${id("sun-hill-far")})`}
            />
            <path
              d="M0 292 Q220 242 468 286 T960 272 Q1098 258 1200 284 L1200 380 L0 380 Z"
              fill="#2a162d"
            />
            <path
              d="M0 322 Q290 296 620 318 T1200 308 L1200 380 L0 380 Z"
              fill="#191023"
            />
          </svg>
          <svg
            className="hp-rt-layer-svg hp-rt-clouds hp-rt-detail-secondary"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <g fill="#ffb87d" opacity="0.28">
              <rect x="86" y="138" width="184" height="11" rx="5.5" />
              <rect x="130" y="160" width="110" height="8" rx="4" opacity="0.72" />
              <rect x="740" y="122" width="210" height="12" rx="6" />
              <rect x="820" y="146" width="144" height="8" rx="4" opacity="0.78" />
            </g>
          </svg>
        </div>

        {/* SCENE 4: STARRY NIGHT */}
        <div className="hp-rt-scene hp-rt-scene-night" data-scene="night">
          <svg
            className="hp-rt-scene-svg"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={id("night-sky")} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#04071a" />
                <stop offset="56%" stopColor="#0c1842" />
                <stop offset="100%" stopColor="#1b2f63" />
              </linearGradient>
              <radialGradient id={id("moon-glow")} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#dce9ff" stopOpacity="0.46" />
                <stop offset="50%" stopColor="#8fb4ff" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#8fb4ff" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={id("tent-glow")} cx="50%" cy="62%" r="50%">
                <stop offset="0%" stopColor="#ffcf75" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#ff9b42" stopOpacity="0" />
              </radialGradient>
            </defs>

            <rect width="1200" height="380" fill={`url(#${id("night-sky")})`} />

            {/* Starfield group A */}
            <g className="hp-rt-stars hp-rt-stars-a" fill="#f5f8ff">
              <circle cx="76" cy="54" r="2" />
              <circle cx="152" cy="118" r="1.4" />
              <circle cx="218" cy="42" r="1.8" />
              <circle cx="294" cy="96" r="1.3" />
              <circle cx="386" cy="36" r="2.1" />
              <circle cx="484" cy="72" r="1.5" />
              <circle cx="578" cy="44" r="1.7" />
              <circle cx="672" cy="84" r="1.3" />
              <circle cx="764" cy="48" r="2" />
              <circle cx="848" cy="108" r="1.5" />
              <circle cx="1048" cy="64" r="1.9" />
              <circle cx="1126" cy="128" r="1.5" />
              <circle cx="1084" cy="176" r="1.2" />
              <circle cx="116" cy="168" r="1.3" />
            </g>

            {/* Starfield group B (reduced on mobile) */}
            <g className="hp-rt-stars hp-rt-stars-b hp-rt-detail-secondary" fill="#b7d5ff">
              <circle cx="44" cy="112" r="1.2" />
              <circle cx="122" cy="82" r="1.5" />
              <circle cx="192" cy="154" r="1.2" />
              <circle cx="258" cy="68" r="1.6" />
              <circle cx="338" cy="144" r="1.1" />
              <circle cx="436" cy="112" r="1.4" />
              <circle cx="528" cy="32" r="1.3" />
              <circle cx="624" cy="126" r="1.2" />
              <circle cx="712" cy="34" r="1.6" />
              <circle cx="806" cy="152" r="1.2" />
              <circle cx="892" cy="58" r="1.5" />
              <circle cx="1014" cy="156" r="1.3" />
              <circle cx="1148" cy="52" r="1.8" />
              <circle cx="1168" cy="178" r="1.2" />
            </g>

            {/* Crescent moon (single path, no SVG mask buffer) */}
            <circle cx="952" cy="108" r="78" fill={`url(#${id("moon-glow")})`} />
            <path
              d="M 976.73 116.35 A 28 28 0 1 1 945.84 80.31 A 24 24 0 0 0 976.73 116.35 Z"
              fill="#f1f5ff"
            />

            {/* Distant midnight ridge */}
            <path
              d="M0 278 Q170 218 358 264 T742 252 Q926 226 1094 260 L1200 246 L1200 380 L0 380 Z"
              fill="#0c1738"
            />
            <path
              d="M0 306 Q240 272 520 296 T1040 282 Q1125 276 1200 288 L1200 380 L0 380 Z"
              fill="#081026"
            />

            {/* Distant glowing campsite tent & campfire on the right hillside */}
            <g className="hp-rt-detail-secondary">
              <circle cx="1008" cy="276" r="34" fill={`url(#${id("tent-glow")})`} />
              <path d="M986 286 1004 262 1022 286 Z" fill="#f5b45d" opacity="0.92" />
              <path d="M1004 262 1012 286 1022 286 Z" fill="#cc7d33" opacity="0.88" />
              <circle cx="1032" cy="283" r="3" fill="#ff9e43" />
              <circle cx="1032" cy="282" r="1.5" fill="#fff1b8" />
            </g>

            {/* Dark foreground hill */}
            <path d="M0 326 Q320 304 660 322 T1200 314 L1200 380 L0 380 Z" fill="#060c1d" />
          </svg>
          {/* Separate root SVG layer for compositor-only shooting star transform */}
          <svg
            className="hp-rt-layer-svg hp-rt-shooting-star hp-rt-detail-secondary"
            viewBox="0 0 1200 380"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            <line
              x1="440"
              y1="44"
              x2="510"
              y2="76"
              stroke="#eef5ff"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* Passing midground trees parallax strip */}
      <div className="hp-rt-trees">
        <div className="hp-rt-trees-track">
          {treeTile("a")}
          {treeTile("b")}
        </div>
      </div>

      {/* Road strip & seamlessly scrolling dashed lane lines */}
      <div className="hp-rt-road">
        <div className="hp-rt-road-verge" />
        <div className="hp-rt-road-dashes" />
      </div>

      {/* Small camper / 4x4 with camping gear strapped on the roof (split into root SVG layers for 0-layout GPU transforms) */}
      <div className="hp-rt-camper">
        <svg
          className="hp-rt-camper-svg"
          viewBox="0 0 164 68"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={id("headlight")} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ffeeb5" stopOpacity="0.82" />
              <stop offset="55%" stopColor="#ffd77d" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#ffd77d" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon
            className="hp-rt-headlight"
            points="116,40 164,29 164,58 116,49"
            fill={`url(#${id("headlight")})`}
          />
          <ellipse cx="66" cy="61" rx="46" ry="3.5" fill="#030712" opacity="0.52" />
        </svg>

        <svg
          className="hp-rt-camper-layer hp-rt-exhaust hp-rt-detail-secondary"
          viewBox="0 0 164 68"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="8" cy="52" r="3.2" fill="#dbe9f4" opacity="0.34" />
          <circle cx="2" cy="48" r="2.2" fill="#dbe9f4" opacity="0.22" />
        </svg>

        <svg
          className="hp-rt-camper-layer hp-rt-camper-body"
          viewBox="0 0 164 68"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M32 19h52M38 19v5M78 19v5M58 19v5"
            stroke="#1b2638"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <rect x="33" y="10" width="32" height="9" rx="2.5" fill="#526b5c" />
          <path d="M40 10v9M58 10v9" stroke="#223029" strokeWidth="1.8" />
          <rect x="68" y="11" width="15" height="8" rx="3.5" fill="#e07a5f" />
          <path d="M72 11v8M79 11v8" stroke="#612c24" strokeWidth="1.4" />
          <rect x="30" y="17.5" width="54" height="2.4" rx="1.2" fill="#e8ddc8" opacity="0.9" />
          <rect x="16" y="34" width="7" height="16" rx="2.5" fill="#182230" />
          <rect x="17.5" y="37" width="3.5" height="10" rx="1" fill="#314155" />
          <path
            d="M22 50V26a4 4 0 0 1 4-4h58a4 4 0 0 1 3.6 2.2L94 36l17 3.2a4.5 4.5 0 0 1 3.6 4.4V50Z"
            fill="#f1ece0"
          />
          <path d="M22 41h92.6v9H22Z" fill="#2f6670" />
          <rect x="22" y="39" width="92.6" height="2.4" fill="#e07a5f" />
          <path
            d="M29 26h20v11H29zM53 26h18v11H53zM75 26h9l4.8 11H75z"
            fill="#19283e"
          />
          <path
            className="hp-rt-cabin-glow"
            d="M29 26h20v11H29zM53 26h18v11H53z"
            fill="#f8c56b"
          />
          <path
            d="M34 26l-4 11M59 26l-4 11M79 26l-3 11"
            stroke="#c9e2f2"
            strokeWidth="1.5"
            opacity="0.28"
          />
          <rect x="112" y="45" width="6" height="5" rx="1.5" fill="#182230" />
          <rect x="111.5" y="40.5" width="3.2" height="4.2" rx="1" fill="#fff4c4" />
          <rect x="21.5" y="41.5" width="2.5" height="5" rx="1" fill="#eb5f5f" />
          <path d="M29 50a11 11 0 0 1 22 0Z" fill="#0d1626" />
          <path d="M84 50a11 11 0 0 1 22 0Z" fill="#0d1626" />
        </svg>

        <svg
          className="hp-rt-wheel hp-rt-wheel-rear"
          viewBox="0 0 20 20"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="10" cy="10" r="9" fill="#141c2b" />
          <circle cx="10" cy="10" r="4.6" fill="#cbd7e6" />
          <path d="M10 5.4v9.2M5.4 10h9.2" stroke="#475569" strokeWidth="1.4" />
        </svg>
        <svg
          className="hp-rt-wheel hp-rt-wheel-front"
          viewBox="0 0 20 20"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="10" cy="10" r="9" fill="#141c2b" />
          <circle cx="10" cy="10" r="4.6" fill="#cbd7e6" />
          <path d="M10 5.4v9.2M5.4 10h9.2" stroke="#475569" strokeWidth="1.4" />
        </svg>
      </div>

      {/* Giant foreground tree wipe moving right -> left on every scene change */}
      <div className="hp-rt-wipe">
        {/* Leading stylized giant pine tree flank */}
        <svg
          className="hp-rt-wipe-edge hp-rt-wipe-edge-left"
          viewBox="0 0 240 400"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {/* Massive silhouette pine boughs jutting left into incoming wipe */}
          <path
            d="M240 0 L108 0 L146 38 L78 58 L138 96 L48 124 L126 164 L22 198 L112 232 L14 274 L118 308 L42 344 L158 370 L158 400 L240 400 Z"
            fill="#071620"
          />
          <path
            d="M240 0 L132 0 L166 44 L112 72 L162 110 L86 146 L148 182 L68 218 L140 250 L58 290 L142 322 L84 358 L174 378 L174 400 L240 400 Z"
            fill="#0c2330"
            opacity="0.72"
          />
        </svg>

        {/* Solid evergreen core guarantees seamless, leak-free swap across any viewport width */}
        <div className="hp-rt-wipe-core">
          <svg
            className="hp-rt-wipe-trunk"
            viewBox="0 0 400 400"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            focusable="false"
          >
            {/* Towering giant tree trunk centered inside the wipe */}
            <path d="M160 0h80l18 400H142Z" fill="#0d1d24" />
            <path d="M174 0h16l4 400h-28Z" fill="#17323b" opacity="0.58" />
            <path d="M226 0h8l10 400h-12Z" fill="#040c12" opacity="0.75" />
            {/* Layered canopy shadows wrapping trunk */}
            <path
              d="M0 0h400v120L320 92l24-38-86-18-58 42-58-42-86 18 24 38L0 120Z"
              fill="#0a1f2b"
              opacity="0.88"
            />
            <path d="M160 156 80 126l14 48zM240 184 328 152l-18 52z" fill="#091a24" opacity="0.85" />
          </svg>
        </div>

        {/* Trailing giant pine boughs clearing to reveal the new scene */}
        <svg
          className="hp-rt-wipe-edge hp-rt-wipe-edge-right"
          viewBox="0 0 240 400"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M0 0 L132 0 L94 38 L162 58 L102 96 L192 124 L114 164 L218 198 L128 232 L226 274 L122 308 L198 344 L82 370 L82 400 L0 400 Z"
            fill="#071620"
          />
          <path
            d="M0 0 L108 0 L74 44 L128 72 L78 110 L154 146 L92 182 L172 218 L100 250 L182 290 L98 322 L156 358 L66 378 L66 400 L0 400 Z"
            fill="#0e2a38"
            opacity="0.58"
          />
        </svg>
      </div>
    </div>
  );
});

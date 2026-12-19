export type WeatherEffectType =
  | "sunny"
  | "partly-cloudy"
  | "overcast"
  | "fog"
  | "drizzle"
  | "rain"
  | "storm"
  | "snow";

const WEATHER_EFFECT_MAP: Record<number, WeatherEffectType> = {
  0: "sunny",
  1: "partly-cloudy",
  2: "partly-cloudy",
  3: "overcast",
  45: "fog",
  48: "fog",
  51: "drizzle",
  53: "drizzle",
  55: "drizzle",
  56: "drizzle",
  57: "drizzle",
  61: "rain",
  63: "rain",
  65: "rain",
  66: "rain",
  67: "rain",
  71: "snow",
  73: "snow",
  75: "snow",
  77: "snow",
  80: "rain",
  81: "rain",
  82: "rain",
  85: "snow",
  86: "snow",
  95: "storm",
  96: "storm",
  99: "storm",
};

export function getWeatherEffectType(weatherCode: number): WeatherEffectType {
  return WEATHER_EFFECT_MAP[weatherCode] ?? "sunny";
}

export function isNightTime(timeString?: string): boolean {
  if (!timeString) return false;
  const hour = new Date(timeString).getHours();
  if (Number.isNaN(hour)) return false;
  return hour < 6 || hour >= 18;
}

interface CloudPuffOffset {
  dx: number;
  dy: number;
  r: number;
}

interface CloudCluster {
  x: number;
  yRatio: number;
  scale: number;
  speed: number;
  topAlpha: number;
  bottomAlpha: number;
  rimAlpha: number;
  puffs: CloudPuffOffset[];
}

interface PrecipDrop {
  x: number;
  y: number;
  length: number;
  vx: number;
  vy: number;
  alpha: number;
  width: number;
}

interface SnowFlake {
  baseX: number;
  y: number;
  radius: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  near: boolean;
}

interface DustOrStar {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  speed: number;
  fourPoint: boolean;
}

interface SunRay {
  angle: number;
  spread: number;
  lengthFactor: number;
  alpha: number;
  phase: number;
}

interface FogWave {
  yRatio: number;
  amplitude: number;
  wavelength: number;
  speed: number;
  phase: number;
  thickness: number;
  alpha: number;
}

interface LightningBolt {
  main: Array<[number, number]>;
  branch: Array<[number, number]>;
}

const CLOUD_SHAPES: CloudPuffOffset[][] = [
  [
    { dx: -44, dy: 8, r: 24 },
    { dx: -18, dy: -8, r: 32 },
    { dx: 14, dy: -12, r: 34 },
    { dx: 44, dy: 4, r: 25 },
    { dx: 2, dy: 10, r: 28 },
  ],
  [
    { dx: -38, dy: 10, r: 22 },
    { dx: -10, dy: -10, r: 34 },
    { dx: 22, dy: -4, r: 28 },
    { dx: 46, dy: 10, r: 20 },
  ],
];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function createCloudClusters(
  count: number,
  width: number,
  opts: {
    scale: [number, number];
    speed: [number, number];
    yRatio: [number, number];
    topAlpha: [number, number];
    bottomAlpha: [number, number];
    rimAlpha: number;
  }
): CloudCluster[] {
  return Array.from({ length: count }, (_, i) => ({
    x: rand(-100, Math.max(width, 400) + 100),
    yRatio: rand(opts.yRatio[0], opts.yRatio[1]),
    scale: rand(opts.scale[0], opts.scale[1]),
    speed: rand(opts.speed[0], opts.speed[1]),
    topAlpha: rand(opts.topAlpha[0], opts.topAlpha[1]),
    bottomAlpha: rand(opts.bottomAlpha[0], opts.bottomAlpha[1]),
    rimAlpha: opts.rimAlpha,
    puffs: CLOUD_SHAPES[i % CLOUD_SHAPES.length]!,
  }));
}

function createRainDrops(
  count: number,
  width: number,
  height: number,
  opts: {
    len: [number, number];
    vy: [number, number];
    slope: number;
    alpha: [number, number];
    lineWidth: number;
  }
): PrecipDrop[] {
  const w = Math.max(width, 320);
  const h = Math.max(height, 220);
  return Array.from({ length: count }, () => {
    const vy = rand(opts.vy[0], opts.vy[1]);
    return {
      x: rand(-60, w + 60),
      y: rand(-40, h),
      length: rand(opts.len[0], opts.len[1]),
      vx: vy * opts.slope,
      vy,
      alpha: rand(opts.alpha[0], opts.alpha[1]),
      width: opts.lineWidth,
    };
  });
}

function createLightningBolt(width: number, height: number): LightningBolt {
  const startX = rand(width * 0.35, width * 0.85);
  const segments = 6;
  const maxY = height * rand(0.62, 0.88);
  const main: Array<[number, number]> = [[startX, 0]];
  let cx = startX;
  let cy = 0;

  for (let i = 1; i <= segments; i++) {
    cx += rand(-24, 24);
    cy = (maxY / segments) * i;
    main.push([cx, cy]);
  }

  const branchOrigin = main[2] ?? main[1]!;
  const branch: Array<[number, number]> = [branchOrigin];
  let bx = branchOrigin[0];
  let by = branchOrigin[1];
  const dir = Math.random() > 0.5 ? 1 : -1;
  for (let i = 0; i < 3; i++) {
    bx += dir * rand(10, 22);
    by += rand(14, 24);
    branch.push([bx, by]);
  }

  return { main, branch };
}

function drawSunGlowAndRays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rays: SunRay[],
  elapsed: number,
  glowIntensity: number
) {
  const cx = width * 0.88;
  const cy = height * 0.12;
  const maxR = Math.max(width, height) * 0.72;

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR);
  grad.addColorStop(0, `rgba(255, 224, 140, ${glowIntensity})`);
  grad.addColorStop(0.35, `rgba(255, 174, 82, ${glowIntensity * 0.42})`);
  grad.addColorStop(1, "rgba(255, 174, 82, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  for (const ray of rays) {
    const len = Math.max(width, height) * ray.lengthFactor;
    const pulse = 0.78 + 0.22 * Math.sin(elapsed * 0.9 + ray.phase);
    const ex = cx + Math.cos(ray.angle) * len;
    const ey = cy + Math.sin(ray.angle) * len;

    const rayGrad = ctx.createLinearGradient(cx, cy, ex, ey);
    rayGrad.addColorStop(0, `rgba(255, 232, 165, ${ray.alpha * pulse})`);
    rayGrad.addColorStop(0.55, `rgba(255, 214, 130, ${ray.alpha * 0.35 * pulse})`);
    rayGrad.addColorStop(1, "rgba(255, 214, 130, 0)");

    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(ray.angle - ray.spread) * len,
      cy + Math.sin(ray.angle - ray.spread) * len
    );
    ctx.lineTo(
      cx + Math.cos(ray.angle + ray.spread) * len,
      cy + Math.sin(ray.angle + ray.spread) * len
    );
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number
) {
  const inner = radius * 0.28;
  ctx.fillStyle = `rgba(240, 248, 255, ${alpha})`;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + inner, y - inner);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x + inner, y + inner);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - inner, y + inner);
  ctx.lineTo(x - radius, y);
  ctx.lineTo(x - inner, y - inner);
  ctx.closePath();
  ctx.fill();
}

function drawCloudClusters(
  ctx: CanvasRenderingContext2D,
  clusters: CloudCluster[],
  width: number,
  height: number,
  dt: number
) {
  for (const c of clusters) {
    c.x += c.speed * dt;
    const halfSpan = 80 * c.scale;
    if (c.x - halfSpan > width + 30) {
      c.x = -halfSpan - 30;
    }

    const baseY = c.yRatio * height;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of c.puffs) {
      const py = baseY + p.dy * c.scale;
      const pr = p.r * c.scale;
      if (py - pr < minY) minY = py - pr;
      if (py + pr > maxY) maxY = py + pr;
    }

    const grad = ctx.createLinearGradient(0, minY, 0, maxY);
    grad.addColorStop(0, `rgba(255, 255, 255, ${c.topAlpha})`);
    grad.addColorStop(1, `rgba(180, 200, 230, ${c.bottomAlpha})`);

    ctx.save();
    ctx.beginPath();
    for (const p of c.puffs) {
      const px = c.x + p.dx * c.scale;
      const py = baseY + p.dy * c.scale;
      const pr = p.r * c.scale;
      ctx.moveTo(px + pr, py);
      ctx.arc(px, py, pr, 0, Math.PI * 2);
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle crisp top rim highlight along the upper cloud domes
    ctx.strokeStyle = `rgba(255, 255, 255, ${c.rimAlpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of c.puffs) {
      if (p.dy <= 0) {
        const px = c.x + p.dx * c.scale;
        const py = baseY + p.dy * c.scale;
        const pr = p.r * c.scale;
        ctx.moveTo(px - pr * 0.72, py - pr * 0.68);
        ctx.arc(px, py, pr, Math.PI * 1.18, Math.PI * 1.82);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawRainLayer(
  ctx: CanvasRenderingContext2D,
  drops: PrecipDrop[],
  width: number,
  height: number,
  dt: number,
  tipColor: string
) {
  if (drops.length === 0) return;
  ctx.lineCap = "round";

  let avgAlpha = 0;
  let avgWidth = 0;
  for (const d of drops) {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.y - d.length > height || d.x < -80 || d.x > width + 80) {
      d.y = rand(-d.length - 30, -5);
      d.x = rand(-60, width + 60);
    }
    avgAlpha += d.alpha;
    avgWidth += d.width;
  }
  avgAlpha /= drops.length;
  avgWidth /= drops.length;
  ctx.lineWidth = avgWidth;

  // Batch all tails into one stroke call and all tips into a second stroke call
  ctx.strokeStyle = `rgba(${tipColor}, ${(avgAlpha * 0.35).toFixed(2)})`;
  ctx.beginPath();
  for (const d of drops) {
    const norm = Math.hypot(d.vx, d.vy) || 1;
    const dx = (d.vx / norm) * d.length;
    const dy = (d.vy / norm) * d.length;
    ctx.moveTo(d.x - dx, d.y - dy);
    ctx.lineTo(d.x - dx * 0.45, d.y - dy * 0.45);
  }
  ctx.stroke();

  ctx.strokeStyle = `rgba(${tipColor}, ${avgAlpha.toFixed(2)})`;
  ctx.beginPath();
  for (const d of drops) {
    const norm = Math.hypot(d.vx, d.vy) || 1;
    const dx = (d.vx / norm) * d.length;
    const dy = (d.vy / norm) * d.length;
    ctx.moveTo(d.x - dx * 0.45, d.y - dy * 0.45);
    ctx.lineTo(d.x, d.y);
  }
  ctx.stroke();
}

function drawLightning(
  ctx: CanvasRenderingContext2D,
  bolt: LightningBolt,
  alpha: number
) {
  const strokePath = (points: Array<[number, number]>, width: number) => {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0]![0], points[0]![1]);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i]![0], points[i]![1]);
    }
    ctx.lineWidth = width;
    ctx.stroke();
  };

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = `rgba(230, 244, 255, ${alpha})`;
  ctx.shadowColor = `rgba(147, 197, 253, ${alpha})`;
  ctx.shadowBlur = 12;

  strokePath(bolt.main, 2.2);
  strokePath(bolt.branch, 1.2);
  ctx.restore();
}

/**
 * Starts a crisp High-DPI 2D canvas weather effect synced to the given WMO weather code.
 * Returns a cleanup function that stops the animation loop and ResizeObserver.
 */
export function startWeatherCanvas(
  canvas: HTMLCanvasElement,
  weatherCode: number,
  isNight: boolean
): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const effect = getWeatherEffectType(weatherCode);
  let width = canvas.clientWidth || 600;
  let height = canvas.clientHeight || 240;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = rect.width || canvas.parentElement?.clientWidth || 600;
    height = rect.height || canvas.parentElement?.clientHeight || 240;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  resize();

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas.parentElement ?? canvas);

  const sunRays: SunRay[] =
    effect === "sunny" && !isNight
      ? [
          { angle: Math.PI * 0.72, spread: 0.045, lengthFactor: 0.72, alpha: 0.11, phase: 0.2 },
          { angle: Math.PI * 0.82, spread: 0.035, lengthFactor: 0.85, alpha: 0.09, phase: 1.4 },
          { angle: Math.PI * 0.91, spread: 0.04, lengthFactor: 0.78, alpha: 0.1, phase: 2.6 },
          { angle: Math.PI * 0.63, spread: 0.03, lengthFactor: 0.65, alpha: 0.08, phase: 3.8 },
        ]
      : [];

  const particles: DustOrStar[] =
    effect === "sunny"
      ? Array.from({ length: isNight ? 38 : 22 }, (_, i) => ({
          x: rand(0, width),
          y: rand(0, height),
          radius: isNight
            ? i % 5 === 0
              ? rand(3.5, 5.5)
              : rand(1, 2)
            : rand(1.4, 3.2),
          vx: isNight ? 0 : rand(-7, 9),
          vy: isNight ? 0 : rand(-14, -5),
          alpha: isNight ? rand(0.45, 0.95) : rand(0.35, 0.75),
          phase: rand(0, Math.PI * 2),
          speed: isNight ? rand(2.0, 4.2) : rand(2.2, 4.0),
          fourPoint: isNight && i % 5 === 0,
        }))
      : [];

  const clouds: CloudCluster[] =
    effect === "partly-cloudy"
      ? createCloudClusters(4, width, {
          scale: [0.85, 1.3],
          speed: [10, 20],
          yRatio: [0.22, 0.56],
          topAlpha: [0.18, 0.24],
          bottomAlpha: [0.06, 0.1],
          rimAlpha: 0.24,
        })
      : effect === "overcast"
      ? createCloudClusters(7, width, {
          scale: [1.0, 1.5],
          speed: [8, 17],
          yRatio: [0.16, 0.76],
          topAlpha: [0.18, 0.24],
          bottomAlpha: [0.07, 0.12],
          rimAlpha: 0.18,
        })
      : effect === "drizzle"
      ? createCloudClusters(4, width, {
          scale: [0.9, 1.35],
          speed: [9, 18],
          yRatio: [0.12, 0.26],
          topAlpha: [0.16, 0.22],
          bottomAlpha: [0.06, 0.1],
          rimAlpha: 0.16,
        })
      : [];

  const fogWaves: FogWave[] =
    effect === "fog"
      ? Array.from({ length: 5 }, (_, i) => ({
          yRatio: 0.2 + i * 0.16,
          amplitude: rand(9, 18),
          wavelength: rand(180, 290),
          speed: rand(12, 22) * (i % 2 === 0 ? 1 : -1),
          phase: rand(0, Math.PI * 2),
          thickness: rand(36, 60),
          alpha: rand(0.11, 0.18),
        }))
      : [];

  const farRain: PrecipDrop[] =
    effect === "drizzle"
      ? createRainDrops(48, width, height, {
          len: [8, 14],
          vy: [185, 260],
          slope: -0.06,
          alpha: [0.35, 0.55],
          lineWidth: 1.05,
        })
      : effect === "rain"
      ? createRainDrops(46, width, height, {
          len: [14, 20],
          vy: [340, 440],
          slope: -0.14,
          alpha: [0.28, 0.44],
          lineWidth: 1.05,
        })
      : effect === "storm"
      ? createRainDrops(56, width, height, {
          len: [18, 26],
          vy: [580, 720],
          slope: -0.3,
          alpha: [0.32, 0.48],
          lineWidth: 1.15,
        })
      : [];

  const nearRain: PrecipDrop[] =
    effect === "rain"
      ? createRainDrops(34, width, height, {
          len: [24, 34],
          vy: [560, 700],
          slope: -0.14,
          alpha: [0.65, 0.85],
          lineWidth: 1.65,
        })
      : effect === "storm"
      ? createRainDrops(46, width, height, {
          len: [26, 40],
          vy: [740, 920],
          slope: -0.32,
          alpha: [0.68, 0.88],
          lineWidth: 1.75,
        })
      : [];

  const snowflakes: SnowFlake[] =
    effect === "snow"
      ? Array.from({ length: 52 }, (_, i) => {
          const near = i % 3 === 0;
          return {
            baseX: rand(0, width),
            y: rand(0, height),
            radius: near ? rand(3.6, 5.6) : rand(1.2, 2.2),
            vy: near ? rand(36, 52) : rand(20, 32),
            swayAmp: near ? rand(14, 22) : rand(7, 14),
            swayFreq: rand(0.9, 1.8),
            phase: rand(0, Math.PI * 2),
            alpha: near ? 0.9 : rand(0.65, 0.85),
            near,
          };
        })
      : [];

  let flashAlpha = 0;
  let boltFrames = 0;
  let activeBolt: LightningBolt | null = null;
  let nextFlashIn = rand(2.2, 5.0);
  let doubleFlashPending = false;
  let doubleFlashDelay = 0;

  let rafId = 0;
  let isVisible = true;
  let lastTime = performance.now();
  let elapsed = 0;

  const render = (now: number) => {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    ctx.clearRect(0, 0, width, height);

    switch (effect) {
      case "sunny": {
        if (isNight) {
          ctx.fillStyle = "rgba(8, 14, 38, 0.36)";
          ctx.fillRect(0, 0, width, height);
          for (const s of particles) {
            const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * s.speed + s.phase), 2);
            const alpha = s.alpha * twinkle;
            if (s.fourPoint) {
              drawFourPointStar(ctx, s.x, s.y, s.radius, alpha);
            } else {
              ctx.fillStyle = `rgba(240, 248, 255, ${alpha})`;
              ctx.beginPath();
              ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else {
          drawSunGlowAndRays(ctx, width, height, sunRays, elapsed, 0.32);
          for (const d of particles) {
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            if (d.y + d.radius < -10) {
              d.y = height + d.radius + 10;
              d.x = rand(0, width);
            }
            if (d.x < -d.radius) d.x = width + d.radius;
            if (d.x > width + d.radius) d.x = -d.radius;

            const twinkle = 0.4 + 0.6 * Math.sin(elapsed * d.speed + d.phase);
            const alpha = Math.max(0.1, d.alpha * twinkle);

            ctx.fillStyle = `rgba(255, 240, 190, ${(alpha * 0.18).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.radius * 2.4, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(255, 248, 220, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.radius * 0.65, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }

      case "partly-cloudy": {
        if (!isNight) {
          drawSunGlowAndRays(ctx, width, height, sunRays, elapsed, 0.24);
        }
        drawCloudClusters(ctx, clouds, width, height, dt);
        break;
      }

      case "overcast": {
        ctx.fillStyle = "rgba(18, 26, 48, 0.36)";
        ctx.fillRect(0, 0, width, height);
        drawCloudClusters(ctx, clouds, width, height, dt);
        break;
      }

      case "fog": {
        ctx.fillStyle = "rgba(130, 152, 182, 0.14)";
        ctx.fillRect(0, 0, width, height);
        ctx.lineCap = "round";
        for (const w of fogWaves) {
          w.phase += (w.speed / w.wavelength) * Math.PI * 2 * dt;
          const baseY = w.yRatio * height;

          ctx.beginPath();
          for (let x = -20; x <= width + 20; x += 16) {
            const waveY =
              baseY + Math.sin((x / w.wavelength) * Math.PI * 2 + w.phase) * w.amplitude;
            if (x === -20) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
          }

          for (const scale of [1, 0.6, 0.3]) {
            ctx.lineWidth = w.thickness * scale;
            ctx.strokeStyle = `rgba(218, 232, 248, ${w.alpha * 0.45})`;
            ctx.stroke();
          }
        }
        break;
      }

      case "drizzle": {
        drawCloudClusters(ctx, clouds, width, height, dt);
        drawRainLayer(ctx, farRain, width, height, dt, "186, 230, 253");
        break;
      }

      case "rain": {
        ctx.fillStyle = "rgba(16, 28, 58, 0.26)";
        ctx.fillRect(0, 0, width, height);
        drawRainLayer(ctx, farRain, width, height, dt, "186, 230, 253");
        drawRainLayer(ctx, nearRain, width, height, dt, "210, 240, 255");
        break;
      }

      case "storm": {
        ctx.fillStyle = "rgba(10, 14, 34, 0.52)";
        ctx.fillRect(0, 0, width, height);

        nextFlashIn -= dt;
        if (nextFlashIn <= 0) {
          flashAlpha = 0.26;
          activeBolt = createLightningBolt(width, height);
          boltFrames = 2;
          doubleFlashPending = Math.random() > 0.4;
          doubleFlashDelay = 0.14;
          nextFlashIn = rand(3.0, 6.2);
        } else if (doubleFlashPending) {
          doubleFlashDelay -= dt;
          if (doubleFlashDelay <= 0) {
            flashAlpha = 0.2;
            boltFrames = 2;
            doubleFlashPending = false;
          }
        }

        if (flashAlpha > 0.005) {
          const lx = width * 0.65;
          const ly = height * 0.2;
          const grad = ctx.createRadialGradient(lx, ly, 10, lx, ly, Math.max(width, height) * 0.9);
          grad.addColorStop(0, `rgba(215, 228, 255, ${flashAlpha})`);
          grad.addColorStop(1, `rgba(180, 205, 255, ${flashAlpha * 0.25})`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
          flashAlpha *= Math.pow(0.02, dt);
        }

        if (boltFrames > 0 && activeBolt) {
          drawLightning(ctx, activeBolt, 0.92);
          boltFrames--;
        }

        drawRainLayer(ctx, farRain, width, height, dt, "186, 230, 253");
        drawRainLayer(ctx, nearRain, width, height, dt, "218, 242, 255");
        break;
      }

      case "snow": {
        ctx.fillStyle = "rgba(165, 195, 235, 0.1)";
        ctx.fillRect(0, 0, width, height);
        for (const f of snowflakes) {
          f.y += f.vy * dt;
          if (f.y - f.radius > height + 6) {
            f.y = -f.radius - 6;
            f.baseX = rand(0, width);
          }
          const x = f.baseX + Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp;

          if (f.near) {
            ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
            ctx.beginPath();
            ctx.arc(x, f.y, f.radius * 1.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
            ctx.beginPath();
            ctx.arc(x, f.y, f.radius * 0.68, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
            ctx.beginPath();
            ctx.arc(x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
    }

    if (isVisible && !document.hidden) {
      rafId = requestAnimationFrame(render);
    } else {
      rafId = 0;
    }
  };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reducedMotion) {
    rafId = requestAnimationFrame((ts) => {
      render(ts);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }

  const syncLoop = () => {
    const active = isVisible && !document.hidden;
    if (active && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(render);
    } else if (!active && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
      syncLoop();
    },
    { threshold: 0.01 }
  );
  intersectionObserver.observe(canvas);
  document.addEventListener("visibilitychange", syncLoop);

  if (!document.hidden) {
    rafId = requestAnimationFrame(render);
  }

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    document.removeEventListener("visibilitychange", syncLoop);
  };
}

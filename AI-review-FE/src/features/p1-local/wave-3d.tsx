"use client";

import { useEffect, useRef } from "react";

type Wave3DCanvasProps = {
  paused?: boolean;
  theme?: "light" | "dark";
  className?: string;
};

function nodeHash(r: number, c: number): number {
  const s = Math.sin(r * 127.1 + c * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function drawStarGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  armLen: number,
  alpha: number,
  coreColor: string,
  haloRgb: string,
) {
  const haloR = armLen * 1.9;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, haloR);
  halo.addColorStop(0, `rgba(${haloRgb}, ${(alpha * 0.35).toFixed(3)})`);
  halo.addColorStop(0.5, `rgba(${haloRgb}, ${(alpha * 0.1).toFixed(3)})`);
  halo.addColorStop(1, `rgba(${haloRgb}, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, haloR, 0, Math.PI * 2);
  ctx.fill();

  const w = Math.max(0.45, armLen * 0.14);
  ctx.fillStyle = coreColor;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.beginPath();
  ctx.moveTo(x, y - armLen);
  ctx.quadraticCurveTo(x + w * 0.4, y - w * 0.4, x + armLen, y);
  ctx.quadraticCurveTo(x + w * 0.4, y + w * 0.4, x, y + armLen);
  ctx.quadraticCurveTo(x - w * 0.4, y + w * 0.4, x - armLen, y);
  ctx.quadraticCurveTo(x - w * 0.4, y - w * 0.4, x, y - armLen);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * Subtle 3D-perspective wireframe square grid with a diagonal top-left -> bottom-right wave
 * in a warm amber/coral/rose palette and restrained intersection glints.
 */
export function Wave3DCanvas({ paused = false, theme = "dark", className = "" }: Wave3DCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isLight = theme === "light";
    const STATIC_TIME_S = 1.65;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    resize();

    let rafId = 0;
    let accumulatedSec = 0;
    let startTs = performance.now();

    function draw(t: number) {
      if (!ctx || width <= 1 || height <= 1) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Warm obsidian / warm ivory backdrop
      const bg = ctx.createLinearGradient(0, 0, width, height);
      if (isLight) {
        bg.addColorStop(0, "#faf8f5");
        bg.addColorStop(0.5, "#f4efe9");
        bg.addColorStop(1, "#f9f6f2");
      } else {
        bg.addColorStop(0, "#0b090e");
        bg.addColorStop(0.5, "#140f17");
        bg.addColorStop(1, "#09070b");
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle warm edge vignette
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.25,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.8,
      );
      if (isLight) {
        vignette.addColorStop(0, "rgba(255, 255, 255, 0.22)");
        vignette.addColorStop(1, "rgba(217, 180, 154, 0.16)");
      } else {
        vignette.addColorStop(0, "rgba(40, 24, 34, 0)");
        vignette.addColorStop(1, "rgba(5, 3, 7, 0.56)");
      }
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      // Travelling diagonal wave progress (top-left -> bottom-right)
      const bandD = ((t * 0.36) % 1.95) - 0.3;
      const bandProg = bandD / 1.37;
      const veilX = bandProg * width;
      const veilY = bandProg * height;

      const crestVeil = ctx.createRadialGradient(
        veilX,
        veilY,
        Math.min(width, height) * 0.04,
        veilX,
        veilY,
        Math.max(width, height) * 0.56,
      );
      if (isLight) {
        crestVeil.addColorStop(0, "rgba(245, 158, 11, 0.11)");
        crestVeil.addColorStop(0.45, "rgba(244, 114, 182, 0.06)");
        crestVeil.addColorStop(1, "rgba(244, 239, 233, 0)");
      } else {
        crestVeil.addColorStop(0, "rgba(245, 158, 11, 0.13)");
        crestVeil.addColorStop(0.45, "rgba(244, 114, 182, 0.07)");
        crestVeil.addColorStop(1, "rgba(11, 9, 14, 0)");
      }
      ctx.fillStyle = crestVeil;
      ctx.fillRect(0, 0, width, height);

      // 2. 3D perspective wireframe square grid
      const step = Math.max(18, Math.min(24, Math.round(Math.min(width, height) / 10)));
      const cols = Math.ceil(width / step) + 4;
      const rows = Math.ceil(height / step) + 4;
      const offsetX = (width - (cols - 1) * step) * 0.5;
      const offsetY = (height - (rows - 1) * step) * 0.5;

      const total = rows * cols;
      const vx = new Float32Array(total);
      const vy = new Float32Array(total);
      const ex = new Float32Array(total);
      const ey = new Float32Array(total);
      const ve = new Float32Array(total);

      const cxCenter = width * 0.5;
      const cyCenter = height * 0.48;

      for (let r = 0; r < rows; r += 1) {
        const baseY = offsetY + r * step;
        const ny = baseY / height;
        const relY = baseY - cyCenter;
        for (let c = 0; c < cols; c += 1) {
          const baseX = offsetX + c * step;
          const nx = baseX / width;
          const relX = baseX - cxCenter;

          const diag = nx * 0.52 + ny * 0.85;
          const band = Math.exp(-Math.pow((diag - bandD) / 0.22, 2));
          const cross = (nx - ny) * 1.4;
          const phase = diag * 6.4 - t * 2.1 + Math.sin(cross) * 0.4;
          const wave = Math.sin(phase);
          const zLift = wave * (0.26 + band * 0.68) + band * 0.55;
          const persp = 1 + (ny - 0.5) * 0.14 + zLift * 0.038;

          const idx = r * cols + c;
          vx[idx] = cxCenter + relX * persp;
          vy[idx] = cyCenter + relY * persp - zLift * 5.6;

          const echoPersp = 0.978 + (ny - 0.5) * 0.11;
          ex[idx] = cxCenter + relX * echoPersp;
          ey[idx] = cyCenter + relY * echoPersp + 6.5;

          ve[idx] = Math.min(1, Math.max(0, band * 0.86 + (0.5 + 0.5 * wave) * 0.2));
        }
      }

      // Layer A: Subtle recessed depth echo grid
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let r = 0; r < rows; r += 1) {
        const rowOff = r * cols;
        ctx.moveTo(ex[rowOff], ey[rowOff]);
        for (let c = 1; c < cols; c += 1) {
          ctx.lineTo(ex[rowOff + c], ey[rowOff + c]);
        }
      }
      for (let c = 0; c < cols; c += 1) {
        ctx.moveTo(ex[c], ey[c]);
        for (let r = 1; r < rows; r += 1) {
          ctx.lineTo(ex[r * cols + c], ey[r * cols + c]);
        }
      }
      ctx.strokeStyle = isLight ? "rgba(120, 104, 96, 0.03)" : "rgba(214, 200, 192, 0.035)";
      ctx.stroke();

      // Layer B1: Dim, whisper-soft base hairline grid
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (let r = 0; r < rows; r += 1) {
        const rowOff = r * cols;
        ctx.moveTo(vx[rowOff], vy[rowOff]);
        for (let c = 1; c < cols; c += 1) {
          ctx.lineTo(vx[rowOff + c], vy[rowOff + c]);
        }
      }
      for (let c = 0; c < cols; c += 1) {
        ctx.moveTo(vx[c], vy[c]);
        for (let r = 1; r < rows; r += 1) {
          ctx.lineTo(vx[r * cols + c], vy[r * cols + c]);
        }
      }
      ctx.strokeStyle = isLight ? "rgba(120, 104, 96, 0.085)" : "rgba(214, 200, 192, 0.075)";
      ctx.stroke();

      // Layer B2: Soft warm crest sheen (plum-rose 338° -> coral 14° -> amber gold 38°)
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const idx = r * cols + c;
          const neighbors: number[] = [];
          if (c + 1 < cols) neighbors.push(idx + 1);
          if (r + 1 < rows) neighbors.push(idx + cols);

          for (const nb of neighbors) {
            const e = (ve[idx] + ve[nb]) * 0.5;
            if (e <= 0.1) continue;
            const hue = (338 + e * 60) % 360;
            ctx.beginPath();
            ctx.moveTo(vx[idx], vy[idx]);
            ctx.lineTo(vx[nb], vy[nb]);
            ctx.lineWidth = 0.85 + e * 0.45;
            ctx.strokeStyle = isLight
              ? `hsla(${hue.toFixed(1)}, 74%, ${(50 - e * 10).toFixed(1)}%, ${(0.06 + e * 0.28).toFixed(3)})`
              : `hsla(${hue.toFixed(1)}, 82%, ${(56 + e * 16).toFixed(1)}%, ${(0.05 + e * 0.3).toFixed(3)})`;
            ctx.stroke();
          }
        }
      }

      // 3. Ultra-restrained delicate intersection pinpoints (only 2–4 subtle glints along crest)
      for (let r = 1; r < rows - 1; r += 1) {
        for (let c = 1; c < cols - 1; c += 1) {
          const idx = r * cols + c;
          const e = ve[idx];
          if (e <= 0.62) continue;
          const x = vx[idx];
          const y = vy[idx];
          if (x < 6 || x > width - 6 || y < 6 || y > height - 6) continue;

          const h = nodeHash(r, c);
          const twinkle = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + h * 6.28318), 3.6);
          const spark = e * twinkle;
          if (spark > 0.52 && h > 0.72) {
            const arm = 2.4 + spark * 2.6;
            const glintAlpha = Math.min(0.58, (spark - 0.48) * 1.15);
            if (isLight) {
              drawStarGlint(ctx, x, y, arm, glintAlpha, "#d97706", "245, 158, 11");
            } else {
              drawStarGlint(ctx, x, y, arm, glintAlpha, "#fef3c7", "251, 191, 36");
            }
          }
        }
      }

      // 6 barely-there warm dust motes near the passing diagonal wave
      for (let i = 0; i < 6; i += 1) {
        const s1 = nodeHash(i + 17, 5);
        const s2 = nodeHash(i + 31, 9);
        const mx = (0.12 + s1 * 0.76) * width + Math.sin(t * 1.1 + i) * 4;
        const my = (0.12 + s2 * 0.76) * height + Math.cos(t * 0.9 + i) * 4;
        const diagM = (mx / width) * 0.52 + (my / height) * 0.85;
        const prox = Math.exp(-Math.pow((diagM - bandD) / 0.2, 2));
        if (prox > 0.25) {
          const mAlpha = prox * (0.3 + 0.5 * Math.sin(t * 2.0 + s1 * 6.28)) * 0.35;
          if (mAlpha > 0.04) {
            ctx.fillStyle = isLight
              ? `rgba(217, 119, 6, ${mAlpha.toFixed(3)})`
              : `rgba(254, 243, 199, ${mAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(mx, my, 0.8 + s2 * 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4. Soft center readability veil behind centered "Đang tạo… / XX%"
      const centerScrim = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.05,
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.44,
      );
      if (isLight) {
        centerScrim.addColorStop(0, "rgba(250, 248, 245, 0.78)");
        centerScrim.addColorStop(0.55, "rgba(250, 248, 245, 0.42)");
        centerScrim.addColorStop(1, "rgba(250, 248, 245, 0)");
      } else {
        centerScrim.addColorStop(0, "rgba(11, 9, 14, 0.68)");
        centerScrim.addColorStop(0.55, "rgba(11, 9, 14, 0.34)");
        centerScrim.addColorStop(1, "rgba(11, 9, 14, 0)");
      }
      ctx.fillStyle = centerScrim;
      ctx.fillRect(0, 0, width, height);

      ctx.restore();
    }

    function stopLoop(saveProgress: boolean) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        if (saveProgress) {
          accumulatedSec += (performance.now() - startTs) * 0.001;
        }
      }
    }

    function startLoop() {
      if (rafId || paused || reduceMotion || document.hidden) return;
      startTs = performance.now();
      const loop = (now: number) => {
        if (paused || reduceMotion || document.hidden) {
          stopLoop(true);
          draw(reduceMotion ? STATIC_TIME_S : accumulatedSec);
          return;
        }
        draw(accumulatedSec + (now - startTs) * 0.001);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    const ro = new ResizeObserver(() => {
      resize();
      if (paused || reduceMotion || document.hidden) {
        draw(reduceMotion || paused ? STATIC_TIME_S : accumulatedSec);
      }
    });
    ro.observe(canvas);

    const onMotionChange = (event: MediaQueryListEvent) => {
      reduceMotion = event.matches;
      if (reduceMotion) {
        stopLoop(false);
        draw(STATIC_TIME_S);
      } else if (!paused && !document.hidden) {
        startLoop();
      }
    };
    motionQuery.addEventListener("change", onMotionChange);

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop(true);
      } else if (!paused && !reduceMotion) {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (paused || reduceMotion) {
      draw(STATIC_TIME_S);
    } else if (document.hidden) {
      draw(0);
    } else {
      startLoop();
    }

    return () => {
      stopLoop(false);
      ro.disconnect();
      motionQuery.removeEventListener("change", onMotionChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [paused, theme]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}

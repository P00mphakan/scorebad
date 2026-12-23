"use client";

import { useEffect, useRef } from "react";

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  isRibbon: boolean;
  alpha: number;
  drag: number;
  gravity: number;
};

const COLORS = [
  "#FBBF24", // Gold
  "#F59E0B", // Amber
  "#7C3AED", // CMU Purple
  "#A855F7", // Violet
  "#10B981", // Emerald
  "#FB7185", // Coral Pink
  "#38BDF8", // Sky
  "#FDE047", // Arcade Yellow
];

export default function RibbonConfetti({ triggerKey }: { triggerKey: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (triggerKey <= 0) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const particles: Particle[] = [];
    const total = width < 640 ? 68 : 110;

    // Launch celebratory ribbons & confetti from left and right cannons
    for (let i = 0; i < total; i++) {
      const fromLeft = i % 2 === 0;
      const originX = fromLeft ? width * 0.06 : width * 0.94;
      const originY = height * (0.28 + Math.random() * 0.32);

      // Shoot inward and upward in a lively arc
      const baseAngle = fromLeft ? -Math.PI * 0.28 : -Math.PI * 0.72;
      const spread = (Math.random() - 0.5) * 0.72;
      const angle = baseAngle + spread;
      const speed = (width < 640 ? 9 : 13) + Math.random() * 11;
      const isRibbon = i % 3 !== 0;

      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.5,
        w: isRibbon ? 5 + Math.random() * 4 : 7 + Math.random() * 5,
        h: isRibbon ? 16 + Math.random() * 14 : 6 + Math.random() * 5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        tilt: Math.random() * Math.PI,
        vTilt: 0.08 + Math.random() * 0.14,
        isRibbon,
        alpha: 1,
        drag: 0.978,
        gravity: 0.24 + Math.random() * 0.1,
      });
    }

    let rafId = 0;
    const start = performance.now();
    const duration = 2600;

    const render = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particles) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.tilt += p.vTilt;

        // Smooth fade-out in the final 700ms
        if (elapsed > duration - 700) {
          p.alpha = Math.max(0, (duration - elapsed) / 700);
        }

        if (p.alpha <= 0.01 || p.y > height + 40) continue;
        alive++;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        // 3D ribbon flutter effect via vertical scale oscillation
        const flutter = Math.cos(p.tilt);
        ctx.scale(1, Math.max(0.22, Math.abs(flutter)));
        ctx.fillStyle = p.color;

        if (p.isRibbon) {
          // Curved ribbon strip
          ctx.beginPath();
          ctx.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      if (alive > 0 && elapsed < duration) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [triggerKey]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[100]"
      aria-hidden="true"
    />
  );
}

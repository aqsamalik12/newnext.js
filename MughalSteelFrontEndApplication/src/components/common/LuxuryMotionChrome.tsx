import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface WeldingSpark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
  gravity: number;
  bounced: boolean;
}

interface ArcFlash {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

/**
 * LuxuryMotionChrome
 * 1. Ambient 60fps interactive gold sparks + architectural blueprint particle canvas
 * 2. Real-time Welding Sparks physics canvas triggered by:
 *    - Top golden scroll progress bar leading welding-arc tip (sparks fall down the page on scroll)
 *    - Title animations (sparks sweep & fly off headings as they animate into view)
 * 3. Branded Mughal Steel SVG stroke-draw metallic preloader
 * 4. Top architectural gold laser scroll progress bar
 * 5. Smooth spring Back-to-Top button
 */
export const LuxuryMotionChrome: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sparksCanvasRef = useRef<HTMLCanvasElement>(null);

  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
      return !sessionStorage.getItem('msf_intro_shown');
    } catch {
      return false;
    }
  });
  const [exitingPreloader, setExitingPreloader] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Fast non-blocking preloader lifecycle (< 0.6s total)
  useEffect(() => {
    if (!showPreloader) return;
    try {
      sessionStorage.setItem('msf_intro_shown', '1');
    } catch {}
    const t1 = window.setTimeout(() => setExitingPreloader(true), 360);
    const t2 = window.setTimeout(() => setShowPreloader(false), 760);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [showPreloader]);

  // Back-to-top visibility
  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 380);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Interactive Ambient Gold Sparks & Architectural Blueprint Lines Canvas
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    const mouse = { x: -9999, y: -9999 };

    const count = Math.min(22, Math.max(12, Math.floor((w * h) / 65000)));
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.42 - 0.12,
      r: Math.random() * 1.9 + 0.9,
      alpha: Math.random() * 0.5 + 0.25,
    }));

    const onResize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });

    const draw = () => {
      if (document.hidden) {
        animId = requestAnimationFrame(draw);
        return;
      }
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;

        const dxM = mouse.x - p.x;
        const dyM = mouse.y - p.y;
        const distM = Math.hypot(dxM, dyM);
        if (distM < 160 && distM > 1) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(245, 197, 66, ${(1 - distM / 160) * 0.28})`;
          ctx.lineWidth = 0.9;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < 135) {
            ctx.beginPath();
            ctx.strokeStyle = `rgba(212, 175, 55, ${(1 - d / 135) * 0.14})`;
            ctx.lineWidth = 0.7;
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245, 197, 66, ${p.alpha})`;
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  // Industrial Welding Sparks Engine (Scroll Progress Bar Arc + Title Animation Sparks)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = sparksCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    const sparks: WeldingSpark[] = [];
    const flashes: ArcFlash[] = [];
    const MAX_SPARKS = 260;

    let lastScrollY = window.scrollY;
    let lastScrollEmit = 0;

    const spawnWeldingBurst = (
      originX: number,
      originY: number,
      count: number,
      mode: 'scroll' | 'title',
      dirBias = 0
    ) => {
      for (let i = 0; i < count; i++) {
        if (sparks.length >= MAX_SPARKS) sparks.shift();

        let vx: number;
        let vy: number;
        let maxLife: number;
        let gravity: number;

        if (mode === 'scroll') {
          // Molten welding sparks cascading downward from the top golden loading bar tip
          const spreadAngle = Math.PI * 0.15 + Math.random() * Math.PI * 0.7; // downward fan (27°..153°)
          const speed = 2.4 + Math.random() * 6.8;
          vx = Math.cos(spreadAngle) * speed * (Math.random() > 0.5 ? 1 : -1) + dirBias * 1.4;
          vy = Math.abs(Math.sin(spreadAngle)) * speed * (0.75 + Math.random() * 0.75) + 0.8;
          maxLife = 28 + Math.random() * 34;
          gravity = 0.24 + Math.random() * 0.14;
        } else {
          // Welding torch sparks flying off animated heading text
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.6 + Math.random() * 4.8;
          vx = Math.cos(angle) * speed + dirBias * 1.2;
          vy = Math.sin(angle) * speed - 1.1;
          maxLife = 22 + Math.random() * 26;
          gravity = 0.18 + Math.random() * 0.1;
        }

        sparks.push({
          x: originX + (Math.random() - 0.5) * 6,
          y: originY + (Math.random() - 0.5) * 4,
          prevX: originX,
          prevY: originY,
          vx,
          vy,
          life: 0,
          maxLife,
          size: 1.2 + Math.random() * 2.1,
          hue: 32 + Math.random() * 24, // golden yellow to incandescent amber-orange
          gravity,
          bounced: false,
        });
      }

      if (flashes.length < 18) {
        flashes.push({
          x: originX,
          y: originY,
          radius: mode === 'scroll' ? 14 + Math.random() * 10 : 10 + Math.random() * 8,
          life: 0,
          maxLife: mode === 'scroll' ? 10 : 12,
        });
      }
    };

    const onResize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };

    const onScroll = () => {
      const now = performance.now();
      const currY = window.scrollY;
      const deltaY = currY - lastScrollY;
      lastScrollY = currY;
      if (Math.abs(deltaY) < 1) return;
      if (now - lastScrollEmit < 22) return;
      lastScrollEmit = now;

      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - doc.clientHeight);
      const ratio = Math.min(1, Math.max(0.015, currY / maxScroll));
      const tipX = Math.min(w - 6, Math.max(6, ratio * w));
      const velocityBoost = Math.min(10, Math.max(3, Math.round(Math.abs(deltaY) / 14)));
      const dirBias = deltaY > 0 ? -0.9 : 0.9;

      spawnWeldingBurst(tipX, 4, velocityBoost, 'scroll', dirBias);
    };

    const activeTimers: number[] = [];
    const onTitleWeld = (evt: Event) => {
      const detail = (evt as CustomEvent<{ left: number; right: number; top: number; height: number; tag?: string }>).detail;
      if (!detail) return;
      const spanW = Math.max(80, Math.min(detail.right - detail.left, w * 0.8));
      const baseY = Math.max(24, Math.min(h - 24, detail.top + detail.height * 0.55));
      const steps = detail.tag === 'H1' || detail.tag === 'H2' ? 6 : 4;

      for (let s = 0; s < steps; s++) {
        const timerId = window.setTimeout(() => {
          const progress = s / Math.max(1, steps - 1);
          const px = Math.min(w - 16, Math.max(16, detail.left + spanW * progress));
          spawnWeldingBurst(px, baseY, detail.tag === 'H1' ? 7 : 5, 'title', 1.1);
        }, s * 75);
        activeTimers.push(timerId);
      }
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('msf:title-weld', onTitleWeld as EventListener);

    const drawSparks = () => {
      if (document.hidden) {
        animId = requestAnimationFrame(drawSparks);
        return;
      }

      ctx.clearRect(0, 0, w, h);
      if (sparks.length > 0 || flashes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Draw welding arc flashes
        for (let i = flashes.length - 1; i >= 0; i--) {
          const f = flashes[i];
          f.life += 1;
          if (f.life >= f.maxLife) {
            flashes.splice(i, 1);
            continue;
          }
          const alpha = 1 - f.life / f.maxLife;
          const grad = ctx.createRadialGradient(f.x, f.y, 0.5, f.x, f.y, f.radius * (1.2 - alpha * 0.3));
          grad.addColorStop(0, `rgba(255, 255, 245, ${alpha * 0.95})`);
          grad.addColorStop(0.35, `rgba(255, 215, 90, ${alpha * 0.7})`);
          grad.addColorStop(1, 'rgba(255, 130, 20, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Update & draw glowing welding spark streaks
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.prevX = s.x;
          s.prevY = s.y;
          s.vx *= 0.985;
          s.vy = s.vy * 0.992 + s.gravity;
          s.x += s.vx;
          s.y += s.vy;
          s.life += 1;

          // Subtle ground spark ricochet if spark reaches bottom viewport
          if (!s.bounced && s.y > h - 6) {
            s.y = h - 6;
            s.vy *= -0.35;
            s.vx *= 0.72;
            s.bounced = true;
          }

          if (s.life >= s.maxLife || s.x < -30 || s.x > w + 30 || s.y > h + 30) {
            sparks.splice(i, 1);
            continue;
          }

          const t = s.life / s.maxLife;
          const alpha = Math.max(0, 1 - t * t);
          const flicker = 0.78 + Math.random() * 0.22;
          const tailX = s.prevX - s.vx * 1.45;
          const tailY = s.prevY - s.vy * 1.45;

          // Outer orange-gold molten glow streak
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(s.x, s.y);
          ctx.strokeStyle = `hsla(${Math.max(18, s.hue - t * 22)}, 100%, ${64 - t * 18}%, ${alpha * flicker * 0.9})`;
          ctx.lineWidth = s.size * (1.25 - t * 0.6);
          ctx.lineCap = 'round';
          ctx.stroke();

          // White-hot spark core head
          if (t < 0.65) {
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size * 0.55, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 252, 224, ${alpha * flicker})`;
            ctx.fill();
          }
        }

        ctx.restore();
      }

      animId = requestAnimationFrame(drawSparks);
    };

    drawSparks();

    return () => {
      cancelAnimationFrame(animId);
      activeTimers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('msf:title-weld', onTitleWeld as EventListener);
    };
  }, []);

  return (
    <>
      {/* Live Interactive Gold Sparks & Architectural Blueprint Canvas */}
      <canvas ref={canvasRef} className="msf-ambient-canvas" aria-hidden="true" />

      {/* High-Priority Welding Sparks Overlay Canvas (Scroll Bar Arc + Title Sparks) */}
      <canvas ref={sparksCanvasRef} className="msf-welding-sparks-canvas" aria-hidden="true" />

      {/* Top Metallic Gold Laser Scroll Progress Bar */}
      <div id="msf-scroll-progress-bar" className="msf-scroll-progress" aria-hidden="true" />

      {/* Session-Once Cinematic SVG Stroke-Draw Metallic Preloader */}
      {showPreloader && (
        <div
          className={`msf-preloader ${exitingPreloader ? 'msf-preloader-exit' : ''}`}
          aria-hidden="true"
        >
          <div className="msf-preloader-frame flex flex-col items-center gap-3">
            <svg className="msf-preloader-svg" viewBox="0 0 320 140" preserveAspectRatio="none">
              <rect x="2" y="2" width="316" height="136" rx="18" />
            </svg>
            <img
              src="/image/logo.png"
              alt="Mughal Steel Fabrication"
              className="h-16 w-auto object-contain msf-float"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="text-center">
              <div className="font-heading text-xl sm:text-2xl font-black tracking-[0.24em] text-stone-100 uppercase">
                MUGHAL STEEL
              </div>
              <div className="font-mono text-[10px] tracking-[0.32em] text-brand-gold uppercase mt-1">
                ARCHITECTURAL STEEL &amp; CNC ENGINEERING
              </div>
            </div>
          </div>
          <div className="msf-preloader-line">
            <div className="msf-preloader-bar" />
          </div>
        </div>
      )}

      {/* Smooth Animated Back-to-Top Control */}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
        className={`fixed bottom-24 left-5 z-40 w-11 h-11 rounded-full bg-[#0B1324]/95 border border-brand-gold/70 text-brand-gold shadow-xl shadow-brand-gold/20 backdrop-blur-md flex items-center justify-center transition-all duration-300 hover:bg-brand-gold hover:text-brand-dark hover:-translate-y-1.5 hover:scale-110 cursor-pointer ${
          showBackToTop ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-6 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </>
  );
};

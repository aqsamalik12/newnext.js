'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * LuxuryMotionChrome
 * 1. Ambient 60fps interactive gold sparks + architectural blueprint particle canvas
 * 2. Branded Mughal Steel SVG stroke-draw metallic preloader (session-once, ~1.3s)
 * 3. Top architectural gold laser scroll progress bar
 * 4. Smooth spring Back-to-Top button
 */
export const LuxuryMotionChrome: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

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

  // Branded Preloader lifecycle
  useEffect(() => {
    if (!showPreloader) return;
    try {
      sessionStorage.setItem('msf_intro_shown', '1');
    } catch {}
    const t1 = window.setTimeout(() => setExitingPreloader(true), 1050);
    const t2 = window.setTimeout(() => setShowPreloader(false), 1680);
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

    const count = Math.min(48, Math.max(20, Math.floor((w * h) / 36000)));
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

        // Gentle mouse repulsion/attraction aura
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

        // Architectural constellation lines between nearby gold sparks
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
        ctx.shadowColor = 'rgba(245, 197, 66, 0.75)';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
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

  return (
    <>
      {/* Live Interactive Gold Sparks & Architectural Blueprint Canvas */}
      <canvas ref={canvasRef} className="msf-ambient-canvas" aria-hidden="true" />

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


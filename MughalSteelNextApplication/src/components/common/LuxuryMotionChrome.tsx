'use client';
import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * Lightweight GPU-only scroll progress laser bar + Back-to-Top button.
 * Zero startup preloader delay, zero idle requestAnimationFrame loops.
 */
export const LuxuryMotionChrome: React.FC = () => {
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const next = window.scrollY > 380;
        setShowBackToTop((prev) => (prev === next ? prev : next));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      {/* Top Gold Scroll Progress Bar (GPU scaleX only) */}
      <div id="msf-scroll-progress-bar" className="msf-scroll-progress" aria-hidden="true" />

      {/* Back to Top Button */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll back to top"
          className="fixed bottom-24 right-4 z-40 w-10 h-10 rounded-full bg-brand-navy/90 hover:bg-brand-gold text-brand-gold hover:text-brand-dark border border-brand-gold/50 shadow-xl backdrop-blur-md flex items-center justify-center transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}
    </>
  );
};

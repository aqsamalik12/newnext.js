import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * LuxuryMotionChrome
 * - Fast, session-once branded Mughal Steel metallic preloader (~820ms)
 * - Top architectural gold scroll progress ribbon
 * - Smooth animated Back-to-Top button on scroll
 * Zero alteration to existing website content, structure, or routes.
 */
export const LuxuryMotionChrome: React.FC = () => {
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

  useEffect(() => {
    if (!showPreloader) return;
    try {
      sessionStorage.setItem('msf_intro_shown', '1');
    } catch {
      // ignore
    }
    const t1 = window.setTimeout(() => setExitingPreloader(true), 680);
    const t2 = window.setTimeout(() => setShowPreloader(false), 1200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [showPreloader]);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 480);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      {/* Top Metallic Gold Scroll Progress Ribbon */}
      <div id="msf-scroll-progress-bar" className="msf-scroll-progress" aria-hidden="true" />

      {/* Session-Once Branded Metallic Preloader */}
      {showPreloader && (
        <div
          className={`msf-preloader ${exitingPreloader ? 'msf-preloader-exit' : ''}`}
          aria-hidden="true"
        >
          <div className="msf-preloader-logo-wrap flex flex-col items-center gap-3">
            <img
              src="/image/logo.png"
              alt="Mughal Steel Fabrication"
              className="h-14 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="text-center">
              <div className="font-heading text-lg sm:text-xl font-black tracking-[0.22em] text-stone-100 uppercase">
                MUGHAL STEEL
              </div>
              <div className="font-mono text-[10px] tracking-[0.28em] text-brand-gold uppercase mt-0.5">
                ARCHITECTURAL FABRICATION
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
        className={`fixed bottom-24 left-5 z-40 w-10 h-10 rounded-full bg-[#0B1324]/90 border border-brand-gold/50 text-brand-gold shadow-lg backdrop-blur-md flex items-center justify-center transition-all duration-300 hover:bg-brand-gold hover:text-brand-dark hover:-translate-y-1 cursor-pointer ${
          showBackToTop ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </>
  );
};

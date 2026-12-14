/**
 * Mughal Steel Luxury Motion Engine
 * Centralized, zero-layout-shift IntersectionObserver + Desktop 3D Card Tilt
 * + Top Scroll Progress driver with automatic cleanup & prefers-reduced-motion guard.
 */

export function initLuxuryMotionEngine(): () => void {
  if (typeof window === 'undefined') return () => {};

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer =
    window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  const cleanups: Array<() => void> = [];

  // 1. Scroll Progress Ribbon (GPU scaleX via rAF)
  const progressBar = document.getElementById('msf-scroll-progress-bar');
  let rafScroll = 0;
  const updateScrollProgress = () => {
    rafScroll = 0;
    if (!progressBar) return;
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - doc.clientHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  };
  const onScroll = () => {
    if (!rafScroll) rafScroll = requestAnimationFrame(updateScrollProgress);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  updateScrollProgress();
  cleanups.push(() => {
    window.removeEventListener('scroll', onScroll);
    if (rafScroll) cancelAnimationFrame(rafScroll);
  });

  if (prefersReduced) {
    return () => cleanups.forEach((fn) => fn());
  }

  // 2. Scroll-Triggered Reveal Observer for Sections, Footers & Interactive Cards
  let revealObserver: IntersectionObserver | null = null;
  if ('IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('msf-in-view');
            revealObserver?.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: '0px 0px -30px 0px' }
    );

    const bindReveals = () => {
      const targets = document.querySelectorAll<HTMLElement>(
        'main section:not(#home), footer, .card-interactive, .card-hover'
      );
      targets.forEach((el, idx) => {
        if (el.dataset.msfObserved === '1') return;
        // Skip elements already well inside the initial viewport so above-the-fold never flashes
        const rect = el.getBoundingClientRect();
        el.dataset.msfObserved = '1';
        if (rect.top < window.innerHeight * 0.92) {
          el.classList.add('msf-in-view');
          return;
        }
        el.classList.add('msf-reveal');
        el.style.setProperty('--msf-stagger', `${(idx % 4) * 55}ms`);
        revealObserver?.observe(el);
      });
    };

    requestAnimationFrame(bindReveals);
    const mutObs = new MutationObserver(() => bindReveals());
    mutObs.observe(document.body, { childList: true, subtree: true });

    cleanups.push(() => {
      revealObserver?.disconnect();
      mutObs.disconnect();
    });
  }

  // 3. Subtle Desktop 3D Perspective Tilt + Metallic Spotlight on Product & Project Cards
  if (isFinePointer) {
    const tiltSelector = '.card-interactive, .card-hover';

    const handlePointerMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(tiltSelector);
      if (!target) return;
      // Never tilt if inside a 3D canvas viewport or modal
      if (target.closest('canvas')) return;

      target.classList.add('msf-tilt-card');
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const px = x / rect.width;
      const py = y / rect.height;

      // Subtle architectural tilt (max ±4.5deg) so it feels luxury, never gimmicky
      const rotY = ((px - 0.5) * 9).toFixed(2);
      const rotX = ((0.5 - py) * 9).toFixed(2);

      target.style.setProperty('--msf-mx', `${Math.round(px * 100)}%`);
      target.style.setProperty('--msf-my', `${Math.round(py * 100)}%`);
      target.style.transform = `perspective(1100px) rotateX(${rotX}deg) rotateY(${rotY}deg) translate3d(0, -4px, 0)`;
    };

    const handlePointerOut = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(tiltSelector);
      if (!target) return;
      const related = e.relatedTarget as Node | null;
      if (related && target.contains(related)) return;
      target.style.transform = '';
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerout', handlePointerOut, { passive: true });

    cleanups.push(() => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerout', handlePointerOut);
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

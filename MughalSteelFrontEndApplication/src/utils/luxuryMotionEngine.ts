/**
 * Mughal Steel Ultra-Fast 60fps 2D & 3D Motion Engine
 * - ZERO opacity:0 traps: every element is ALWAYS visible on reload & scroll.
 * - Debounced MutationObserver (zero typing/scroll jank).
 * - Never interferes with inputs, calculators, forms, tables, or 3D canvases.
 */

export function initLuxuryMotionEngine(): () => void {
  if (typeof window === 'undefined') return () => {};

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer =
    window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  const cleanups: Array<() => void> = [];

  // 1. Scroll Progress Gold Laser Bar (GPU scaleX via rAF)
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

  // 2. Ultra-Fast Scroll Reveal & Living Card Motion (Zero Opacity:0 Traps!)
  const ANIM_VARIANTS = ['msf-anim-up', 'msf-anim-zoom', 'msf-anim-left', 'msf-anim-right'];
  let revealObserver: IntersectionObserver | null = null;
  let debounceTimer = 0;

  if ('IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('msf-visible');
            revealObserver?.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: '80px 0px 80px 0px' }
    );

    const bindAllElements = () => {
      // Only target genuine sections, cards, and footers (NEVER form/calculator input cells!)
      const targets = document.querySelectorAll<HTMLElement>(
        'main section:not(#home), footer, article, .card-interactive, .card-hover, main .grid > div, main .grid > a, main .grid > button'
      );

      let cascadeIndex = 0;
      targets.forEach((el) => {
        if (el.dataset.msfAnimBound === '1') return;
        const cls = typeof el.className === 'string' ? el.className : '';
        const isLayoutColumn = /col-span-/.test(cls);
        const hasFormField = Boolean(el.querySelector('input, select, textarea, form, table, canvas'));

        // Never animate form inputs, calculator rows, 3D canvas containers, or layout columns
        if (
          el.closest('#home') ||
          el.closest('form') ||
          isLayoutColumn ||
          hasFormField ||
          el.offsetHeight < 50
        ) {
          el.dataset.msfAnimBound = '1';
          return;
        }
        el.dataset.msfAnimBound = '1';

        const isGridCard = Boolean(el.parentElement?.className?.includes('grid'));
        const variant = isGridCard
          ? ANIM_VARIANTS[cascadeIndex % 2]
          : ANIM_VARIANTS[cascadeIndex % ANIM_VARIANTS.length];

        el.classList.add(variant);
        el.style.setProperty('--msf-delay', `${(cascadeIndex % 5) * 45}ms`);
        cascadeIndex += 1;

        // Attach living wave float + 3D tilt ONLY to compact showcase cards
        if (
          isGridCard &&
          el.offsetHeight >= 110 &&
          el.offsetHeight <= 560 &&
          el.offsetWidth >= 150 &&
          el.offsetWidth <= 520
        ) {
          el.classList.add('msf-card-3d', 'msf-living-card');
          el.style.setProperty('--msf-float-dur', `${(5.0 + (cascadeIndex % 4) * 0.6).toFixed(2)}s`);
          el.style.setProperty('--msf-float-delay', `${((cascadeIndex % 5) * 0.5).toFixed(2)}s`);
        }

        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight + 80) {
          el.classList.add('msf-visible');
        } else {
          revealObserver?.observe(el);
        }
      });

      // Gentle living sway on badges & feature icon boxes
      const badges = document.querySelectorAll<HTMLElement>(
        'main [class*="rounded-full"][class*="border-brand-gold"]'
      );
      badges.forEach((b, i) => {
        if (b.dataset.msfBadgeBound === '1' || b.closest('canvas')) return;
        b.dataset.msfBadgeBound = '1';
        b.classList.add('msf-living-badge');
        b.style.animationDelay = `${(i % 4) * 0.45}s`;
      });

      const iconBoxes = document.querySelectorAll<HTMLElement>(
        'main .grid div[class*="w-10"][class*="h-10"], main .grid div[class*="w-12"][class*="h-12"]'
      );
      iconBoxes.forEach((box, i) => {
        if (box.dataset.msfIconBound === '1' || box.closest('canvas')) return;
        box.dataset.msfIconBound = '1';
        box.classList.add('msf-living-icon');
        box.style.animationDelay = `${(i % 5) * 0.35}s`;
      });
    };

    const scheduleBind = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(bindAllElements, 160);
    };

    requestAnimationFrame(bindAllElements);
    const mutObs = new MutationObserver(scheduleBind);
    mutObs.observe(document.body, { childList: true, subtree: true });

    cleanups.push(() => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      revealObserver?.disconnect();
      mutObs.disconnect();
    });
  }

  // 3. Lightweight Desktop 3D Perspective Card Tilt + Gold Spotlight
  if (isFinePointer) {
    const tiltSelector = '.msf-card-3d, .card-interactive, .card-hover';

    const handlePointerMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(tiltSelector);
      if (!target || target.querySelector('canvas, input, select, textarea')) return;

      const rect = target.getBoundingClientRect();
      if (rect.width < 80 || rect.height < 80) return;

      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotY = ((px - 0.5) * 14).toFixed(2);
      const rotX = ((0.5 - py) * 14).toFixed(2);

      target.style.setProperty('--msf-mx', `${Math.round(px * 100)}%`);
      target.style.setProperty('--msf-my', `${Math.round(py * 100)}%`);
      target.style.transform = `perspective(950px) rotateX(${rotX}deg) rotateY(${rotY}deg) translate3d(0, -6px, 10px) scale(1.012)`;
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

/**
 * Mughal Steel World-Class 2D & 3D Cinematic Motion Engine
 * Automatically animates EVERY section, grid card, image block, heading, and footer
 * across the entire site with staggered 3D entrances + live pointer-driven 3D card tilt.
 */

export function initLuxuryMotionEngine(): () => void {
  if (typeof window === 'undefined') return () => {};

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer =
    window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  const cleanups: Array<() => void> = [];

  // 1. Scroll Progress Gold Laser Bar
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

  // 2. Universal Scroll & Staggered 3D Entrance Observer
  const ANIM_VARIANTS = ['msf-anim-up', 'msf-anim-left', 'msf-anim-right', 'msf-anim-zoom'];
  let revealObserver: IntersectionObserver | null = null;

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
      { threshold: 0.04, rootMargin: '0px 0px -20px 0px' }
    );

    const bindAllElements = () => {
      // Animate every section, footer, article, and every card inside any Tailwind grid!
      const targets = document.querySelectorAll<HTMLElement>(
        'main section:not(#home), footer, article, .card-interactive, .card-hover, main .grid > div, main .grid > a, main .grid > button'
      );

      let cascadeIndex = 0;
      targets.forEach((el) => {
        if (el.dataset.msfAnimBound === '1') return;
        // Skip elements inside hero, 3D canvas, forms, inputs, or large layout columns
        const cls = typeof el.className === 'string' ? el.className : '';
        const isLayoutColumn = /col-span-/.test(cls);
        if (
          el.closest('#home') ||
          el.querySelector('canvas') ||
          el.offsetHeight < 36 ||
          isLayoutColumn
        ) {
          el.dataset.msfAnimBound = '1';
          return;
        }
        el.dataset.msfAnimBound = '1';

        const isGridCard = Boolean(el.parentElement?.className?.includes('grid'));
        const variant = isGridCard
          ? ANIM_VARIANTS[cascadeIndex % 2 === 0 ? 0 : 3]
          : ANIM_VARIANTS[cascadeIndex % ANIM_VARIANTS.length];

        el.classList.add(variant);
        const delayMs = (cascadeIndex % 6) * 65;
        el.style.setProperty('--msf-delay', `${delayMs}ms`);
        cascadeIndex += 1;

        // Only attach 3D tilt + living float wave to compact interactive cards (never to forms, inputs, tables, or big panels!)
        const hasInteractiveControls = Boolean(el.querySelector('input, select, textarea, form, table, canvas'));
        if (
          isGridCard &&
          !hasInteractiveControls &&
          el.offsetHeight >= 110 &&
          el.offsetHeight <= 560 &&
          el.offsetWidth >= 150 &&
          el.offsetWidth <= 520
        ) {
          el.classList.add('msf-card-3d', 'msf-living-card');
          el.style.setProperty('--msf-float-dur', `${(5.0 + (cascadeIndex % 4) * 0.65).toFixed(2)}s`);
          el.style.setProperty('--msf-float-delay', `${((cascadeIndex % 5) * 0.55).toFixed(2)}s`);
        }

        // Above-the-fold elements trigger smoothly on next frame so the user SEES them cascade in!
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.95) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              el.classList.add('msf-visible');
            });
          });
        } else {
          revealObserver?.observe(el);
        }
      });

      // Animate badges and feature icons with continuous living float/sway
      const badges = document.querySelectorAll<HTMLElement>(
        'main [class*="rounded-full"][class*="border-brand-gold"], main [class*="bg-brand-gold/15"][class*="rounded"]'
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

    requestAnimationFrame(bindAllElements);
    const mutObs = new MutationObserver(() => bindAllElements());
    mutObs.observe(document.body, { childList: true, subtree: true });

    cleanups.push(() => {
      revealObserver?.disconnect();
      mutObs.disconnect();
    });
  }

  // 3. Pronounced Desktop 3D Perspective Card Tilt + Dynamic Gold Specular Spotlight
  if (isFinePointer) {
    const tiltSelector = '.msf-card-3d, .card-interactive, .card-hover';

    const handlePointerMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(tiltSelector);
      if (!target || target.querySelector('canvas')) return;

      const rect = target.getBoundingClientRect();
      if (rect.width < 80 || rect.height < 80) return;

      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const px = x / rect.width;
      const py = y / rect.height;

      // Noticeable, silky luxury 3D tilt (±8.5 degrees) + elevation
      const rotY = ((px - 0.5) * 17).toFixed(2);
      const rotX = ((0.5 - py) * 17).toFixed(2);

      target.style.setProperty('--msf-mx', `${Math.round(px * 100)}%`);
      target.style.setProperty('--msf-my', `${Math.round(py * 100)}%`);
      target.style.transform = `perspective(950px) rotateX(${rotX}deg) rotateY(${rotY}deg) translate3d(0, -8px, 14px) scale(1.015)`;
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

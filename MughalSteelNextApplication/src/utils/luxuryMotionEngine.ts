/**
 * Mughal Steel Ultra-Fast 60fps 2D & 3D Motion Engine (Zero Forced Reflow Edition)
 * - ZERO synchronous layout reads interleaved with DOM writes (0ms forced reflow).
 * - ZERO opacity:0 traps or infinite non-composited box-shadow/border animations.
 * - Pure GPU-composited transform/opacity scroll progress + desktop pointer tilt.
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
  cleanups.push(() => {
    window.removeEventListener('scroll', onScroll);
    if (rafScroll) cancelAnimationFrame(rafScroll);
  });

  if (prefersReduced) {
    return () => cleanups.forEach((fn) => fn());
  }

  // 2. Desktop-only GPU Perspective Card Tilt (Zero startup DOM thrashing!)
  if (isFinePointer) {
    const tiltSelector = '.card-interactive, .card-hover';
    let activeTiltedEl: HTMLElement | null = null;
    let rafTilt = 0;
    let pendingEvent: PointerEvent | null = null;

    const resetTilt = (el: HTMLElement | null) => {
      if (!el) return;
      el.removeAttribute('data-msf-tilting');
      el.style.transform = '';
    };

    const processTilt = () => {
      rafTilt = 0;
      const e = pendingEvent;
      pendingEvent = null;
      if (!e) return;

      const rawTarget = e.target as HTMLElement | null;
      if (
        !rawTarget ||
        rawTarget.closest('canvas') ||
        rawTarget.closest('[role="dialog"]') ||
        rawTarget.closest('#home') ||
        rawTarget.closest('header')
      ) {
        if (activeTiltedEl) {
          resetTilt(activeTiltedEl);
          activeTiltedEl = null;
        }
        return;
      }

      const candidate = rawTarget.closest<HTMLElement>(tiltSelector);
      if (!candidate || candidate.querySelector('canvas')) {
        if (activeTiltedEl) {
          resetTilt(activeTiltedEl);
          activeTiltedEl = null;
        }
        return;
      }

      const rect = candidate.getBoundingClientRect();
      if (rect.width < 90 || rect.height < 65 || rect.width > 900 || rect.height > 800) {
        return;
      }

      if (activeTiltedEl && activeTiltedEl !== candidate) {
        resetTilt(activeTiltedEl);
      }
      activeTiltedEl = candidate;
      candidate.setAttribute('data-msf-tilting', '1');

      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const rotY = ((px - 0.5) * 10).toFixed(2);
      const rotX = ((0.5 - py) * 10).toFixed(2);
      candidate.style.transform = `perspective(950px) rotateX(${rotX}deg) rotateY(${rotY}deg) translate3d(0, -4px, 0)`;
    };

    const handlePointerMove = (e: PointerEvent) => {
      pendingEvent = e;
      if (!rafTilt) rafTilt = requestAnimationFrame(processTilt);
    };

    const handlePointerLeaveWindow = () => {
      resetTilt(activeTiltedEl);
      activeTiltedEl = null;
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('blur', handlePointerLeaveWindow);
    document.addEventListener('mouseleave', handlePointerLeaveWindow);

    cleanups.push(() => {
      if (rafTilt) cancelAnimationFrame(rafTilt);
      resetTilt(activeTiltedEl);
      document.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('blur', handlePointerLeaveWindow);
      document.removeEventListener('mouseleave', handlePointerLeaveWindow);
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

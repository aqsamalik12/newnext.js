/**
 * Easy Slide In Animation Observer (Zero Forced Reflow Edition)
 * Uses pure IntersectionObserver with zero offsetWidth/getBoundingClientRect thrashing.
 */

let observerInstance: IntersectionObserver | null = null;

export function initEasySlideInObserver(): () => void {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
    return () => {};
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return () => {};
  }

  if (observerInstance) {
    observerInstance.disconnect();
    observerInstance = null;
  }

  observerInstance = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        el.classList.add('in-view');
        observerInstance?.unobserve(el);
      }
    },
    {
      threshold: 0.05,
      rootMargin: '0px 0px -20px 0px',
    }
  );

  const headings = document.querySelectorAll<HTMLElement>(
    'main section:not(#home) h2, main section:not(#home) h3'
  );
  headings.forEach((heading) => {
    if (!heading.classList.contains('in-view')) {
      heading.classList.add('easy-slide-in');
      observerInstance?.observe(heading);
    }
  });

  return () => {
    observerInstance?.disconnect();
    observerInstance = null;
  };
}

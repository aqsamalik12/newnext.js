/**
 * Easy Slide In Animation Observer + Mughal Steel Welding Sparks Title Sweep
 * Applies smooth reveal animation and dispatches 'msf:title-weld' welding spark bursts across titles.
 */

let observerInstance: IntersectionObserver | null = null;
let mutationObserverInstance: MutationObserver | null = null;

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
  if (mutationObserverInstance) {
    mutationObserverInstance.disconnect();
    mutationObserverInstance = null;
  }

  observerInstance = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (el.closest('#home')) {
          el.classList.remove('in-view');
          continue;
        }

        if (entry.isIntersecting) {
          el.classList.add('in-view');

          // Emit industrial welding sparks sweep across major titles as they enter view
          if (['H1', 'H2', 'H3'].includes(el.tagName)) {
            const now = Date.now();
            const lastSpark = Number(el.dataset.msfLastSpark || '0');
            if (now - lastSpark > 2400) {
              el.dataset.msfLastSpark = String(now);
              const rect = el.getBoundingClientRect();
              if (rect.width > 40 && rect.top >= 0 && rect.top < window.innerHeight) {
                window.dispatchEvent(
                  new CustomEvent('msf:title-weld', {
                    detail: {
                      left: rect.left,
                      right: rect.right,
                      top: rect.top,
                      height: rect.height,
                      tag: el.tagName,
                    },
                  })
                );
              }
            }
          }
        } else {
          el.classList.remove('in-view');
        }
      }
    },
    {
      threshold: 0.05,
      rootMargin: '0px 0px -20px 0px',
    }
  );

  const observeHeadings = () => {
    try {
      const headings = document.querySelectorAll<HTMLElement>(
        'main h1, main h2, main h3, .heading-spaced, [data-heading="true"]'
      );
      headings.forEach((heading) => {
        if (!heading.closest('#home')) {
          heading.classList.add('easy-slide-in');
          observerInstance?.observe(heading);
        }
      });
    } catch {}
  };

  // Run on next frame + spark the Hero H1 title cleanly
  requestAnimationFrame(() => {
    observeHeadings();
    const heroH1 = document.querySelector<HTMLElement>('#home h1');
    if (heroH1 && heroH1.dataset.msfHeroSparked !== '1') {
      heroH1.dataset.msfHeroSparked = '1';
      window.setTimeout(() => {
        const rect = heroH1.getBoundingClientRect();
        if (rect.width > 40 && rect.top >= 0 && rect.top < window.innerHeight) {
          window.dispatchEvent(
            new CustomEvent('msf:title-weld', {
              detail: {
                left: rect.left,
                right: rect.right,
                top: rect.top,
                height: rect.height,
                tag: 'H1',
              },
            })
          );
        }
      }, 450);
    }
  });

  try {
    mutationObserverInstance = new MutationObserver(() => {
      observeHeadings();
    });
    mutationObserverInstance.observe(document.body, {
      childList: true,
      subtree: true,
    });
  } catch {}

  return () => {
    observerInstance?.disconnect();
    observerInstance = null;
    mutationObserverInstance?.disconnect();
    mutationObserverInstance = null;
  };
}

'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Header } from './Header';
import { Footer } from './Footer';
import { useTheme } from '@/context/ThemeContext';
import { useData } from '@/context/DataContext';

const CartDrawer = dynamic(() => import('./CartDrawer').then((m) => ({ default: m.CartDrawer })), {
  ssr: false,
});
const MughalChatbot = dynamic(() => import('../chat/MughalChatbot').then((m) => ({ default: m.MughalChatbot })), {
  ssr: false,
});
const LuxuryMotionChrome = dynamic(
  () => import('../common/LuxuryMotionChrome').then((m) => ({ default: m.LuxuryMotionChrome })),
  { ssr: false }
);

const AUTH_PATHS = [
  '/login',
  '/register',
  '/signin',
  '/signup',
  '/customer/login',
  '/admin/login',
  '/forgot-password',
  '/reset-password',
  '/admin/reset-password',
];

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { isDark } = useTheme();
  const { settings } = useData();
  const [idleReady, setIdleReady] = useState(false);

  const isHomePage = pathname === '/';
  const isAdminPage =
    pathname.startsWith('/admin') &&
    !pathname.startsWith('/admin/login') &&
    !pathname.startsWith('/admin/reset-password');
  const isAuthPage = AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));
  const showNav = !isAdminPage && !isAuthPage;
  const showAnnouncement = showNav && settings?.showEmergencyBanner && settings?.emergencyBannerText;

  // Mount non-critical floating widgets & scroll observers AFTER initial paint/hydration
  // so FCP, LCP, and TBT remain blazing fast on both Mobile and Desktop.
  useEffect(() => {
    if (isAdminPage || isAuthPage) return;
    let cancelled = false;
    let cleanupObserver: (() => void) | undefined;
    let cleanupMotion: (() => void) | undefined;

    const startEnhancements = async () => {
      if (cancelled) return;
      setIdleReady(true);
      try {
        const [{ scheduleIdlePrefetch }, { initEasySlideInObserver }, { initLuxuryMotionEngine }] =
          await Promise.all([
            import('@/utils/prefetchRoutes'),
            import('@/utils/easySlideInObserver'),
            import('@/utils/luxuryMotionEngine'),
          ]);
        if (cancelled) return;
        scheduleIdlePrefetch();
        cleanupObserver = initEasySlideInObserver();
        cleanupMotion = initLuxuryMotionEngine();
      } catch {}
    };

    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) {
        (window as any).requestIdleCallback(() => void startEnhancements(), { timeout: 2000 });
      } else {
        void startEnhancements();
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanupObserver?.();
      cleanupMotion?.();
    };
  }, [pathname, isAdminPage, isAuthPage]);

  return (
    <div
      className={`flex flex-col min-h-screen transition-colors duration-300 font-sans ${
        isHomePage ? 'page-is-home' : 'page-is-other'
      } ${
        isDark
          ? 'bg-brand-dark text-stone-100 selection:bg-brand-gold selection:text-brand-dark'
          : 'bg-[#F8F9FA] text-slate-800 selection:bg-brand-gold selection:text-slate-900'
      }`}
    >
      {showAnnouncement && (
        <div className="w-full bg-brand-gold text-brand-dark text-[11px] sm:text-xs font-heading font-bold tracking-wide text-center px-4 py-2">
          {settings.emergencyBannerText}
        </div>
      )}

      {showNav && idleReady && <LuxuryMotionChrome />}
      {showNav && <Header />}
      {showNav && idleReady && <CartDrawer />}

      <main className={`flex-grow ${isHomePage ? 'page-is-home-main' : 'page-is-other-main'}`}>
        <div key={pathname} className={isAdminPage || isHomePage ? '' : 'msf-page-transition'}>
          {children}
        </div>
      </main>

      {showNav && idleReady && settings?.showChatbot !== false && <MughalChatbot />}
      {showNav && <Footer />}
    </div>
  );
}

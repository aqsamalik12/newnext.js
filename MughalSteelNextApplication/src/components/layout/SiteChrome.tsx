'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Header } from './Header';
import { Footer } from './Footer';
import { CartDrawer } from './CartDrawer';
import { MughalChatbot } from '../chat/MughalChatbot';
import { useTheme } from '@/context/ThemeContext';
import { useData } from '@/context/DataContext';
import { scheduleIdlePrefetch } from '@/utils/prefetchRoutes';
import { initEasySlideInObserver } from '@/utils/easySlideInObserver';
import { initLuxuryMotionEngine } from '@/utils/luxuryMotionEngine';
import { LuxuryMotionChrome } from '../common/LuxuryMotionChrome';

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

  const isHomePage = pathname === '/';
  const isAdminPage =
    pathname.startsWith('/admin') &&
    !pathname.startsWith('/admin/login') &&
    !pathname.startsWith('/admin/reset-password');
  const isAuthPage = AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));
  const showNav = !isAdminPage && !isAuthPage;
  const showAnnouncement = showNav && settings?.showEmergencyBanner && settings?.emergencyBannerText;

  useEffect(() => {
    if (isAdminPage || isAuthPage) return;
    scheduleIdlePrefetch();
    const cleanupObserver = initEasySlideInObserver();
    const cleanupMotion = initLuxuryMotionEngine();
    return () => {
      cleanupObserver();
      cleanupMotion();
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

      {showNav && <LuxuryMotionChrome />}
      {showNav && <Header />}
      {showNav && <CartDrawer />}

      <main className={`flex-grow ${isHomePage ? 'page-is-home-main' : 'page-is-other-main'}`}>
        <div key={pathname} className={isAdminPage ? '' : 'msf-page-transition'}>
          {children}
        </div>
      </main>

      {showNav && settings?.showChatbot !== false && <MughalChatbot />}
      {showNav && <Footer />}
    </div>
  );
}

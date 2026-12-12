'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AppSplash } from '@/components/Providers';
import { stashNavigationState } from '@/lib/router';

function useRedirectWhen(condition: boolean, target: string, state?: any) {
  const router = useRouter();
  const pathname = usePathname() || '/';

  useEffect(() => {
    if (!condition) return;
    if (state !== undefined) stashNavigationState(target, state);
    router.replace(target);
  }, [condition, router, target, state, pathname]);
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const pathname = usePathname() || '/';

  useRedirectWhen(!isLoading && !isAuthenticated, '/login', { from: pathname });

  if (isLoading) return <AppSplash />;
  if (!isAuthenticated) return <AppSplash />;
  return <>{children}</>;
}

export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const pathname = usePathname() || '/';
  const router = useRouter();

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    if (isAdmin) {
      router.replace('/admin');
      return;
    }

    let destination = '/account';
    try {
      const raw = sessionStorage.getItem('mfg_nav_state:/login') || sessionStorage.getItem('mfg_nav_state:/customer/login');
      const parsed = raw ? JSON.parse(raw) : null;
      const from = parsed?.from;
      if (typeof from === 'string' && !['/login', '/register', '/signin', '/customer/login'].includes(from)) {
        destination = from;
      } else if (from?.pathname) {
        destination = from.pathname;
      }
    } catch {
      /* ignore */
    }
    router.replace(destination);
  }, [isAuthenticated, isAdmin, isLoading, router, pathname]);

  if (isLoading) return <AppSplash />;
  if (isAuthenticated) return <AppSplash />;
  return <>{children}</>;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const router = useRouter();

  let hasAdmin = isAdmin;
  if (!hasAdmin && typeof window !== 'undefined') {
    try {
      const savedUser = JSON.parse(localStorage.getItem('ic_user') || '{}');
      if (savedUser?.isAdmin === true || savedUser?.role === 'admin' || savedUser?.role === 'SuperAdmin') {
        hasAdmin = true;
      }
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) router.replace('/admin/login');
    else if (!hasAdmin) router.replace('/account');
  }, [isLoading, isAuthenticated, hasAdmin, router]);

  if (isLoading) return <AppSplash />;
  if (!isAuthenticated) return <AppSplash />;
  if (!hasAdmin) return <AppSplash />;
  return <>{children}</>;
}

'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { ThemeProvider } from '@/context/ThemeContext';
import { DataProvider } from '@/context/DataContext';
import { BrandingProvider } from '@/context/BrandingContext';
import { CurrencyProvider } from '@/context/CurrencyContext';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { WishlistProvider } from '@/context/WishlistContext';

export function AppSplash() {
  return (
    <div className="min-h-screen bg-brand-dark flex flex-col items-center justify-center text-center p-6 font-sans">
      <div className="relative mb-6">
        <div className="w-16 h-16 border-2 border-brand-gold/20 border-t-brand-gold rounded-full animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full bg-brand-gold/10 flex items-center justify-center">
            <span className="text-brand-gold text-xs font-bold font-serif">MS</span>
          </div>
        </div>
      </div>
      <h2 className="text-stone-200 font-serif text-lg tracking-widest uppercase">MUGHAL STEEL</h2>
      <p className="text-stone-500 text-xs font-mono uppercase tracking-widest mt-1">
        Initializing Secure Session...
      </p>
    </div>
  );
}

/**
 * The whole storefront is a localStorage/IndexedDB-first application, so it is
 * intentionally mounted on the client only. This keeps server rendering from
 * touching browser storage while still giving us Next.js routing and builds.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return <AppSplash />;

  return (
    <ThemeProvider>
      <DataProvider>
        <BrandingProvider>
          <CurrencyProvider>
            <AuthProvider>
              <CartProvider>
                <WishlistProvider>
                  <Suspense fallback={<AppSplash />}>{children}</Suspense>
                </WishlistProvider>
              </CartProvider>
            </AuthProvider>
          </CurrencyProvider>
        </BrandingProvider>
      </DataProvider>
    </ThemeProvider>
  );
}

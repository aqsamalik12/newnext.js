'use client';

import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { useData } from './DataContext';
import type { WebsiteSettings } from '../types';

/**
 * Applies every branding/theme setting to the live document.
 * Colors are written as RGB channel triplets so Tailwind's opacity modifiers
 * (bg-brand-gold/40, etc.) keep working while remaining fully customizable.
 */
function hexToRgbChannels(value?: string): string | null {
  if (!value) return null;
  const raw = value.trim();
  const hex = raw.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return `${parseInt(hex[0] + hex[0], 16)} ${parseInt(hex[1] + hex[1], 16)} ${parseInt(hex[2] + hex[2], 16)}`;
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return `${parseInt(hex.slice(0, 2), 16)} ${parseInt(hex.slice(2, 4), 16)} ${parseInt(hex.slice(4, 6), 16)}`;
  }
  const rgb = raw.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb) return `${rgb[1]} ${rgb[2]} ${rgb[3]}`;
  return null;
}

const COLOR_VARS: Array<[keyof WebsiteSettings, string]> = [
  ['brandGold', '--brand-gold'],
  ['brandGoldDark', '--brand-gold-dark'],
  ['brandGoldLight', '--brand-gold-light'],
  ['brandGoldMetallic', '--brand-gold-metallic'],
  ['brandDark', '--brand-dark'],
  ['brandNavy', '--brand-navy'],
  ['brandMedium', '--brand-medium'],
  ['brandLight', '--brand-light'],
];

const FONT_WEIGHTS = 'wght@300;400;500;600;700;800';

interface BrandingContextValue {
  companyName: string;
  shortName: string;
  subName: string;
  tagline: string;
  logoUrl: string;
  footerLogoUrl: string;
}

const BrandingContext = createContext<BrandingContextValue | undefined>(undefined);

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const { settings } = useData();

  const value = useMemo<BrandingContextValue>(() => {
    const companyName = settings?.companyName || 'Mughal Steel Fabrication';
    const shortName =
      settings?.brandShortName ||
      companyName.replace(/fabrication/i, '').trim().toUpperCase() ||
      companyName.toUpperCase();
    return {
      companyName,
      shortName,
      subName: settings?.brandSubName || 'FABRICATION',
      tagline: settings?.tagline || 'Premium Architectural Steel Fabrication',
      logoUrl: settings?.logoUrl || '/mughal-steel-logo.png',
      footerLogoUrl: settings?.footerLogoUrl || settings?.logoUrl || '/mughal-steel-logo.png',
    };
  }, [settings]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    for (const [key, cssVar] of COLOR_VARS) {
      const channels = hexToRgbChannels(settings?.[key] as string | undefined);
      if (channels) root.style.setProperty(cssVar, channels);
    }

    const heading = settings?.headingFont || 'Plus Jakarta Sans';
    const body = settings?.bodyFont || 'Inter';
    const isDefaultFonts =
      heading.toLowerCase() === 'plus jakarta sans' && body.toLowerCase() === 'inter';

    // Default fonts are self-hosted via next/font/google in RootLayout with zero network latency.
    // Only override CSS variables and load external Google Fonts if admin explicitly customized them.
    if (!isDefaultFonts) {
      root.style.setProperty('--font-heading', `"${heading}"`);
      root.style.setProperty('--font-body', `"${body}"`);
      root.style.setProperty(
        '--font-serif',
        `"${/playfair|cinzel|lora|serif|dm serif/i.test(heading) ? heading : 'Playfair Display'}"`
      );

      try {
        const families = Array.from(new Set([heading, body]));
        const href =
          'https://fonts.googleapis.com/css2?' +
          families.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:${FONT_WEIGHTS}`).join('&') +
          '&display=swap';

        let link = document.getElementById('mfg-dynamic-fonts') as HTMLLinkElement | null;
        if (!link) {
          link = document.createElement('link');
          link.id = 'mfg-dynamic-fonts';
          link.rel = 'stylesheet';
          document.head.appendChild(link);
        }
        if (link.href !== href) link.href = href;
      } catch {
        /* font loading is best-effort */
      }
    }

    const favicon = settings?.faviconUrl;
    if (favicon) {
      let icon = document.querySelector("link[rel='icon']") as HTMLLinkElement | null;
      if (!icon) {
        icon = document.createElement('link');
        icon.rel = 'icon';
        document.head.appendChild(icon);
      }
      icon.href = favicon;
    }

    const themeMeta = document.querySelector("meta[name='theme-color']") as HTMLMetaElement | null;
    if (themeMeta) themeMeta.content = settings?.brandDark || '#070b12';

    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  }, [settings]);

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  const ctx = useContext(BrandingContext);
  if (!ctx) {
    return {
      companyName: 'Mughal Steel Fabrication',
      shortName: 'MUGHAL STEEL',
      subName: 'FABRICATION',
      tagline: 'Premium Architectural Steel Fabrication',
      logoUrl: '/mughal-steel-logo.png',
      footerLogoUrl: '/mughal-steel-logo.png',
    };
  }
  return ctx;
}

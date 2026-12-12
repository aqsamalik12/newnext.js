import { useEffect } from 'react';

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  type?: string;
  structuredData?: Record<string, any>;
}

const DEFAULT_TITLE = 'Mughal Steel Fabrication | Steel Doors, Gates & Custom Fabrication';
const DEFAULT_DESC = 'Custom steel fabrication, laser-cut main gates, wrought iron railings, architectural stairs, stainless steel structures, and CNC works across Islamabad and Rawalpindi.';
const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80';
const BASE_URL = 'https://mughalsteelfabrication.com';

function readBrandSettings(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem('mfg_settings') || '{}') || {};
  } catch {
    return {};
  }
}

export function useSEO({
  title,
  description,
  keywords,
  image = DEFAULT_IMAGE,
  url,
  type = 'website',
  structuredData
}: SEOProps = {}) {
  useEffect(() => {
    const settings = readBrandSettings();
    const brandName = settings.companyName || 'Mughal Steel Fabrication';
    const defaultTitle = settings.metaTitle || DEFAULT_TITLE;
    const defaultDesc = settings.metaDescription || DEFAULT_DESC;
    const finalDescription = description || defaultDesc;

    // 1. Title
    const finalTitle = title
      ? (title.includes(brandName) ? title : `${title} | ${brandName}`)
      : defaultTitle;
    document.title = finalTitle;

    // Next.js re-applies its static layout metadata after hydration. Keep the
    // runtime (admin-managed) title authoritative for the lifetime of the page.
    const titleGuard = new MutationObserver(() => {
      if (document.title !== finalTitle) document.title = finalTitle;
    });
    titleGuard.observe(document.head, { childList: true, subtree: true, characterData: true });

    // 2. Helper to set or create meta tags
    const setMetaTag = (attrName: string, attrVal: string, content: string) => {
      let element = document.querySelector(`meta[${attrName}="${attrVal}"]`) as HTMLMetaElement | null;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attrName, attrVal);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    // Standard metadata
    setMetaTag('name', 'description', finalDescription);
    if (keywords) setMetaTag('name', 'keywords', keywords);

    // Open Graph
    setMetaTag('property', 'og:title', finalTitle);
    setMetaTag('property', 'og:description', finalDescription);
    setMetaTag('property', 'og:image', image);
    setMetaTag('property', 'og:type', type);
    if (url) {
      setMetaTag('property', 'og:url', url.startsWith('http') ? url : `${BASE_URL}${url}`);
    }

    // Twitter Card
    setMetaTag('property', 'twitter:title', finalTitle);
    setMetaTag('property', 'twitter:description', finalDescription);
    setMetaTag('property', 'twitter:image', image);

    // Canonical link
    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', url ? (url.startsWith('http') ? url : `${BASE_URL}${url}`) : BASE_URL);

    // Structured Data JSON-LD
    let scriptTag: HTMLScriptElement | null = null;
    if (structuredData) {
      scriptTag = document.createElement('script');
      scriptTag.type = 'application/ld+json';
      scriptTag.text = JSON.stringify(structuredData);
      scriptTag.id = 'page-structured-data';

      const existing = document.getElementById('page-structured-data');
      if (existing) existing.remove();
      document.head.appendChild(scriptTag);
    }

    return () => {
      titleGuard.disconnect();
      if (scriptTag && scriptTag.parentNode) scriptTag.parentNode.removeChild(scriptTag);
    };
  }, [title, description, keywords, image, url, type, structuredData]);
}

import type { Metadata, Viewport } from 'next';
import './globals.css';
import '../src/styles/luxuryMotion.css';
import { Providers } from '@/components/Providers';
import { SiteChrome } from '@/components/layout/SiteChrome';

export const metadata: Metadata = {
  title: {
    default: 'Mughal Steel Fabrication | Steel Doors, Gates & Custom Fabrication',
    template: '%s | Mughal Steel Fabrication',
  },
  description:
    'Custom steel fabrication, laser-cut main gates, wrought iron, architectural stairs, stainless glass railings, and aluminum works. Calculate sizes, try at home, and get instant WhatsApp quotation.',
  keywords: [
    'Mughal Steel Fabrication',
    'steel gates',
    'laser cut gates',
    'wrought iron railing',
    'stainless steel stairs',
    'modern gates Pakistan',
    'Lahore steel fabrication',
    'Islamabad gates',
  ],
  authors: [{ name: 'Mughal Steel Fabrication' }],
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#070C15',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="icon" type="image/png" href="/mughal-steel-logo.png" />
        <link rel="apple-touch-icon" href="/mughal-steel-logo.png" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="dns-prefetch" href="https://fonts.gstatic.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-brand-dark text-stone-100 font-sans antialiased selection:bg-brand-gold selection:text-black">
        <Providers>
          <SiteChrome>{children}</SiteChrome>
        </Providers>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans, Playfair_Display } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/Providers';
import { SiteChrome } from '@/components/layout/SiteChrome';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-heading',
  display: 'swap',
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-serif',
  display: 'swap',
});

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
    <html
      lang="en"
      className={`dark ${inter.variable} ${plusJakartaSans.variable} ${playfairDisplay.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="icon" type="image/png" href="/mughal-steel-logo.png" />
        <link rel="apple-touch-icon" href="/mughal-steel-logo.png" />
        <link rel="preload" as="image" href="/videos/hero_poster_1.jpg" fetchPriority="high" />
      </head>
      <body className="bg-brand-dark text-stone-100 font-sans antialiased selection:bg-brand-gold selection:text-black">
        <Providers>
          <SiteChrome>{children}</SiteChrome>
        </Providers>
      </body>
    </html>
  );
}

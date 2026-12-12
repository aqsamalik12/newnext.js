/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          dark: 'rgb(var(--brand-dark) / <alpha-value>)',
          navy: 'rgb(var(--brand-navy) / <alpha-value>)',
          medium: 'rgb(var(--brand-medium) / <alpha-value>)',
          light: 'rgb(var(--brand-light) / <alpha-value>)',
          steel: 'rgb(var(--brand-steel) / <alpha-value>)',
          'steel-light': 'rgb(var(--brand-steel-light) / <alpha-value>)',
          gold: 'rgb(var(--brand-gold) / <alpha-value>)',
          'gold-dark': 'rgb(var(--brand-gold-dark) / <alpha-value>)',
          'gold-light': 'rgb(var(--brand-gold-light) / <alpha-value>)',
          'gold-metallic': 'rgb(var(--brand-gold-metallic) / <alpha-value>)',
          stone: '#FAF9F6',
          'stone-medium': '#E7E5E4',
          'stone-dark': '#44403C',
        },
      },
      fontFamily: {
        heading: ['var(--font-heading)', 'sans-serif'],
        serif: ['var(--font-serif)', 'Georgia', 'serif'],
        sans: ['var(--font-body)', 'sans-serif'],
      },
      boxShadow: {
        premium: '0 20px 40px -15px rgba(0, 0, 0, 0.7)',
        'premium-gold': '0 10px 30px -10px rgba(var(--brand-gold) / 0.3)',
        'premium-hover': '0 30px 60px -15px rgba(var(--brand-gold) / 0.2)',
        'glow-gold': '0 0 25px rgba(var(--brand-gold) / 0.35)',
      },
      keyframes: {
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translate3d(0, 20px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(200%)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.85', transform: 'scale(1.02)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
          '50%': { transform: 'translate3d(0, -6px, 0)' },
        },
        marquee: {
          '0%': { transform: 'translate3d(0, 0, 0)' },
          '100%': { transform: 'translate3d(-50%, 0, 0)' },
        },
      },
      animation: {
        'fade-in-up': 'fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'fade-in': 'fadeIn 0.5s ease-out forwards',
        shimmer: 'shimmer 2.5s infinite',
        'pulse-glow': 'pulseGlow 3s ease-in-out infinite',
        'float-slow': 'floatSlow 5s ease-in-out infinite',
        marquee: 'marquee 35s linear infinite',
      },
    },
  },
  plugins: [],
};

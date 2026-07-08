import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#0E0F12', // page background
          900: '#131519',
          850: '#191B20', // cards
          800: '#20232A',
          700: '#2A2E37',
          600: '#3A3F4B',
        },
        amber: {
          DEFAULT: '#F5A623',
          400: '#FFB93E',
          500: '#F5A623',
          600: '#D98A0B',
        },
        good: '#22C55E',
        soon: '#F59E0B',
        over: '#EF4444',
        stored: '#64748B',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
      borderRadius: { xl: '0.9rem', '2xl': '1.25rem' },
      boxShadow: {
        card: '0 1px 2px rgba(0,0,0,0.4), 0 8px 24px -12px rgba(0,0,0,0.6)',
        glow: '0 0 0 1px rgba(245,166,35,0.25), 0 8px 30px -8px rgba(245,166,35,0.25)',
      },
    },
  },
  plugins: [],
};
export default config;

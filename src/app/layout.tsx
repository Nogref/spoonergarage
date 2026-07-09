import type { Metadata, Viewport } from 'next';
import './globals.css';
import { TopBar } from '@/components/top-bar';
import { SwRegister } from '@/components/sw-register';

export const metadata: Metadata = {
  title: 'The Spooner Garage',
  description: 'Fleet maintenance, logs & reminders for the Spooner family vehicles.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Spooner Garage',
  },
  icons: {
    icon: '/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#0E0F12',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <SwRegister />
        <TopBar />
        <main className="app-main mx-auto max-w-6xl pt-6">{children}</main>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import './globals.css';
import { TopBar } from '@/components/top-bar';
import { getCurrentUser } from '@/lib/auth';
import { withBase } from '@/lib/base-path';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'The Spooner Garage',
  description: 'Fleet maintenance, logs & reminders for the Spooner family vehicles.',
  icons: { icon: withBase('/icon-192.png') },
};

export const viewport: Viewport = {
  themeColor: '#0E0F12',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="en" className="dark">
      <body>
        <TopBar />
        <main className="app-main mx-auto max-w-6xl pt-6">
          {user ? (
            children
          ) : (
            <div className="card mx-auto max-w-md p-6 text-center">
              <h1 className="text-lg font-bold text-white">Open the Garage from Home Assistant</h1>
              <p className="mt-2 text-sm text-slate-400">
                Spooner Garage signs you in with your Home Assistant account. Open it from the <b>Garage</b> item in
                the Home Assistant sidebar (or the Companion app).
              </p>
            </div>
          )}
        </main>
      </body>
    </html>
  );
}

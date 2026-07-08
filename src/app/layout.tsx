import type { Metadata } from 'next';
import './globals.css';
import { TopBar } from '@/components/top-bar';

export const metadata: Metadata = {
  title: 'The Spooner Garage',
  description: 'Fleet maintenance, logs & reminders for the Spooner family vehicles.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <TopBar />
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}

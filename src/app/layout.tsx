import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';
import '../styles/hanex-tokens.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { MotionProvider } from '@/ui/motion-provider';
import { PwaRegister } from '@/ui/pwa-register';

export const metadata: Metadata = {
  title: { default: 'HANEX · SYCLOX', template: '%s · HANEX' },
  description: 'Plataforma modular de gestión industrial de HANEX.',
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: '/favicon.ico?v=2', sizes: 'any' },
      { url: '/icon-32.png?v=2', type: 'image/png', sizes: '32x32' },
      { url: '/icon-192.png?v=2', type: 'image/png', sizes: '192x192' },
    ],
    shortcut: '/favicon.ico?v=2',
    apple: '/icon-192.png?v=2',
  },
};

export const viewport: Viewport = { themeColor: '#191A17', colorScheme: 'light' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-PE">
      <body>
        <MotionProvider>
          <PwaRegister />
          {children}
        </MotionProvider>
      </body>
    </html>
  );
}

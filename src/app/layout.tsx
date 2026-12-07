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
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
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

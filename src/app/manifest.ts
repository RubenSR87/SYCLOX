import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'HANEX · Plataforma de gestión industrial',
    short_name: 'HANEX',
    description: 'Gestión industrial, cotización y trazabilidad de componentes.',
    start_url: '/',
    lang: 'es-PE',
    display: 'standalone',
    background_color: '#F3F4F6',
    theme_color: '#111111',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

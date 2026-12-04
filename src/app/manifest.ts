import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'SYCLOX · Gestión industrial de HANEX',
    short_name: 'SYCLOX',
    description: 'Producción y trazabilidad industrial de HANEX.',
    start_url: '/',
    lang: 'es-PE',
    display: 'standalone',
    background_color: '#F4EEE5',
    theme_color: '#191A17',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

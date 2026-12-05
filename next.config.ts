import type { NextConfig } from 'next';

const privateNoStoreHeaders = [
  { key: 'Cache-Control', value: 'private, no-store' },
];

const config: NextConfig = {
  devIndicators: false,
  experimental: { authInterrupts: true },
  async headers() {
    return [
      { source: '/modulos', headers: privateNoStoreHeaders },
      { source: '/modulos/:path*', headers: privateNoStoreHeaders },
      { source: '/inicio/:path*', headers: privateNoStoreHeaders },
      { source: '/catalogo/:path*', headers: privateNoStoreHeaders },
      { source: '/comercial/:path*', headers: privateNoStoreHeaders },
      { source: '/produccion/:path*', headers: privateNoStoreHeaders },
      { source: '/calidad/:path*', headers: privateNoStoreHeaders },
      { source: '/materiales/:path*', headers: privateNoStoreHeaders },
      { source: '/posventa/:path*', headers: privateNoStoreHeaders },
      { source: '/administracion/:path*', headers: privateNoStoreHeaders },
      { source: '/finanzas/:path*', headers: privateNoStoreHeaders },
      { source: '/portal/:path*', headers: privateNoStoreHeaders },
      { source: '/api/:path*', headers: privateNoStoreHeaders },
    ];
  },
};

export default config;

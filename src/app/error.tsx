'use client';

import Link from 'next/link';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="error-page">
    <h1>No se pudo cargar esta vista</h1>
    <p className="muted">Puedes reintentar o volver a tus módulos.</p>
    <div className="actions">
      <button type="button" className="button button--primary" onClick={reset}>Reintentar</button>
      <Link className="button button--secondary" href="/modulos">Volver a módulos</Link>
    </div>
  </main>;
}

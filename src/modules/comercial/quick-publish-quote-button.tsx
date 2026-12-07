'use client';

import { Globe } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

export function QuickPublishQuoteButton({
  cotizacionId,
  versionId,
  codigo,
}: {
  cotizacionId: string;
  versionId: string;
  codigo: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemRef = useRef<string | null>(null);

  async function handlePublish() {
    setBusy(true);
    setError(null);
    if (!idemRef.current) idemRef.current = crypto.randomUUID();
    try {
      const response = await fetch(
        `/api/v1/cotizaciones/${encodeURIComponent(cotizacionId)}/versiones/${encodeURIComponent(versionId)}/publicaciones`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': idemRef.current },
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { detail?: string } | null;
        setError(body?.detail ?? `No se pudo publicar ${codigo}.`);
        return;
      }
      idemRef.current = null;
      router.refresh();
    } catch {
      setError('Error de conexión.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
      <button
        type="button"
        className="button button--primary"
        disabled={busy}
        onClick={() => void handlePublish()}
      >
        <Globe size={15} aria-hidden="true" />
        {busy ? 'Publicando...' : 'Publicar al cliente'}
      </button>
      {error && <span className="access-error">{error}</span>}
    </div>
  );
}

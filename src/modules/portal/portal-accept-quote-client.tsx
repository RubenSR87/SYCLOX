'use client';

import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ButtonLink, Callout, Status, type Tone } from '@/ui/primitives';
import type { EstadoPedidoPublico } from './portal-service';

function pedidoTone(estado: EstadoPedidoPublico): { label: string; tone: Tone } {
  switch (estado) {
    case 'aceptado':
      return { label: 'Aceptado · En cola de planeamiento', tone: 'accent' };
    case 'en_fabricacion':
      return { label: 'En fabricación', tone: 'accent' };
    case 'entregado':
      return { label: 'Entregado', tone: 'good' };
  }
}

export function PortalAcceptQuoteClient({
  cotizacionId,
  codigo,
  importeFormateado,
  fechaAprobadaFormateada,
  initialAceptacion,
}: {
  cotizacionId: string;
  codigo: string;
  importeFormateado: string;
  fechaAprobadaFormateada: string;
  initialAceptacion: {
    pedidoId: string;
    referencia: string;
    estado: EstadoPedidoPublico;
    fechaAceptacion: string;
  } | null;
}) {
  const router = useRouter();
  const [aceptacion, setAceptacion] = useState(initialAceptacion);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const idemRef = useRef<string | null>(null);

  async function handleAccept() {
    setBusy(true);
    setErrorMessage(null);
    if (!idemRef.current) {
      idemRef.current = crypto.randomUUID();
    }
    try {
      const response = await fetch(`/api/v1/portal/cotizaciones/${encodeURIComponent(cotizacionId)}/aceptar`, {
        method: 'POST',
        headers: {
          'Idempotency-Key': idemRef.current,
        },
      });
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: {
          pedido: {
            id: string;
            referencia: string;
            estado: EstadoPedidoPublico;
          };
        };
      } | null;

      if (!response.ok || !payload?.data?.pedido) {
        setErrorMessage(payload?.detail ?? 'No se pudo confirmar la aceptación de la propuesta.');
        return;
      }

      idemRef.current = null;
      const ped = payload.data.pedido;
      setAceptacion({
        pedidoId: ped.id,
        referencia: ped.referencia,
        estado: ped.estado,
        fechaAceptacion: new Date().toISOString().slice(0, 10),
      });
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al aceptar la propuesta.');
    } finally {
      setBusy(false);
    }
  }

  if (aceptacion) {
    const st = pedidoTone(aceptacion.estado);
    return (
      <div className="stack">
        <Callout
          title={`Propuesta aceptada · Pedido ${aceptacion.referencia}`}
          tone="good"
          icon={CheckCircle2}
        >
          Confirmaste esta propuesta el {aceptacion.fechaAceptacion}. El equipo de Planeamiento HANEX ya puede emitir la orden de fabricación correspondiente.
        </Callout>
        <div className="actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Status tone={st.tone}>{st.label}</Status>
          <ButtonLink href={`/portal/pedidos/${aceptacion.pedidoId}`} variant="primary" icon={ArrowRight}>
            Paso 3 · Ver seguimiento de {aceptacion.referencia}
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <Callout title="Confirmar y enviar a producción" icon={CheckCircle2}>
        Al aceptar la propuesta <strong>{codigo}</strong> por <strong>{importeFormateado}</strong> (fecha estimada{' '}
        <strong>{fechaAprobadaFormateada}</strong>), se generará tu pedido aceptado para que HANEX inicie el planeamiento y la fabricación.
      </Callout>
      {errorMessage && (
        <p className="access-error" role="alert">
          {errorMessage}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="button button--primary"
          disabled={busy}
          onClick={() => void handleAccept()}
        >
          <CheckCircle2 size={17} aria-hidden="true" />
          {busy ? 'Confirmando propuesta...' : 'Aceptar propuesta y pasar a seguimiento'}
        </button>
        <ButtonLink href="/portal/pedidos" variant="secondary" icon={ArrowRight}>
          Ir a Seguimiento de pedidos
        </ButtonLink>
      </div>
    </div>
  );
}

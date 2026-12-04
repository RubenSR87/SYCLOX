import { requireInternalPageAccess } from '@/server/auth/guards';
import type { Metadata } from 'next';
import { consultarRecorridoSintetico } from '@/modules/produccion/recorrido-sintetico';
import { ButtonLink, PageHeading, Panel, Status } from '@/ui/primitives';

export const metadata: Metadata = { title: 'Recorrido de producción' };

export default async function RecorridoPage() {
  await requireInternalPageAccess('/produccion/recorrido');
  const recorrido = consultarRecorridoSintetico();

  return (
    <>
      <PageHeading
        eyebrow="Demostración de solo lectura"
        title="Recorrido de producción"
        description={`Referencia aceptada ${recorrido.referencia} · Orden ${recorrido.orden} · Componente ${recorrido.componente}`}
      >
        <ButtonLink href="/produccion">Ver órdenes de ejemplo</ButtonLink>
      </PageHeading>
      <Panel title="Cantidades de la orden">
        <dl className="production-totals">
          <div><dt>Objetivo</dt><dd>{recorrido.objetivo}</dd></div>
          <div><dt>Procesadas en la operación final</dt><dd>{recorrido.procesadas}</dd></div>
          <div><dt>Conformes</dt><dd>{recorrido.conformes}</dd></div>
          <div><dt>Liberadas</dt><dd>{recorrido.liberadas}</dd></div>
          <div><dt>Recibidas internamente</dt><dd>{recorrido.recibidas}</dd></div>
          <div><dt>Entrega al cliente</dt><dd>Fase posterior</dd></div>
        </dl>
      </Panel>
      <Panel title="Operaciones y tiempos">
        <ol>
          {recorrido.operaciones.map((operacion) => (
            <li key={operacion.id}>
              <strong>{operacion.nombre}</strong> · {operacion.maquina} · {operacion.responsable}
              <p>{operacion.procesadas} piezas · {operacion.tiempoEfectivoMin} min efectivos</p>
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Calidad y recepción por lote">
        <ul>
          {recorrido.lotes.map((lote) => (
            <li key={lote.codigo}>
              <strong>{lote.codigo}</strong>{' '}
              <Status tone={lote.resultado === 'conforme' ? 'good' : 'danger'}>
                {lote.resultado === 'conforme' ? 'Conforme' : 'Recepción bloqueada'}
              </Status>
              <p>{lote.inspeccionadas} inspeccionadas · {lote.recibidas} recibidas · {lote.disponibles} disponibles para recibir</p>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

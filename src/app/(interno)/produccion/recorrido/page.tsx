import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import type { Metadata } from 'next';
import {
  consultarRecorridoSintetico,
  proyectarRecorridoOrden,
} from '@/modules/produccion/recorrido-sintetico';
import { findOrdenByIdOrNumero, listarOrdenes } from '@/modules/produccion/orders-service';
import { readState } from '@/server/db/storage';
import { ButtonLink, EmptyState, PageHeading, Panel, Status } from '@/ui/primitives';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Recorrido de producción' };

export default async function RecorridoPage({
  searchParams,
}: {
  searchParams: Promise<{ orden?: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion/recorrido');
  const [{ orden: rawOrden }, visibles] = await Promise.all([
    searchParams,
    listarOrdenes(actor, {}, { pagina: 1, limite: 50 }),
  ]);

  const requestedKey = rawOrden?.trim() || '';
  const selectedOrderItem =
    requestedKey && requestedKey !== 'sintetico'
      ? visibles.items.find(
          (item) =>
            item.id === requestedKey ||
            item.numeroOrden.toUpperCase() === requestedKey.toUpperCase(),
        )
      : undefined;

  let recorrido:
    | ReturnType<typeof consultarRecorridoSintetico>
    | ReturnType<typeof proyectarRecorridoOrden> = consultarRecorridoSintetico();

  if (selectedOrderItem) {
    const db = await readState();
    const record = findOrdenByIdOrNumero(db, selectedOrderItem.id);
    if (record) {
      recorrido = proyectarRecorridoOrden(db, record);
    }
  }

  const selectValue = recorrido.esSintetico ? 'sintetico' : recorrido.orden;
  const canReadOperations = recorrido.esSintetico || hasPermission(actor, 'produccion.programacion.leer');
  const canReadTimes = recorrido.esSintetico || (
    hasPermission(actor, 'produccion.avances.leer') &&
    (hasPermission(actor, 'produccion.supervision.leer') || hasPermission(actor, 'produccion.programar') || hasPermission(actor, 'produccion.avances.ajustar'))
  );
  const canReadQuality = recorrido.esSintetico || hasPermission(actor, 'calidad.inspecciones.leer');
  const canReadReceipts = recorrido.esSintetico || hasPermission(actor, 'produccion.recepciones.leer');

  return (
    <>
      <PageHeading
        eyebrow={recorrido.esSintetico ? 'Demostración de solo lectura' : `Orden activa · ${recorrido.orden}`}
        title="Recorrido de producción"
        description={`Referencia aceptada ${recorrido.referencia} · Orden ${recorrido.orden} · Componente ${recorrido.componente}`}
      >
        {!recorrido.esSintetico && (
          <ButtonLink href={'/produccion/' + encodeURIComponent(recorrido.orden)} variant="primary">
            Abrir {recorrido.orden}
          </ButtonLink>
        )}
        <ButtonLink href="/produccion">Ver órdenes</ButtonLink>
      </PageHeading>

      <Panel title="Seleccionar orden o caso de referencia">
        <div className="panel-body">
          <form method="get" className="actions">
            <div className="field">
              <label htmlFor="recorrido-orden">Orden a inspeccionar</label>
              <select id="recorrido-orden" name="orden" defaultValue={selectValue}>
                <option value="sintetico">
                  Caso sintético de demostración (OF-DEMO-A1 · PED-DEMO-A1)
                </option>
                {visibles.items.map((item) => (
                  <option key={item.id} value={item.numeroOrden}>
                    {item.numeroOrden} · {item.numeroParte} · {item.referenciaPedido} ({item.estado})
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="button button--primary">
              Ver recorrido
            </button>
          </form>
        </div>
      </Panel>

      <Panel title="Cantidades de la orden">
        <dl className="production-totals">
          <div><dt>Objetivo</dt><dd>{recorrido.objetivo}</dd></div>
          <div><dt>Procesadas en la operación final</dt><dd>{recorrido.procesadas}</dd></div>
          {canReadQuality && <div><dt>Conformes</dt><dd>{recorrido.conformes}</dd></div>}
          {canReadQuality && <div><dt>Liberadas</dt><dd>{recorrido.liberadas}</dd></div>}
          {canReadReceipts && <div><dt>Recibidas internamente</dt><dd>{recorrido.recibidas}</dd></div>}
          <div>
            <dt>Entrega al cliente</dt>
            <dd>
              {!recorrido.esSintetico && recorrido.estado === 'entregada'
                ? 'Entregada'
                : 'Pendiente / fase posterior'}
            </dd>
          </div>
        </dl>
      </Panel>

      {canReadOperations && <Panel title={canReadTimes ? 'Operaciones y tiempos' : 'Operaciones'}>
        {recorrido.operaciones.length ? (
          <ol>
            {recorrido.operaciones.map((operacion) => (
              <li key={operacion.id}>
                <strong>{operacion.nombre}</strong> · {operacion.maquina} · {operacion.responsable}
                {canReadTimes && <p>{operacion.procesadas} piezas · {operacion.tiempoEfectivoMin} min efectivos</p>}
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState title="Sin operaciones programadas">
            Esta orden aún no tiene operaciones registradas en su ruta de fabricación.
          </EmptyState>
        )}
      </Panel>}

      {canReadQuality && <Panel title={canReadReceipts ? 'Calidad y recepción por lote' : 'Calidad por lote'}>
        {recorrido.lotes.length ? (
          <ul>
            {recorrido.lotes.map((lote) => (
              <li key={lote.codigo}>
                <strong>{lote.codigo}</strong>{' '}
                <Status tone={lote.resultado === 'conforme' ? 'good' : 'danger'}>
                  {lote.resultado === 'conforme' ? 'Conforme' : 'Recepción bloqueada'}
                </Status>
                <p>
                  {lote.inspeccionadas} inspeccionadas
                  {canReadReceipts && ` · ${lote.recibidas} recibidas · ${lote.disponibles} disponibles para recibir`}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Sin inspecciones de lote">
            Aún no se han registrado inspecciones de calidad para esta orden.
          </EmptyState>
        )}
      </Panel>}
    </>
  );
}

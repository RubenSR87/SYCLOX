'use client';

import { useRouter } from 'next/navigation';
import { ArrowRight, ClipboardList, Save } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ButtonLink, Callout } from '@/ui/primitives';
import { createHttpOrdersPort } from './orders-port';
import type { OrdenListadoItem, PedidoAceptadoResumen } from './orders-service';

export function OrderFormClient({
  order,
  pedidos,
}: {
  order?: OrdenListadoItem;
  pedidos: PedidoAceptadoResumen[];
}) {
  const router = useRouter();
  const port = useMemo(() => createHttpOrdersPort(), []);
  const isEditing = Boolean(order);
  const editable = !order || order.estado === 'pendiente';

  const firstPed = pedidos[0];
  const firstItem = firstPed?.items[0];

  const [pedidoId, setPedidoId] = useState(order?.pedidoId ?? firstPed?.id ?? '');
  const selectedPedido = pedidos.find((p) => p.id === pedidoId) ?? firstPed;
  const [pedidoItemId, setPedidoItemId] = useState(
    order?.pedidoItemId ?? firstItem?.id ?? '',
  );
  const selectedItem =
    selectedPedido?.items.find((i) => i.id === pedidoItemId) ?? selectedPedido?.items[0];

  const [cantidad, setCantidad] = useState(
    String(order?.cantidad ?? selectedItem?.saldoParaOrden ?? 50),
  );
  const [fechaRequerida, setFechaRequerida] = useState(
    order?.fechaRequerida ?? selectedPedido?.fechaAprobada ?? '2026-12-14',
  );
  const [prioridad, setPrioridad] = useState<'normal' | 'alta'>(order?.prioridad ?? 'normal');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [createdOrderNumero, setCreatedOrderNumero] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable) return;

    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (order) {
      const result = await port.editarOrden(order.id, {
        cantidad: Number(cantidad),
        fechaRequerida,
        prioridad,
        versionEsperada: order.version,
      });
      setSubmitting(false);
      if (!result.ok) {
        setErrorMessage(result.detail);
        return;
      }
      setSuccessMessage(`Orden ${result.data.numeroOrden} actualizada (v${result.data.version}).`);
      router.push('/produccion/' + result.data.numeroOrden);
      router.refresh();
      return;
    }

    if (!selectedPedido || !selectedItem) {
      setSubmitting(false);
      setErrorMessage('Selecciona una referencia aceptada e ítem con saldo disponible.');
      return;
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const result = await port.crearOrden(
      {
        pedidoId: selectedPedido.id,
        pedidoItemId: selectedItem.id,
        componenteId: selectedItem.componenteId,
        cantidad: Number(cantidad),
        fechaRequerida,
        prioridad,
      },
      idempotencyKeyRef.current,
    );

    setSubmitting(false);
    if (!result.ok) {
      setErrorMessage(result.detail);
      return;
    }

    idempotencyKeyRef.current = null;
    setCreatedOrderNumero(result.data.numeroOrden);
    setSuccessMessage(
      `Orden ${result.data.numeroOrden} creada con saldo ${result.data.saldo} uds. (integrada por puerto de órdenes).`,
    );
    router.refresh();
  }

  return (
    <div className="stack">
      {!isEditing && pedidos.length === 0 && (
        <Callout title="Sin pedidos aceptados con saldo disponible" tone="warning" icon={ClipboardList}>
          Todas las referencias aceptadas ya cuentan con órdenes de fabricación que cubren su saldo. Las nuevas referencias aparecen automáticamente cuando el cliente acepta una cotización publicada en el Portal (o Comercial registra su aceptación).
        </Callout>
      )}
      {order && !editable && (
        <Callout title="Edición restringida al estado pendiente" tone="warning" icon={ClipboardList}>
          Esta orden se encuentra en estado <strong>{order.estado}</strong>. Para reprogramar o ajustar avances usa las vistas de programación o planta.
        </Callout>
      )}

      <form
        className="stack"
        method="post"
        onSubmit={handleSubmit}
        onChange={() => {
          idempotencyKeyRef.current = null;
          setErrorMessage(null);
          setSuccessMessage(null);
        }}
      >
        <div className="form-grid">
          {isEditing && order ? (
            <>
              <div className="field">
                <label htmlFor="op-ref-ro">Referencia aceptada</label>
                <input id="op-ref-ro" value={order.referenciaPedido} readOnly />
              </div>
              <div className="field">
                <label htmlFor="op-comp-ro">Componente</label>
                <input
                  id="op-comp-ro"
                  value={`${order.numeroParte} · ${order.componenteNombre}`}
                  readOnly
                />
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label htmlFor="op-pedido">Referencia aceptada</label>
                <select
                  id="op-pedido"
                  value={pedidoId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setPedidoId(nextId);
                    const nextPed = pedidos.find((p) => p.id === nextId);
                    if (nextPed?.items[0]) {
                      setPedidoItemId(nextPed.items[0].id);
                      setCantidad(String(nextPed.items[0].saldoParaOrden));
                    }
                    if (nextPed?.fechaAprobada) {
                      setFechaRequerida(nextPed.fechaAprobada);
                    }
                  }}
                  required
                  disabled={pedidos.length === 0}
                >
                  {pedidos.length === 0 ? (
                    <option value="">Sin referencias pendientes</option>
                  ) : (
                    pedidos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.referencia} · {p.empresaNombre}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="field">
                <label htmlFor="op-item">Ítem y componente</label>
                <select
                  id="op-item"
                  value={selectedItem?.id ?? ''}
                  onChange={(e) => {
                    const nextItemId = e.target.value;
                    setPedidoItemId(nextItemId);
                    const nextItem = selectedPedido?.items.find((i) => i.id === nextItemId);
                    if (nextItem) setCantidad(String(nextItem.saldoParaOrden));
                  }}
                  required
                  disabled={!selectedPedido || selectedPedido.items.length === 0}
                >
                  {!selectedPedido || selectedPedido.items.length === 0 ? (
                    <option value="">Sin ítems disponibles</option>
                  ) : (
                    selectedPedido.items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.numeroParte} · {item.componenteNombre} (Saldo: {item.saldoParaOrden})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="op-cantidad">Cantidad a fabricar</label>
            <input
              id="op-cantidad"
              type="number"
              min={1}
              required
              disabled={!editable}
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
            />
            {!isEditing && selectedItem && (
              <small className="muted">
                Saldo disponible en el ítem: {selectedItem.saldoParaOrden} piezas.
              </small>
            )}
          </div>

          <div className="field">
            <label htmlFor="op-fecha">Fecha requerida</label>
            <input
              id="op-fecha"
              type="date"
              required
              disabled={!editable}
              value={fechaRequerida}
              onChange={(e) => setFechaRequerida(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="op-prioridad">Prioridad</label>
            <select
              id="op-prioridad"
              disabled={!editable}
              value={prioridad}
              onChange={(e) => setPrioridad(e.target.value as 'normal' | 'alta')}
            >
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
            </select>
          </div>
        </div>

        {errorMessage && (
          <p className="access-error" role="alert">
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <div className="stack">
            <p className="form-feedback" role="status">
              {successMessage}
            </p>
            {createdOrderNumero && (
              <div className="actions">
                <ButtonLink
                  href={`/produccion/${createdOrderNumero}/programacion`}
                  variant="primary"
                  icon={ArrowRight}
                >
                  Siguiente: Programar operaciones y asignar operario
                </ButtonLink>
              </div>
            )}
          </div>
        )}

        <div className="actions form-actions">
          <button
            className="button button--primary"
            type="submit"
            disabled={submitting || !editable || (!isEditing && pedidos.length === 0)}
          >
            <Save size={17} aria-hidden="true" />
            {submitting
              ? 'Guardando...'
              : isEditing
                ? 'Guardar cambios de orden'
                : 'Emitir orden de fabricación'}
          </button>
        </div>
      </form>
    </div>
  );
}

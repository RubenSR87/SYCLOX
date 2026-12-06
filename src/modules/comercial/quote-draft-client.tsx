'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, ReceiptText } from 'lucide-react';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LabelWithHint } from '@/ui/field-hint';
import { DataCells } from '@/ui/primitives';
import { StepWizard } from '@/ui/step-wizard';

export function QuoteDraftCreateClient({
  initialPart,
  initialRequest,
  empresas,
  componentes,
  solicitudes,
}: {
  initialPart: string;
  initialRequest: string;
  empresas: { id: string; nombre: string }[];
  componentes: { id: string; numeroParte: string; nombre: string }[];
  solicitudes: {
    id: string;
    codigo: string;
    empresaId: string;
    empresaNombre: string;
    cantidad: number;
    descripcion: string;
    referencia?: string | null;
  }[];
}) {
  const router = useRouter();
  const matchedSol = solicitudes.find(
    (s) => s.id === initialRequest || s.codigo.toUpperCase() === initialRequest.toUpperCase(),
  );
  const matchedPart = componentes.find(
    (c) => c.id === initialPart || c.numeroParte.toUpperCase() === initialPart.toUpperCase(),
  );
  const isLockedToRequest = Boolean(matchedSol);

  const [origenTipo, setOrigenTipo] = useState<'solicitud' | 'componente'>(
    matchedSol ? 'solicitud' : 'componente',
  );
  const [solicitudId, setSolicitudId] = useState(matchedSol?.id ?? solicitudes[0]?.id ?? '');
  const [componenteId, setComponenteId] = useState(
    matchedPart?.id ?? (matchedSol ? '' : componentes[0]?.id ?? ''),
  );
  const [empresaId, setEmpresaId] = useState(
    matchedSol?.empresaId ?? empresas[0]?.id ?? '',
  );
  const [cantidad, setCantidad] = useState(String(matchedSol?.cantidad ?? 12));
  const [moneda, setMoneda] = useState('USD');
  const [margenPct, setMargenPct] = useState('20');
  const [costoMaterial, setCostoMaterial] = useState('164.48');
  const [costoProceso, setCostoProceso] = useState('127.92');
  const [costoOtros, setCostoOtros] = useState('73.10');
  const [fechaPropuesta, setFechaPropuesta] = useState('2026-12-18');
  const [referenciaEmite, setReferenciaEmite] = useState('');
  const [supuestos, setSupuestos] = useState(
    'Material puesto en taller central HANEX.',
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const qtyNum = Math.max(1, Number(cantidad) || 0);
  const selectedSol =
    origenTipo === 'solicitud' ? solicitudes.find((s) => s.id === solicitudId) : undefined;
  const unitCost =
    (Number(costoMaterial) || 0) + (Number(costoProceso) || 0) + (Number(costoOtros) || 0);
  const unitPrice = unitCost * (1 + (Number(margenPct) || 0) / 100);
  const estTotal = unitPrice * qtyNum;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const origen =
      origenTipo === 'solicitud'
        ? {
            tipo: 'solicitud',
            solicitudId,
            ...(componenteId ? { componenteId } : {}),
          }
        : {
            tipo: 'componente',
            componenteId,
            empresaId,
          };

    const datos = {
      cantidad: Number(cantidad),
      moneda,
      margenPct,
      costos: [
        {
          clase: 'material',
          concepto: 'Material base',
          unidad: 'ud',
          cantidadPorUnidad: '1',
          costoUnitario: costoMaterial.trim() === '' ? null : costoMaterial.trim(),
        },
        {
          clase: 'proceso',
          concepto: 'Mecanizado y proceso',
          unidad: 'ud',
          cantidadPorUnidad: '1',
          costoUnitario: costoProceso.trim() === '' ? null : costoProceso.trim(),
        },
        {
          clase: 'otro',
          concepto: 'Calidad y acabado',
          unidad: 'ud',
          cantidadPorUnidad: '1',
          costoUnitario: costoOtros.trim() === '' ? null : costoOtros.trim(),
        },
      ],
      supuestos: supuestos
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    };

    try {
      const response = await fetch('/api/v1/cotizaciones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          origen,
          datos,
          fechaPropuesta: fechaPropuesta || null,
          referenciaEmite: referenciaEmite.trim() || null,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: { cotizacion?: { codigo?: string; id?: string } };
      } | null;

      if (!response.ok || !payload?.data?.cotizacion?.id) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar el borrador de cotización.');
        return;
      }

      router.push('/comercial/cotizaciones/' + payload.data.cotizacion.codigo);
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al crear la cotización.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="stack"
      method="post"
      onSubmit={handleSubmit}
      onChange={() => {
        idempotencyKeyRef.current = null;
        setErrorMessage(null);
      }}
    >
      <StepWizard
        submitLabel="Crear borrador v1"
        submittingLabel="Guardando borrador..."
        submitting={submitting}
        errorMessage={errorMessage}
        submitIcon={
          submitting ? (
            <ReceiptText size={17} aria-hidden="true" />
          ) : (
            <Plus size={17} aria-hidden="true" />
          )
        }
        steps={[
          {
            id: 'origen',
            title: 'Origen y alcance',
            subtitle: 'Cliente y componente',
            validate: () => {
              if (origenTipo === 'solicitud' && !solicitudId) {
                return 'Selecciona una solicitud recibida.';
              }
              if (origenTipo === 'componente' && (!empresaId || !componenteId)) {
                return 'Selecciona empresa cliente y componente.';
              }
              if (!Number.isFinite(Number(cantidad)) || Number(cantidad) < 1) {
                return 'La cantidad debe ser al menos 1 unidad.';
              }
              return null;
            },
            content: (
              <div className="form-grid">
                <div className="field">
                  <LabelWithHint
                    htmlFor="cot-origen-tipo"
                    label="Tipo de origen"
                    hint="Solicitud recibida responde al pedido del portal cliente; Componente del catálogo cotiza una pieza directa sin solicitud previa."
                  />
                  <select
                    id="cot-origen-tipo"
                    value={origenTipo}
                    disabled={isLockedToRequest}
                    onChange={(e) => {
                      if (isLockedToRequest) return;
                      const nextTipo = e.target.value as 'solicitud' | 'componente';
                      setOrigenTipo(nextTipo);
                      if (nextTipo === 'solicitud' && !matchedPart) {
                        setComponenteId('');
                      } else if (nextTipo === 'componente' && !componenteId) {
                        setComponenteId(componentes[0]?.id ?? '');
                      }
                    }}
                  >
                    <option value="componente">Componente del catálogo</option>
                    <option value="solicitud">Solicitud recibida</option>
                  </select>
                  <small className="muted">
                    {isLockedToRequest
                      ? 'Tipo fijado automáticamente porque iniciaste la cotización desde una solicitud.'
                      : 'Solicitud recibida: atiende un requerimiento enviado por el cliente (componente opcional). Componente del catálogo: cotización directa de una pieza ya catalogada para un cliente sin solicitud previa.'}
                  </small>
                </div>

                {origenTipo === 'solicitud' ? (
                  <div className="field">
                    <label htmlFor="cot-solicitud">Solicitud de origen</label>
                    <select
                      id="cot-solicitud"
                      value={solicitudId}
                      disabled={isLockedToRequest}
                      onChange={(e) => {
                        if (isLockedToRequest) return;
                        setSolicitudId(e.target.value);
                      }}
                      required
                    >
                      {solicitudes.map((sol) => (
                        <option key={sol.id} value={sol.id}>
                          {sol.codigo} · {sol.empresaNombre} ({sol.cantidad} uds.)
                        </option>
                      ))}
                    </select>
                    {isLockedToRequest && matchedSol && (
                      <small className="muted">
                        Vinculada desde la solicitud seleccionada ({matchedSol.codigo}).{' '}
                        <Link className="text-link" href="/comercial/solicitudes">
                          Cambiar solicitud
                        </Link>
                      </small>
                    )}
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="cot-empresa">Empresa cliente</label>
                    <select
                      id="cot-empresa"
                      value={empresaId}
                      onChange={(e) => setEmpresaId(e.target.value)}
                      required
                    >
                      {empresas.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="field">
                  <label htmlFor="cot-componente">
                    Componente {origenTipo === 'solicitud' ? '(opcional)' : ''}
                  </label>
                  <select
                    id="cot-componente"
                    value={componenteId}
                    onChange={(e) => setComponenteId(e.target.value)}
                    required={origenTipo === 'componente'}
                  >
                    {origenTipo === 'solicitud' && (
                      <option value="">Sin componente vinculado</option>
                    )}
                    {componentes.map((comp) => (
                      <option key={comp.id} value={comp.id}>
                        {comp.numeroParte} · {comp.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="cot-cantidad">Cantidad</label>
                  <input
                    id="cot-cantidad"
                    type="number"
                    min={1}
                    required
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'costos',
            title: 'Costos y margen',
            subtitle: 'Estimación económica',
            validate: () => {
              if (Number(margenPct) < 0) return 'El margen no puede ser negativo.';
              return null;
            },
            content: (
              <div className="stack">
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="cot-moneda">Moneda</label>
                    <select
                      id="cot-moneda"
                      value={moneda}
                      onChange={(e) => setMoneda(e.target.value)}
                    >
                      <option value="USD">USD</option>
                      <option value="PEN">PEN</option>
                    </select>
                  </div>

                  <div className="field">
                    <LabelWithHint
                      htmlFor="cot-margen"
                      label="Margen sobre costo (%)"
                      hint="Porcentaje aplicado sobre la suma de material, proceso y otros costos unitarios."
                    />
                    <input
                      id="cot-margen"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={margenPct}
                      onChange={(e) => setMargenPct(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="cot-material">Costo material / ud.</label>
                    <input
                      id="cot-material"
                      type="number"
                      min={0}
                      step="0.01"
                      value={costoMaterial}
                      onChange={(e) => setCostoMaterial(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="cot-proceso">Costo proceso / ud.</label>
                    <input
                      id="cot-proceso"
                      type="number"
                      min={0}
                      step="0.01"
                      value={costoProceso}
                      onChange={(e) => setCostoProceso(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="cot-otros">Costo calidad y otros / ud.</label>
                    <input
                      id="cot-otros"
                      type="number"
                      min={0}
                      step="0.01"
                      value={costoOtros}
                      onChange={(e) => setCostoOtros(e.target.value)}
                    />
                  </div>
                </div>

                <DataCells
                  items={[
                    { label: 'Costo unitario', value: `${moneda} ${unitCost.toFixed(2)}` },
                    { label: 'Precio unitario est.', value: `${moneda} ${unitPrice.toFixed(2)}` },
                    { label: `Total est. (${qtyNum} uds.)`, value: `${moneda} ${estTotal.toFixed(2)}` },
                  ]}
                />
              </div>
            ),
          },
          {
            id: 'entrega',
            title: 'Entrega y confirmar',
            subtitle: 'Supuestos y borrador',
            content: (
              <div className="stack">
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="cot-fecha">Fecha propuesta</label>
                    <input
                      id="cot-fecha"
                      type="date"
                      value={fechaPropuesta}
                      onChange={(e) => setFechaPropuesta(e.target.value)}
                    />
                  </div>

                  <div className="field field--wide">
                    <label htmlFor="cot-supuestos">Supuestos iniciales</label>
                    <textarea
                      id="cot-supuestos"
                      rows={3}
                      value={supuestos}
                      onChange={(e) => setSupuestos(e.target.value)}
                    />
                  </div>
                </div>

                <details className="panel" style={{ padding: '12px 14px' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                    Vincular referencia externa (O/C cliente o EMITE · opcional)
                  </summary>
                  <div className="field" style={{ marginTop: '10px' }}>
                    <LabelWithHint
                      htmlFor="cot-ref"
                      label="Referencia externa / O/C / EMITE (opcional)"
                      hint="Código manual para vincular una Orden de Compra del cliente o numeración heredada; déjalo vacío si nace en SYCLOX."
                    />
                    <input
                      id="cot-ref"
                      value={referenciaEmite}
                      placeholder={
                        selectedSol?.referencia
                          ? `Ej. ${selectedSol.referencia} o EMITE-2026-901`
                          : 'Opcional · ej. OC-2026-014 o EMITE-2026-901'
                      }
                      onChange={(e) => setReferenciaEmite(e.target.value)}
                    />
                    <small className="muted">
                      Déjalo vacío si esta cotización nace en SYCLOX. Llénalo solo si necesitas vincular una Orden de Compra externa o un código previo de EMITE.
                    </small>
                  </div>
                </details>

                <p className="small muted">
                  Al guardar el borrador v1 se abrirá la vista completa donde podrás recalcular, enviar a revisión y descargar automáticamente la Boleta / Cotización PDF.
                </p>
              </div>
            ),
          },
        ]}
      />
    </form>
  );
}

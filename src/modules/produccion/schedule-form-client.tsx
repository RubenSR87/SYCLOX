'use client';

import { useRouter } from 'next/navigation';
import { AlertTriangle, CalendarDays, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Callout } from '@/ui/primitives';
import type { ProgramacionVista } from './schedule-service';

interface DraftOperationRow {
  id?: string;
  secuencia: number;
  procesoId: string;
  maquinaId: string;
  operarioId: string;
  fecha: string;
  turnoId: string;
  tieneAvances: boolean;
}

export function ScheduleFormClient({
  programacion,
  canConfirmConflict,
}: {
  programacion: ProgramacionVista;
  canConfirmConflict: boolean;
}) {
  const router = useRouter();
  const [prioridad, setPrioridad] = useState<'normal' | 'alta'>(programacion.prioridad);
  const [fechaPrevista, setFechaPrevista] = useState(programacion.fechaPrevista ?? '2026-12-10');
  const [rows, setRows] = useState<DraftOperationRow[]>(() =>
    programacion.operaciones.length > 0
      ? programacion.operaciones.map((op) => ({
          id: op.id,
          secuencia: op.secuencia,
          procesoId: op.procesoId,
          maquinaId: op.maquinaId,
          operarioId: op.operarioId,
          fecha: op.fecha,
          turnoId: op.turnoId ?? programacion.opciones.turnos[0]?.id ?? '',
          tieneAvances: op.tieneAvances,
        }))
      : [
          {
            secuencia: 1,
            procesoId: programacion.opciones.procesos[0]?.id ?? '',
            maquinaId: programacion.opciones.maquinas[0]?.id ?? '',
            operarioId: programacion.opciones.operarios[0]?.id ?? '',
            fecha: programacion.fechaPrevista ?? '2026-12-10',
            turnoId: programacion.opciones.turnos[0]?.id ?? '',
            tieneAvances: false,
          },
        ],
  );
  const [confirmarConflicto, setConfirmarConflicto] = useState(false);
  const [motivoConflicto, setMotivoConflicto] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [conflictDetail, setConflictDetail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function addOperationRow() {
    const maxSeq = rows.reduce((m, r) => (r.secuencia > m ? r.secuencia : m), 0);
    setRows((prev) => [
      ...prev,
      {
        secuencia: maxSeq + 1,
        procesoId: programacion.opciones.procesos[1]?.id ?? programacion.opciones.procesos[0]?.id ?? '',
        maquinaId: programacion.opciones.maquinas[1]?.id ?? programacion.opciones.maquinas[0]?.id ?? '',
        operarioId: programacion.opciones.operarios[0]?.id ?? '',
        fecha: fechaPrevista || '2026-12-10',
        turnoId: programacion.opciones.turnos[0]?.id ?? '',
        tieneAvances: false,
      },
    ]);
  }

  function updateRow(index: number, patch: Partial<DraftOperationRow>) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setConflictDetail(null);

    try {
      const response = await fetch(`/api/v1/ordenes/${programacion.ordenId}/programacion`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prioridad,
          fechaPrevista: fechaPrevista || null,
          versionEsperada: programacion.version,
          confirmarConflicto,
          motivo: confirmarConflicto ? motivoConflicto : undefined,
          operaciones: rows.map((row) => ({
            ...(row.id ? { id: row.id } : {}),
            secuencia: Number(row.secuencia),
            procesoId: row.procesoId,
            maquinaId: row.maquinaId,
            operarioId: row.operarioId,
            fecha: row.fecha,
            turnoId: row.turnoId || null,
          })),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        code?: string;
        detail?: string;
      } | null;

      if (!response.ok) {
        if (payload?.code === 'CONFLICTO_PROGRAMACION') {
          setConflictDetail(payload.detail ?? 'Existe un cruce de máquina o operario en el turno.');
        } else {
          setErrorMessage(payload?.detail ?? 'No se pudo guardar la programación.');
        }
        return;
      }

      setSuccessMessage('Programación guardada en el servidor.');
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al guardar la programación.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="stack" method="post" onSubmit={handleSubmit}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="prog-prioridad">Prioridad de la orden</label>
          <select
            id="prog-prioridad"
            value={prioridad}
            onChange={(e) => setPrioridad(e.target.value as 'normal' | 'alta')}
          >
            <option value="normal">Normal</option>
            <option value="alta">Alta</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="prog-fecha-prevista">Fecha prevista</label>
          <input
            id="prog-fecha-prevista"
            type="date"
            value={fechaPrevista}
            onChange={(e) => setFechaPrevista(e.target.value)}
          />
        </div>
      </div>

      {rows.map((row, index) => (
        <div
          key={row.id ?? `new-${index}`}
          className="panel"
          style={{ padding: '12px', background: '#f8f9fb' }}
        >
          <div className="section-heading">
            <strong>
              Operación #{row.secuencia} {row.tieneAvances ? '(con historial)' : ''}
            </strong>
            {rows.length > 1 && !row.tieneAvances && (
              <button
                type="button"
                className="button button--quiet"
                onClick={() => removeRow(index)}
              >
                <Trash2 size={15} aria-hidden="true" />
                Quitar
              </button>
            )}
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`op-seq-${index}`}>Secuencia</label>
              <input
                id={`op-seq-${index}`}
                type="number"
                min={1}
                required
                value={row.secuencia}
                onChange={(e) => updateRow(index, { secuencia: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label htmlFor={`op-proc-${index}`}>Proceso</label>
              <select
                id={`op-proc-${index}`}
                value={row.procesoId}
                onChange={(e) => updateRow(index, { procesoId: e.target.value })}
              >
                {programacion.opciones.procesos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`op-maq-${index}`}>Máquina</label>
              <select
                id={`op-maq-${index}`}
                value={row.maquinaId}
                onChange={(e) => updateRow(index, { maquinaId: e.target.value })}
              >
                {programacion.opciones.maquinas.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre} ({m.area})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`op-oper-${index}`}>Operario</label>
              <select
                id={`op-oper-${index}`}
                value={row.operarioId}
                onChange={(e) => updateRow(index, { operarioId: e.target.value })}
              >
                {programacion.opciones.operarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`op-fecha-${index}`}>Fecha</label>
              <input
                id={`op-fecha-${index}`}
                type="date"
                required
                value={row.fecha}
                onChange={(e) => updateRow(index, { fecha: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`op-turno-${index}`}>Turno</label>
              <select
                id={`op-turno-${index}`}
                value={row.turnoId}
                onChange={(e) => updateRow(index, { turnoId: e.target.value })}
              >
                {programacion.opciones.turnos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre} ({t.horaInicio}-{t.horaFin})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      ))}

      <div className="actions">
        <button type="button" className="button button--secondary" onClick={addOperationRow}>
          <Plus size={16} aria-hidden="true" />
          Agregar operación
        </button>
      </div>

      {conflictDetail && (
        <Callout title="Conflicto de programación detectado" tone="danger" icon={AlertTriangle}>
          <p>{conflictDetail}</p>
          {canConfirmConflict ? (
            <div className="stack" style={{ marginTop: '8px' }}>
              <label style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={confirmarConflicto}
                  onChange={(e) => setConfirmarConflicto(e.target.checked)}
                />
                Confirmar excepción de solape (requiere motivo)
              </label>
              {confirmarConflicto && (
                <input
                  type="text"
                  placeholder="Motivo autorizado por Planeamiento"
                  value={motivoConflicto}
                  onChange={(e) => setMotivoConflicto(e.target.value)}
                  required
                />
              )}
            </div>
          ) : (
            <p className="small">Tu cuenta no cuenta con permiso de excepción de conflicto.</p>
          )}
        </Callout>
      )}

      {errorMessage && (
        <p className="access-error" role="alert">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p className="form-feedback" role="status">
          {successMessage}
        </p>
      )}

      <div className="actions">
        <button type="submit" className="button button--primary" disabled={submitting}>
          <CalendarDays size={17} aria-hidden="true" />
          {submitting ? 'Guardando programación...' : 'Guardar programación'}
        </button>
      </div>
    </form>
  );
}

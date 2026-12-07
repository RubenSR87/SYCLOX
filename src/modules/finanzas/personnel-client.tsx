'use client';

import { Pencil, Plus, Power, Save, Search, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Callout, DataCells, EmptyState, Panel, Status } from '@/ui/primitives';
import type { PersonalAdminVista } from './admin-finance-service';
import { formatCentimosInput, soles } from './finance-demo';

export function PersonnelClient({
  initialItems,
  initialAreas,
  initialTotales,
  canManage,
}: {
  initialItems: PersonalAdminVista[];
  initialAreas: string[];
  initialTotales: {
    total: number;
    activos: number;
    inactivos: number;
    tarifaPromedioCentimos: number;
  };
  canManage: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [areas, setAreas] = useState(initialAreas);
  const [totales, setTotales] = useState(initialTotales);

  const [q, setQ] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [areaFilter, setAreaFilter] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingVersion, setEditingVersion] = useState<number>(1);
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [cargo, setCargo] = useState('');
  const [area, setArea] = useState('');
  const [tarifaHora, setTarifaHora] = useState('18.00');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const idemRef = useRef<string | null>(null);

  const editingItem = useMemo(
    () => items.find((item) => item.id === editingId) ?? null,
    [editingId, items],
  );

  async function reload(nextFilters?: { q?: string; estado?: string; area?: string }) {
    const params = new URLSearchParams();
    const qVal = nextFilters?.q ?? q;
    const estVal = nextFilters?.estado ?? estadoFilter;
    const areaVal = nextFilters?.area ?? areaFilter;
    if (qVal.trim()) params.set('q', qVal.trim());
    if (estVal) params.set('estado', estVal);
    if (areaVal) params.set('area', areaVal);

    const res = await fetch(`/api/v1/finanzas/personal?${params.toString()}`, { cache: 'no-store' });
    const payload = (await res.json().catch(() => null)) as {
      data?: {
        items: PersonalAdminVista[];
        areas: string[];
        totales: typeof initialTotales;
      };
    } | null;
    if (res.ok && payload?.data) {
      setItems(payload.data.items);
      setAreas(payload.data.areas);
      setTotales(payload.data.totales);
    }
  }

  function resetForm() {
    setEditingId(null);
    setEditingVersion(1);
    setCodigo('');
    setNombre('');
    setCargo('');
    setArea('');
    setTarifaHora('18.00');
    idemRef.current = null;
  }

  function startEdit(item: PersonalAdminVista) {
    setEditingId(item.id);
    setEditingVersion(item.version);
    setCodigo(item.codigo);
    setNombre(item.nombre);
    setCargo(item.cargo);
    setArea(item.area);
    setTarifaHora(formatCentimosInput(item.tarifaHoraCentimos));
    setError(null);
    setFeedback(null);
  }

  async function handleFilterSubmit(event: FormEvent) {
    event.preventDefault();
    await reload();
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!canManage || busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);

    try {
      if (editingId) {
        const res = await fetch(`/api/v1/finanzas/personal/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre,
            cargo,
            area,
            tarifaHora,
            versionEsperada: editingVersion,
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          detail?: string;
          data?: PersonalAdminVista;
        } | null;
        if (!res.ok) {
          setError(payload?.detail ?? 'No se pudo actualizar el trabajador.');
          return;
        }
        setFeedback(`Trabajador ${payload?.data?.codigo ?? ''} actualizado correctamente.`);
        resetForm();
      } else {
        if (!idemRef.current) idemRef.current = crypto.randomUUID();
        const res = await fetch('/api/v1/finanzas/personal', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idemRef.current,
          },
          body: JSON.stringify({
            ...(codigo.trim() ? { codigo: codigo.trim() } : {}),
            nombre,
            cargo,
            area,
            tarifaHora,
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          detail?: string;
          data?: PersonalAdminVista;
        } | null;
        if (!res.ok) {
          setError(payload?.detail ?? 'No se pudo registrar el trabajador.');
          return;
        }
        setFeedback(`Trabajador ${payload?.data?.codigo ?? ''} registrado en el catálogo DEMO.`);
        resetForm();
      }
      await reload();
      router.refresh();
    } catch {
      setError('Error de conexión al guardar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(item: PersonalAdminVista) {
    if (!canManage || busy) return;
    const actionLabel = item.activo ? 'desactivar' : 'reactivar';
    const confirmed = window.confirm(
      `¿Confirmas ${actionLabel} a ${item.nombre} (${item.codigo})? Su historial de jornadas y pagos se conservará intacto.`,
    );
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/finanzas/personal/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activo: !item.activo,
          versionEsperada: item.version,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { detail?: string } | null;
      if (!res.ok) {
        setError(payload?.detail ?? 'No se pudo cambiar el estado del trabajador.');
        return;
      }
      setFeedback(
        item.activo
          ? `${item.nombre} fue desactivado conservando su historial.`
          : `${item.nombre} fue reactivado correctamente.`,
      );
      await reload();
      router.refresh();
    } catch {
      setError('Error de conexión al actualizar el estado.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Callout title="Registro administrativo DEMO (sin cuentas de acceso ni datos sensibles)" icon={Users}>
        Los trabajadores registrados aquí sirven para conciliación de asistencia y estimaciones de pago en este módulo. No crean usuarios con contraseña ni solicitan DNI, cuentas bancarias o biometría.
      </Callout>

      <Panel title="Resumen del personal">
        <div className="panel-body">
          <DataCells
            items={[
              { label: 'Total registrados', value: String(totales.total) },
              { label: 'Activos', value: String(totales.activos) },
              { label: 'Inactivos (con historial)', value: String(totales.inactivos) },
              { label: 'Tarifa DEMO promedio', value: `${soles(totales.tarifaPromedioCentimos)}/h` },
            ]}
          />
        </div>
      </Panel>

      <div className="columns">
        <div className="stack">
          <Panel title="Filtrar personal" icon={Search}>
            <div className="panel-body">
              <form className="filter-form" onSubmit={handleFilterSubmit}>
                <div className="field">
                  <label htmlFor="per-q">Buscar</label>
                  <input
                    id="per-q"
                    value={q}
                    placeholder="Código, nombre, cargo..."
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="per-estado">Estado</label>
                  <select
                    id="per-estado"
                    value={estadoFilter}
                    onChange={(e) => setEstadoFilter(e.target.value)}
                  >
                    <option value="">Todos</option>
                    <option value="activo">Activos</option>
                    <option value="inactivo">Inactivos</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="per-area">Área</label>
                  <select
                    id="per-area"
                    value={areaFilter}
                    onChange={(e) => setAreaFilter(e.target.value)}
                  >
                    <option value="">Todas</option>
                    {areas.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="actions">
                  <button type="submit" className="button button--dark">
                    Filtrar
                  </button>
                  <button
                    type="button"
                    className="button button--quiet"
                    onClick={() => {
                      setQ('');
                      setEstadoFilter('');
                      setAreaFilter('');
                      void reload({ q: '', estado: '', area: '' });
                    }}
                  >
                    Limpiar
                  </button>
                </div>
              </form>
            </div>
          </Panel>

          <Panel
            title="Directorio administrativo"
            icon={Users}
            tools={<Status>{items.length} {items.length === 1 ? 'registro' : 'registros'}</Status>}
          >
            <div className="panel-body">
              {items.length === 0 ? (
                <EmptyState title="Sin trabajadores coincidentes">
                  Ajusta los filtros o registra un nuevo trabajador DEMO en el formulario lateral.
                </EmptyState>
              ) : (
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Personal DEMO">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Código</th>
                        <th scope="col">Trabajador</th>
                        <th scope="col">Cargo y área</th>
                        <th scope="col">Tarifa DEMO</th>
                        <th scope="col">Historial</th>
                        <th scope="col">Estado</th>
                        {canManage && <th scope="col">Acciones</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td className="code">{item.codigo}</td>
                          <td>
                            <strong>{item.nombre}</strong>
                          </td>
                          <td>
                            <div>{item.cargo}</div>
                            <span className="small muted">{item.area}</span>
                          </td>
                          <td className="num">{soles(item.tarifaHoraCentimos)}/h</td>
                          <td className="small muted">
                            {item.jornadasCount} jornadas · {item.pagosCount} pagos
                          </td>
                          <td>
                            <Status tone={item.activo ? 'good' : 'neutral'}>
                              {item.activo ? 'Activo' : 'Inactivo'}
                            </Status>
                          </td>
                          {canManage && (
                            <td>
                              <div className="actions">
                                <button
                                  type="button"
                                  className="button button--quiet"
                                  onClick={() => startEdit(item)}
                                  disabled={busy}
                                >
                                  <Pencil size={14} aria-hidden="true" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  className="button button--secondary"
                                  onClick={() => void handleToggleActive(item)}
                                  disabled={busy}
                                >
                                  <Power size={14} aria-hidden="true" />
                                  {item.activo ? 'Desactivar' : 'Reactivar'}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Panel>
        </div>

        <Panel
          title={editingItem ? `Editar · ${editingItem.codigo}` : 'Registrar trabajador DEMO'}
          icon={editingItem ? Pencil : Plus}
        >
          <div className="panel-body stack">
            {!canManage ? (
              <Callout title="Modo supervisión (solo lectura)">
                Tu perfil permite consultar el directorio y el historial del personal sin modificar altas, tarifas ni estados.
              </Callout>
            ) : (
              <form
                className="stack"
                onSubmit={handleSave}
                onChange={() => {
                  idemRef.current = null;
                  setError(null);
                  setFeedback(null);
                }}
              >
                <div className="form-grid">
                  {!editingItem && (
                    <div className="field">
                      <label htmlFor="per-codigo">Código interno (opcional)</label>
                      <input
                        id="per-codigo"
                        value={codigo}
                        placeholder="Autogenera PER-DEMO-XX"
                        onChange={(e) => setCodigo(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="field field--wide">
                    <label htmlFor="per-nombre">Nombre completo</label>
                    <input
                      id="per-nombre"
                      required
                      value={nombre}
                      placeholder="Ej. Personal DEMO 03"
                      onChange={(e) => setNombre(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="per-cargo">Cargo</label>
                    <input
                      id="per-cargo"
                      required
                      value={cargo}
                      placeholder="Ej. Tornero CNC"
                      onChange={(e) => setCargo(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="per-area">Área</label>
                    <input
                      id="per-area"
                      required
                      value={area}
                      placeholder="Ej. Mecanizado"
                      onChange={(e) => setArea(e.target.value)}
                    />
                  </div>
                  <div className="field field--wide">
                    <label htmlFor="per-tarifa">Tarifa referencial DEMO (S/ por hora)</label>
                    <input
                      id="per-tarifa"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={tarifaHora}
                      onChange={(e) => setTarifaHora(e.target.value)}
                    />
                  </div>
                </div>

                {error && (
                  <p className="access-error" role="alert">
                    {error}
                  </p>
                )}
                {feedback && (
                  <p className="form-feedback" role="status">
                    {feedback}
                  </p>
                )}

                <div className="actions">
                  <button type="submit" className="button button--primary" disabled={busy}>
                    {editingItem ? (
                      <Save size={16} aria-hidden="true" />
                    ) : (
                      <Plus size={16} aria-hidden="true" />
                    )}
                    {busy
                      ? 'Guardando...'
                      : editingItem
                        ? 'Guardar cambios'
                        : 'Registrar trabajador'}
                  </button>
                  {editingItem && (
                    <button
                      type="button"
                      className="button button--quiet"
                      onClick={resetForm}
                      disabled={busy}
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

import type { Metadata, Route } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Boxes,
  CalendarDays,
  ClipboardList,
  Factory,
  FileText,
  FlaskConical,
  Gauge,
  Package,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { canOpenInternalPage, type InternalPage } from '@/modules/identidad/workspace-access';
import { requireInternalPageAccess } from '@/server/auth/guards';
import styles from './modulos.module.css';

export const metadata: Metadata = { title: 'Centro de módulos' };
export const dynamic = 'force-dynamic';

type Modulo = {
  nombre: string;
  descripcion: string;
  icono: LucideIcon;
  ruta: InternalPage & Route;
};

const modulos: readonly Modulo[] = [
  { nombre: 'Planeamiento', descripcion: 'Órdenes y programación de trabajos', icono: CalendarDays, ruta: '/produccion' },
  { nombre: 'Producción', descripcion: 'Asignaciones y avances de planta', icono: Factory, ruta: '/produccion/planta' },
  { nombre: 'Preparación técnica', descripcion: 'Componentes, planos e historial', icono: Boxes, ruta: '/catalogo' },
  { nombre: 'Revisiones técnicas', descripcion: 'Documentos y revisiones por orden', icono: ClipboardList, ruta: '/preparacion' },
  { nombre: 'Calidad', descripcion: 'Inspecciones y conformidad', icono: ShieldCheck, ruta: '/calidad' },
  { nombre: 'Materiales', descripcion: 'Consumos por orden', icono: Package, ruta: '/materiales' },
  { nombre: 'Gerencia', descripcion: 'Supervisión de operaciones', icono: Gauge, ruta: '/inicio' },
  { nombre: 'Comercial', descripcion: 'Cotizaciones y solicitudes', icono: FileText, ruta: '/comercial' },
  { nombre: 'Posventa', descripcion: 'Reportes y evaluaciones', icono: Wrench, ruta: '/posventa' },
  { nombre: 'Administración', descripcion: 'Vistas de cuentas y perfiles', icono: ClipboardList, ruta: '/administracion' },
  { nombre: 'Administración y Finanzas', descripcion: 'Consulta financiera con datos DEMO', icono: FileText, ruta: '/finanzas' },
  { nombre: 'Recorrido de producción', descripcion: 'De la referencia aceptada a la recepción interna', icono: FlaskConical, ruta: '/produccion/recorrido' },
  { nombre: 'Recepción interna', descripcion: 'Recepciones por lote', icono: ClipboardList, ruta: '/produccion/recepciones' },
];

export default async function ModulosPage() {
  const actor = await requireInternalPageAccess('/modulos');
  const visibles = modulos.filter(({ ruta }) => canOpenInternalPage(ruta, actor.permisos));

  return (
    <section className={styles.portal} aria-labelledby="modulos-titulo">
      <header className={styles.header}>
        <h1 id="modulos-titulo">Centro de módulos</h1>
        <p>
          {visibles.length
            ? `${actor.nombre} · Módulos disponibles para tu cuenta (${visibles.length}).`
            : 'Tu cuenta aún no tiene módulos habilitados.'}
        </p>
      </header>
      <nav className={styles.grid} aria-label="Módulos de SYCLOX">
        {visibles.map(({ nombre, descripcion, icono: Icono, ruta }) => (
          <Link key={ruta} href={ruta} className={styles.card}>
            <span className={styles.icono}>
              <Icono size={24} aria-hidden="true" />
            </span>
            <h2>{nombre}</h2>
            <p>{descripcion}</p>
            <ArrowRight className={styles.accion} size={18} aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </section>
  );
}

import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  HANEX_OPERATIONAL_FLOW,
  HANEX_SUPPORT_FLOW,
} from '@/modules/flujo/workflow-config';
import { canOpenInternalPage } from '@/modules/identidad/workspace-access';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { FlowIcon } from '@/ui/flow-icon';
import styles from './modulos.module.css';

export const metadata: Metadata = { title: 'Centro de módulos' };
export const dynamic = 'force-dynamic';

export default async function ModulosPage() {
  const actor = await requireInternalPageAccess('/modulos');

  const operativos = HANEX_OPERATIONAL_FLOW.map((entry, idx) => ({
    ...entry,
    stepNum: String(idx + 1).padStart(2, '0'),
  })).filter(({ ruta }) => canOpenInternalPage(ruta, actor.permisos));

  const soporte = HANEX_SUPPORT_FLOW.filter(({ ruta }) =>
    canOpenInternalPage(ruta, actor.permisos),
  );

  const totalVisibles = operativos.length + soporte.length;

  return (
    <section className={styles.portal} aria-labelledby="modulos-titulo">
      <header className={styles.header}>
        <h1 id="modulos-titulo">Centro de módulos</h1>
        <p>
          {totalVisibles
            ? `${actor.nombre} · Flujo de trabajo y herramientas disponibles para tu cuenta (${totalVisibles}).`
            : 'Tu cuenta aún no tiene módulos habilitados.'}
        </p>
      </header>

      {operativos.length > 0 && (
        <>
          <h2 className={styles.sectionTitle}>Flujo operativo paso a paso</h2>
          <nav className={styles.grid} aria-label="Flujo operativo de SYCLOX">
            {operativos.map(({ nombre, descripcion, icono, ruta, stepNum }) => (
              <Link key={ruta} href={ruta as Route} className={styles.card}>
                <div className={styles.cardTop}>
                  <span className={styles.icono}>
                    <FlowIcon name={icono} size={24} />
                  </span>
                  <span className={styles.stepBadge}>Etapa {stepNum}</span>
                </div>
                <h2>{nombre}</h2>
                <p>{descripcion}</p>
                <ArrowRight className={styles.accion} size={18} aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </>
      )}

      {soporte.length > 0 && (
        <>
          <h2 className={styles.sectionTitle}>Gestión, ingeniería y soporte</h2>
          <nav className={styles.grid} aria-label="Herramientas transversales de SYCLOX">
            {soporte.map(({ nombre, descripcion, icono, ruta }) => (
              <Link key={ruta} href={ruta as Route} className={styles.card}>
                <span className={styles.icono}>
                  <FlowIcon name={icono} size={24} />
                </span>
                <h2>{nombre}</h2>
                <p>{descripcion}</p>
                <ArrowRight className={styles.accion} size={18} aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </>
      )}
    </section>
  );
}

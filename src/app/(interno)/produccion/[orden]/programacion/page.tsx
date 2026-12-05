import { notFound } from 'next/navigation';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';
import { ScheduleView } from '@/modules/produccion/production-views';
import { obtenerProgramacion } from '@/modules/produccion/schedule-service';

export const dynamic = 'force-dynamic';

export default async function SchedulePage({
  params,
}: {
  params: Promise<{ orden: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion/[orden]/programacion');
  const { orden } = await params;

  let programacion: Awaited<ReturnType<typeof obtenerProgramacion>>;
  try {
    programacion = await obtenerProgramacion(actor, orden);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <ScheduleView
      programacion={programacion}
      canConfirmConflict={hasPermission(actor, 'produccion.programar.conflicto')}
      canSchedule={hasPermission(actor, 'produccion.programar')}
      permisos={actor.permisos}
    />
  );
}

import { AttendancePanel } from '@/modules/finanzas/attendance-panel';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { ButtonLink, PageHeading } from '@/ui/primitives';

export default async function AttendancePage() {
  const actor = await requireInternalPageAccess('/finanzas');
  return <>
    <PageHeading title="Asistencia y estimación de pagos" eyebrow="DEMO · Personal ficticio">
      <ButtonLink href="/finanzas">Volver a Finanzas</ButtonLink>
    </PageHeading>
    <AttendancePanel canReview={actor.permisos.includes('asistencia.demo.revisar')} />
  </>;
}

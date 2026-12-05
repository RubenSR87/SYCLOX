import { ImportForm } from '@/modules/materiales/import-form';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { ButtonLink, PageHeading, Panel } from '@/ui/primitives';

export default async function ImportsPage() {
  await requireInternalPageAccess('/materiales/importaciones');
  return <>
    <PageHeading title="Importar consumos" description="La vista previa no registra movimientos. Solo la confirmación crea consumos.">
      <ButtonLink href="/materiales">Volver a Materiales</ButtonLink>
    </PageHeading>
    <Panel title="Archivo y correspondencia"><ImportForm /></Panel>
  </>;
}

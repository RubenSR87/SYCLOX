import { ShieldCheck } from 'lucide-react';
import { Callout, DataCells, PageHeading, Panel } from '@/ui/primitives';

export function AdministrationView() {
  return (
    <>
      <PageHeading title="Accesos y perfiles" description="Área de referencia para las cuentas, los roles y la empresa cliente." />
      <div className="stack">
        <Callout title="Matriz de acceso por validar" tone="neutral" icon={ShieldCheck}>
          La autorización deberá comprobar el usuario, su rol y la empresa asociada al recurso desde el servidor.
        </Callout>
        <Panel title="Ámbitos de acceso" icon={ShieldCheck}>
          <div className="panel-body">
            <DataCells items={[
              { label: 'HANEX', value: 'Personal interno', note: 'Acceso según matriz acordada' },
              { label: 'Cliente', value: 'Empresa propia', note: 'Solicitudes, pedidos y reportes autorizados' },
              { label: 'Sesión', value: 'Cuenta habilitada', note: 'Caducidad y cierre centralizados' },
            ]} />
          </div>
        </Panel>
      </div>
    </>
  );
}

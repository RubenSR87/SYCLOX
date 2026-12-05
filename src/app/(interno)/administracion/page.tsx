import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { listRoleAccounts, delegableRoles } from '@/modules/identidad/role-admin-service';
import { RoleAdminForm } from '@/modules/identidad/role-admin-form';
import { PageHeading, Panel } from '@/ui/primitives';

export default async function AdministrationPage() {
  const actor = await requireInternalPageAccess('/administracion');
  const { users, changes } = await listRoleAccounts(actor);
  return (
    <>
      <PageHeading title="Usuarios y roles" />
      <Panel title="Cuentas internas delegables">
        {hasPermission(actor, 'identidad.roles.administrar')
          ? <RoleAdminForm users={users} roles={delegableRoles} />
          : <ul>{users.map((user) => <li key={user.id}>{user.nombre} · {user.perfil}</li>)}</ul>}
      </Panel>
      <Panel title="Cambios recientes de roles">
        <ul>{changes.map((entry) => (
          <li key={entry.id}>{entry.creadoEn} · {entry.actorId} · {entry.usuarioId} · {entry.motivo}</li>
        ))}</ul>
      </Panel>
    </>
  );
}

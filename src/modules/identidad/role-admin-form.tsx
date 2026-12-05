'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { listRoleAccounts } from './role-admin-service';

type Accounts = Awaited<ReturnType<typeof listRoleAccounts>>['users'];

export function RoleAdminForm({ users, roles }: { users: Accounts; roles: readonly string[] }) {
  const router = useRouter();
  const [id, setId] = useState(users[0]?.id ?? '');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const user = users.find((entry) => entry.id === id);
  if (!user) return <p>No hay cuentas internas delegables en tu ámbito.</p>;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || saving) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const response = await fetch('/api/v1/identidad/usuarios', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuarioId: user.id, version: user.version, roles: form.getAll('rol'), motivo: form.get('motivo') }),
      });
      const body = await response.json();
      setFeedback(response.ok ? 'Roles guardados.' : (body.detail ?? 'No se pudieron guardar los roles.'));
      if (response.ok || response.status === 409) router.refresh();
    } catch {
      setFeedback('No se pudo conectar con el servidor.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form key={`${user.id}:${user.version}`} className="stack" onSubmit={save}>
      <label htmlFor="role-user">Cuenta interna</label>
      <select id="role-user" value={id} onChange={(event) => setId(event.target.value)} disabled={saving}>
        {users.map((entry) => <option key={entry.id} value={entry.id}>{entry.nombre}</option>)}
      </select>
      <p>Perfil base: {user.perfil}</p>
      <fieldset disabled={saving}>
        <legend>Roles adicionales delegables</legend>
        {roles.filter((role) => role !== user.perfil).map((role) => (
          <label key={role} style={{ display: 'block' }}>
            <input type="checkbox" name="rol" value={role} defaultChecked={user.adicionales.some((entry) => entry === role)} /> {role}
          </label>
        ))}
      </fieldset>
      <label htmlFor="role-reason">Motivo</label>
      <input id="role-reason" name="motivo" required maxLength={500} disabled={saving} />
      <button className="button button--primary" disabled={saving}>Guardar roles</button>
      <p role="status">{feedback}</p>
    </form>
  );
}

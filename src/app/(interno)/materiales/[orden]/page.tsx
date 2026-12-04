import { notFound } from 'next/navigation';
import { MaterialDetail } from '@/modules/materiales/material-views';
import { obtenerOrdenAutorizada } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function MaterialOrderPage({
  params,
}: {
  params: Promise<{ orden: string }>;
}) {
  const actor = await requireInternalPageAccess('/materiales');
  const { orden } = await params;

  let order: Awaited<ReturnType<typeof obtenerOrdenAutorizada>>;
  let materiales: { id: string; nombre: string }[];
  try {
    order = await obtenerOrdenAutorizada(actor, orden, 'materiales.consumos.leer');
    const db = await readState();
    materiales = db.materiales.map((m) => ({ id: m.id, nombre: m.nombre }));
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return <MaterialDetail order={order} actor={actor} materiales={materiales} />;
}

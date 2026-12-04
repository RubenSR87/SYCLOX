import { requireInternalPageAccess } from '@/server/auth/guards';
import { notFound } from 'next/navigation';
import { PartForm } from '@/modules/catalogo/part-form';
import { findPart } from '@/modules/catalogo/demo';

export default async function EditPartPage({ params }: { params: Promise<{ parte: string }> }) {
  await requireInternalPageAccess('/catalogo/[parte]/editar');
  const part = findPart((await params).parte);
  if (!part) notFound();
  return <PartForm part={part} />;
}

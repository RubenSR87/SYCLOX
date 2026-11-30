// Deliberately separate from the internal fixtures. These are fields visible to the customer.
export type PortalSection = 'solicitudes' | 'cotizaciones' | 'pedidos';

type PortalRecord = {
  id: string;
  title: string;
  status: string;
  details: string;
  facts: readonly { label: string; value: string }[];
};

export const portalCompany = 'Operaciones Cordillera';

export const portalRecords: Record<PortalSection, readonly PortalRecord[]> = {
  solicitudes: [
    {
      id: 'SOL-0248', title: 'Buje guía para molino SAG', status: 'Recibida',
      details: 'El equipo comercial revisará el requerimiento y confirmará si necesita información adicional.',
      facts: [{ label: 'Fecha de recepción', value: '30/11/2026' }, { label: 'Cantidad solicitada', value: '12 unidades' }],
    },
  ],
  cotizaciones: [
    {
      id: 'COT-2026-0426', title: 'Eje piñón tratado', status: 'Publicada',
      details: 'Versión 2, aprobada para su consulta en el portal de ejemplo.',
      facts: [{ label: 'Importe publicado', value: 'US$ 4,200.00' }, { label: 'Fecha aprobada', value: '14/12/2026' }],
    },
  ],
  pedidos: [
    {
      id: 'PED-0127', title: 'Eje piñón tratado', status: 'En preparación',
      details: 'El pedido fue aceptado y su estado general está disponible para seguimiento.',
      facts: [{ label: 'Fecha prevista', value: 'Pendiente de confirmación' }, { label: 'Cantidad', value: '20 unidades' }],
    },
  ],
};

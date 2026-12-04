import type { Tone } from '@/ui/primitives';

export type DemoOrder = {
  id: string;
  acceptedOrder: string;
  part: string;
  piece: string;
  client: string;
  photo: string;
  quantity: number;
  completed: number;
  phase: string;
  tone: Tone;
  date: string;
  priority: 'Alta' | 'Normal';
  delayed: boolean;
  note: string;
};

export const orders: readonly DemoOrder[] = [
  {
    id: 'OP-DEMO-A1', acceptedOrder: 'PED-DEMO-A1', part: 'NP-DEMO-01', piece: 'Buje cónico de prueba NP-DEMO-01', client: 'Minera Sierra Sur',
    photo: 'buje-bronce', quantity: 50, completed: 0, phase: 'Pendiente', tone: 'neutral',
    date: '14/12/2026', priority: 'Normal', delayed: false, note: 'Orden inicial de prueba para programación y seguimiento.',
  },
  {
    id: 'OP-1054', acceptedOrder: 'PED-0136', part: 'NP-2048', piece: 'Buje cónico de bronce', client: 'Minera Sierra Sur',
    photo: 'buje-miniatura', quantity: 50, completed: 31, phase: 'En mecanizado', tone: 'accent',
    date: '04/12/2026', priority: 'Alta', delayed: true, note: 'Revisar herramental antes de continuar el lote.',
  },
  {
    id: 'OP-1052', acceptedOrder: 'PED-0127', part: 'NP-1092', piece: 'Eje piñón tratado', client: 'Operaciones Cordillera',
    photo: 'eje-pinon', quantity: 20, completed: 18, phase: 'Control de calidad', tone: 'good',
    date: '03/12/2026', priority: 'Normal', delayed: false, note: 'Inspección dimensional pendiente para el saldo.',
  },
  {
    id: 'OP-1058', acceptedOrder: 'PED-0138', part: 'NP-3301', piece: 'Corona dentada', client: 'Minera Sierra Sur',
    photo: 'corona-dentada', quantity: 8, completed: 2, phase: 'Tratamiento térmico', tone: 'neutral',
    date: '09/12/2026', priority: 'Normal', delayed: false, note: 'Continuar con el ciclo programado de revenido.',
  },
];

export function findOrder(id: string) {
  return orders.find((order) => order.id === id);
}

export function completion(order: DemoOrder) {
  return Math.round(order.completed / order.quantity * 100);
}

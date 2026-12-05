export const movimientosSeedDemo = [
  { id: 'c-01', tipo: 'cobro', estado: 'pendiente', tercero: 'Cliente DEMO Horizonte', documento: 'DEMO-C001', concepto: 'Servicio de mecanizado', centimos: 245000, fecha: '2026-12-01', vence: '2026-12-18' },
  { id: 'c-02', tipo: 'cobro', estado: 'registrado', tercero: 'Cliente DEMO Valle', documento: 'DEMO-C002', concepto: 'Reparación de componente', centimos: 178050, fecha: '2026-12-02', vence: '2026-12-15' },
  { id: 'p-01', tipo: 'pago', estado: 'pendiente', tercero: 'Proveedor DEMO Prisma', documento: 'DEMO-P001', concepto: 'Insumos de taller', centimos: 83225, fecha: '2026-12-01', vence: '2026-12-12' },
  { id: 'p-02', tipo: 'pago', estado: 'registrado', tercero: 'Proveedor DEMO Delta', documento: 'DEMO-P002', concepto: 'Consumibles de producción', centimos: 45100, fecha: '2026-12-03', vence: '2026-12-16' },
] as const;

export function movimientoDemo(id: string) {
  return movimientosSeedDemo.find((item) => item.id === id);
}

export function consultarFinanzasDemo(tipo: string, estado: string, buscar: string) {
  const term = buscar.trim().toLocaleLowerCase('es-PE');
  const items = movimientosSeedDemo.filter((item) => (!tipo || item.tipo === tipo) && (!estado || item.estado === estado) &&
    [item.tercero, item.documento, item.concepto].some((value) => value.toLocaleLowerCase('es-PE').includes(term)));
  const sum = (t: string, e: string) => items.filter((item) => item.tipo === t && item.estado === e)
    .reduce((total, item) => total + item.centimos, 0);
  return {
    items,
    porCobrar: sum('cobro', 'pendiente'), porPagar: sum('pago', 'pendiente'), cobrados: sum('cobro', 'registrado'),
    pendientes: items.filter((item) => item.estado === 'pendiente').length,
  };
}

export function soles(centimos: number) {
  return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(centimos / 100);
}

export function formatCentimosInput(centimos: number): string {
  return (centimos / 100).toFixed(2);
}

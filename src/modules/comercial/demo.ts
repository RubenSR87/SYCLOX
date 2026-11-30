export const draft = {
  id: 'COT-2026-0440',
  version: 1,
  part: 'NP-4120',
  piece: 'Buje guía templado para molino SAG',
  company: 'Operaciones Cordillera',
  quantity: 12,
  days: 18,
  baseCents: 36_550,
  breakdown: [
    { label: 'Materiales', cents: 16_448 },
    { label: 'Mecanizado', cents: 12_792 },
    { label: 'Tratamiento y calidad', cents: 7_310 },
  ],
} as const;

export const requestExample = {
  id: 'SOL-0248',
  company: 'Operaciones Cordillera',
  title: 'Buje guía para molino SAG',
  quantity: 12,
  description: 'Fabricación de bujes guía según especificación de la solicitud. Se requiere validar el plano vigente.',
} as const;

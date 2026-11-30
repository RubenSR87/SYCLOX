export const parts = [
  {
    id: 'NP-2048', name: 'Buje cónico autolubricado de precisión', material: 'Bronce SAE 660', process: 'Mecanizado CNC',
    photo: 'buje-bronce', revision: 'Rev. D',
    description: 'Componente para chancado y molienda. La ranura interior permite distribuir el lubricante durante la operación.',
  },
  {
    id: 'NP-1092', name: 'Eje piñón tratado', material: 'Acero SAE 4340', process: 'Tratamiento térmico',
    photo: 'eje-pinon', revision: 'Rev. B',
    description: 'Eje para transmisión de carga en equipos de producción.',
  },
  {
    id: 'NP-3301', name: 'Corona dentada', material: 'Acero 42CrMo4', process: 'Tratamiento térmico',
    photo: 'corona-dentada', revision: 'Rev. A',
    description: 'Corona para transmisión mecánica en instalaciones de molienda.',
  },
  {
    id: 'NP-4120', name: 'Buje guía templado para molino SAG', material: 'Acero templado', process: 'Mecanizado CNC',
    photo: 'pieza-cotizacion', revision: 'Rev. A',
    description: 'Componente de guiado para un conjunto de molino SAG.',
  },
] as const;

export type DemoPart = (typeof parts)[number];

export function findPart(id: string) {
  return parts.find((part) => part.id === id);
}

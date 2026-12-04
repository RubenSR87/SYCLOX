import type {
  AdvertenciaCalculo,
  DatosCalculoEntrada,
  DesgloseCalculo,
  LineaCostoEntrada,
  ResultadoCalculo,
} from '@/server/db/types';
import { DomainError, type FieldError } from '@/server/http/problem';

const SCALE_INPUT = 4; // hasta 4 decimales en cantidades/costos/porcentajes
const ZERO_BIG = BigInt(0);
const ONE_BIG = BigInt(1);
const TWO_BIG = BigInt(2);
const HUNDRED_BIG = BigInt(100);
const THOUSAND_BIG = BigInt(1000);
const SCALE_FACTOR = BigInt(10000);
const SCALE_SQUARE = SCALE_FACTOR * SCALE_FACTOR;

function parseScaledDecimal(raw: string, scale = SCALE_INPUT): bigint | null {
  const trimmed = raw.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [intPart, fracPart = ''] = unsigned.split('.');
  if (fracPart.length > scale) {
    return null;
  }
  const paddedFrac = fracPart.padEnd(scale, '0');
  const value = BigInt(intPart + paddedFrac);
  return negative ? -value : value;
}

function formatCents(cents: bigint): string {
  const negative = cents < ZERO_BIG;
  const abs = negative ? -cents : cents;
  const intPart = abs / HUNDRED_BIG;
  const fracPart = abs % HUNDRED_BIG;
  return `${negative ? '-' : ''}${intPart}.${String(fracPart).padStart(2, '0')}`;
}

function divideRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= ZERO_BIG) {
    throw new Error('Denominator must be positive');
  }
  const negative = numerator < ZERO_BIG;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const rounded = remainder * TWO_BIG >= denominator ? quotient + ONE_BIG : quotient;
  return negative ? -rounded : rounded;
}

function validateAndParseInput(
  raw: unknown,
  referenceDate: string,
): {
  datos: DatosCalculoEntrada;
  hasMissingCost: boolean;
  desglose: DesgloseCalculo[];
  advertencias: AdvertenciaCalculo[];
  costoUnitarioCents: bigint | null;
  costoParcialCents: bigint;
  margenScaled: bigint;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos de cálculo deben ser un objeto válido.',
    });
  }

  const input = raw as Record<string, unknown>;
  const errors: FieldError[] = [];

  const cantidad = typeof input.cantidad === 'number' ? input.cantidad : Number(input.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    errors.push({ campo: 'cantidad', mensaje: 'Debe ser un número entero positivo.' });
  }

  const moneda = typeof input.moneda === 'string' ? input.moneda.trim().toUpperCase() : '';
  if (!/^[A-Z]{3}$/.test(moneda)) {
    errors.push({ campo: 'moneda', mensaje: 'Debe ser un código de moneda ISO de 3 letras (ej. USD).' });
  }

  const margenStr =
    typeof input.margenPct === 'number'
      ? String(input.margenPct)
      : typeof input.margenPct === 'string'
        ? input.margenPct.trim()
        : '';
  const margenScaled = parseScaledDecimal(margenStr, SCALE_INPUT);
  if (margenScaled === null || margenScaled < ZERO_BIG || margenScaled > THOUSAND_BIG * SCALE_FACTOR) {
    errors.push({ campo: 'margenPct', mensaje: 'El margen debe ser un decimal no negativo válido.' });
  }

  const rawCostos = Array.isArray(input.costos) ? input.costos : null;
  if (!rawCostos || rawCostos.length === 0) {
    errors.push({ campo: 'costos', mensaje: 'Debe incluir al menos una línea de costo.' });
  }

  const rawSupuestos = Array.isArray(input.supuestos) ? input.supuestos : [];
  const supuestos: string[] = [];
  for (let i = 0; i < rawSupuestos.length; i++) {
    if (typeof rawSupuestos[i] !== 'string') {
      errors.push({ campo: `supuestos[${i}]`, mensaje: 'Cada supuesto debe ser texto.' });
    } else if (rawSupuestos[i].trim()) {
      supuestos.push(rawSupuestos[i].trim());
    }
  }

  const validClasses = new Set(['material', 'proceso', 'otro']);
  const costosNormalizados: LineaCostoEntrada[] = [];
  const desglose: DesgloseCalculo[] = [];
  const advertencias: AdvertenciaCalculo[] = [];
  const missingLineDescriptions: string[] = [];

  let totalCostoScaled = ZERO_BIG;
  let hasMissingCost = false;
  let partialUnitCents = ZERO_BIG;

  if (rawCostos) {
    for (let i = 0; i < rawCostos.length; i++) {
      const lineRaw = rawCostos[i];
      if (!lineRaw || typeof lineRaw !== 'object' || Array.isArray(lineRaw)) {
        errors.push({ campo: `costos[${i}]`, mensaje: 'Línea de costo inválida.' });
        continue;
      }
      const line = lineRaw as Record<string, unknown>;
      const clase = typeof line.clase === 'string' ? line.clase.trim() : '';
      if (!validClasses.has(clase)) {
        errors.push({ campo: `costos[${i}].clase`, mensaje: 'Debe ser material, proceso u otro.' });
      }

      const concepto = typeof line.concepto === 'string' ? line.concepto.trim() : '';
      if (!concepto) {
        errors.push({ campo: `costos[${i}].concepto`, mensaje: 'El concepto es obligatorio.' });
      }

      const unidad = typeof line.unidad === 'string' ? line.unidad.trim() : '';
      if (!unidad) {
        errors.push({ campo: `costos[${i}].unidad`, mensaje: 'La unidad es obligatoria.' });
      }

      const qtyStr =
        typeof line.cantidadPorUnidad === 'number'
          ? String(line.cantidadPorUnidad)
          : typeof line.cantidadPorUnidad === 'string'
            ? line.cantidadPorUnidad.trim()
            : '';
      const qtyScaled = parseScaledDecimal(qtyStr, SCALE_INPUT);
      if (qtyScaled === null || qtyScaled <= ZERO_BIG) {
        errors.push({
          campo: `costos[${i}].cantidadPorUnidad`,
          mensaje: 'La cantidad por unidad debe ser positiva.',
        });
      }

      let costStr: string | null = null;
      let costScaled: bigint | null = null;
      if (line.costoUnitario !== null && line.costoUnitario !== undefined && line.costoUnitario !== '') {
        costStr =
          typeof line.costoUnitario === 'number'
            ? String(line.costoUnitario)
            : typeof line.costoUnitario === 'string'
              ? line.costoUnitario.trim()
              : '';
        costScaled = parseScaledDecimal(costStr, SCALE_INPUT);
        if (costScaled === null || costScaled < ZERO_BIG) {
          errors.push({
            campo: `costos[${i}].costoUnitario`,
            mensaje: 'El costo unitario no puede ser negativo ni inválido.',
          });
        }
      }

      const referencia = typeof line.referencia === 'string' ? line.referencia.trim() || undefined : undefined;
      const vigenteHasta =
        typeof line.vigenteHasta === 'string' ? line.vigenteHasta.trim() || undefined : undefined;
      if (vigenteHasta && !/^\d{4}-\d{2}-\d{2}$/.test(vigenteHasta)) {
        errors.push({
          campo: `costos[${i}].vigenteHasta`,
          mensaje: 'La fecha de vigencia debe tener formato YYYY-MM-DD.',
        });
      }

      let supuestoManual: { origen: string; justificacion: string } | undefined;
      if (line.supuestoManual !== null && line.supuestoManual !== undefined) {
        if (typeof line.supuestoManual !== 'object' || Array.isArray(line.supuestoManual)) {
          errors.push({
            campo: `costos[${i}].supuestoManual`,
            mensaje: 'El supuesto manual debe incluir origen y justificación.',
          });
        } else {
          const sm = line.supuestoManual as Record<string, unknown>;
          const origen = typeof sm.origen === 'string' ? sm.origen.trim() : '';
          const justificacion = typeof sm.justificacion === 'string' ? sm.justificacion.trim() : '';
          if (!origen || !justificacion) {
            errors.push({
              campo: `costos[${i}].supuestoManual`,
              mensaje: 'Un supuesto manual requiere origen y justificación.',
            });
          } else {
            supuestoManual = { origen, justificacion };
          }
        }
      }

      let subtotalPorUnidad: string | null = null;
      if (qtyScaled !== null && costScaled !== null) {
        const lineCents = divideRoundHalfUp(qtyScaled * costScaled * HUNDRED_BIG, SCALE_SQUARE);
        partialUnitCents += lineCents;
        totalCostoScaled += qtyScaled * costScaled;
        subtotalPorUnidad = formatCents(lineCents);
      } else if (costStr === null) {
        hasMissingCost = true;
        missingLineDescriptions.push(`${concepto || `línea ${i + 1}`} (${qtyStr || '?'} ${unidad || 'ud'})`);
      }

      if (vigenteHasta && vigenteHasta < referenceDate) {
        advertencias.push({
          codigo: 'COSTO_VENCIDO',
          mensaje: `El costo de "${concepto || `línea ${i + 1}`}" venció el ${vigenteHasta}.`,
          bloqueaAprobacion: true,
        });
      }

      if (supuestoManual) {
        advertencias.push({
          codigo: 'SUPUESTO_MANUAL',
          mensaje: `Supuesto manual en "${concepto}": ${supuestoManual.origen} — ${supuestoManual.justificacion}.`,
          bloqueaAprobacion: false,
        });
      }

      costosNormalizados.push({
        clase: (validClasses.has(clase) ? clase : 'otro') as LineaCostoEntrada['clase'],
        concepto,
        unidad,
        cantidadPorUnidad: qtyStr,
        costoUnitario: costStr,
        ...(referencia ? { referencia } : {}),
        ...(vigenteHasta ? { vigenteHasta } : {}),
        ...(supuestoManual ? { supuestoManual } : {}),
      });

      desglose.push({
        clase: (validClasses.has(clase) ? clase : 'otro') as DesgloseCalculo['clase'],
        concepto,
        unidad,
        cantidadPorUnidad: qtyStr,
        costoUnitario: costStr,
        subtotal: subtotalPorUnidad,
        subtotalPorUnidad,
        referencia: referencia ?? null,
        vigenteHasta: vigenteHasta ?? null,
        supuestoManual: supuestoManual ?? null,
      });
    }
  }

  if (errors.length > 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos de cálculo contienen errores de validación.',
      errors,
    });
  }

  if (hasMissingCost) {
    const partialText = formatCents(partialUnitCents);
    for (const desc of missingLineDescriptions) {
      advertencias.unshift({
        codigo: 'COSTO_FALTANTE',
        mensaje: `Importe pendiente para ${desc}. Costo parcial conocido: ${partialText} ${moneda}/ud.`,
        bloqueaAprobacion: true,
      });
    }
  }

  const costoUnitarioCents = hasMissingCost
    ? null
    : divideRoundHalfUp(totalCostoScaled * HUNDRED_BIG, SCALE_SQUARE);

  return {
    datos: {
      cantidad,
      moneda,
      margenPct: margenStr,
      costos: costosNormalizados,
      supuestos,
    },
    hasMissingCost,
    desglose,
    advertencias,
    costoUnitarioCents,
    costoParcialCents: partialUnitCents,
    margenScaled: margenScaled!,
  };
}

export function calcularCotizacion(rawDatos: unknown, fechaCalculo?: string): {
  datos: DatosCalculoEntrada;
  calculo: ResultadoCalculo;
} {
  const referenceDate = fechaCalculo ?? new Date().toISOString().slice(0, 10);
  const parsed = validateAndParseInput(rawDatos, referenceDate);

  let precioUnitario: string | null = null;
  let importeTotal: string | null = null;

  if (parsed.costoUnitarioCents !== null) {
    const multiplierNumerator = HUNDRED_BIG * SCALE_FACTOR + parsed.margenScaled;
    const multiplierDenominator = HUNDRED_BIG * SCALE_FACTOR;
    const unitPriceCents = divideRoundHalfUp(
      parsed.costoUnitarioCents * multiplierNumerator,
      multiplierDenominator,
    );
    const totalCents = unitPriceCents * BigInt(parsed.datos.cantidad);
    precioUnitario = formatCents(unitPriceCents);
    importeTotal = formatCents(totalCents);
  }

  return {
    datos: parsed.datos,
    calculo: {
      costoUnitario: parsed.costoUnitarioCents !== null ? formatCents(parsed.costoUnitarioCents) : null,
      costoParcialConocido: formatCents(parsed.costoParcialCents),
      precioUnitario,
      importeTotal,
      moneda: parsed.datos.moneda,
      cantidad: parsed.datos.cantidad,
      fechaCalculo: referenceDate,
      desglose: parsed.desglose,
      advertencias: parsed.advertencias,
    },
  };
}

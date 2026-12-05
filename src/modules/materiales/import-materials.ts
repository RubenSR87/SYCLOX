import { createHash, randomUUID } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import type { Actor } from '@/server/auth/actor';
import { requirePermission } from '@/server/auth/guards';
import { readState, withTransaction } from '@/server/db/storage';
import type { SycloxDatabase } from '@/server/db/types';
import { DomainError } from '@/server/http/problem';
import { insertConsumo, parseConsumoInput, prepareConsumo } from './materials-service';

export const camposImportacion = ['origen', 'orden', 'materialId', 'unidad', 'fecha', 'cantidad'] as const;
type Column = (typeof camposImportacion)[number];

function invalid(detail: string, status = 422): never {
  throw new DomainError({ status, code: status === 409 ? 'IMPORTACION_EN_CONFLICTO' : 'DATOS_INVALIDOS', detail });
}

function checkWorkbookSize(bytes: Buffer) {
  // Limit the declared expansion of small OOXML workbooks before parsing their contents.
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || end + 22 > bytes.length) invalid('Contenedor XLSX inválido.');
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  let total = 0;
  if (count < 1 || count > 100) invalid('El libro excede el límite de entradas.');
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50) invalid('Directorio XLSX inválido.');
    total += bytes.readUInt32LE(offset + 24);
    if (total > 8_000_000) invalid('El libro descomprimido excede el límite de tamaño.');
    offset += 46 + bytes.readUInt16LE(offset + 28) + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
}

async function readRows(file: File) {
  if (file.size === 0 || file.size > 1_000_000) invalid('El archivo debe contener hasta 1 MB.');
  const bytes = Buffer.from(await file.arrayBuffer());
  try {
    const extension = file.name.toLowerCase().split('.').at(-1);
    let rows: unknown[][];
    if (extension === 'csv') {
      rows = parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), { bom: true, skip_empty_lines: true, max_record_size: 4096 });
    } else if (extension === 'xlsx') {
      checkWorkbookSize(bytes);
      rows = await readSheet(bytes);
    } else {
      invalid('Usa un archivo CSV UTF-8 o XLSX.');
    }
    if (rows.length < 2 || rows.length > 501 || rows.some((row) => row.length > 30)) {
      invalid('Se admite una hoja con encabezado, hasta 500 filas y 30 columnas.');
    }
    return { rows, fileHash: createHash('sha256').update(bytes).digest('hex') };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    invalid('No se pudo interpretar el archivo. Revisa su formato y columnas.');
  }
}

function cell(value: unknown) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim();
}

export async function importMaterials(actor: Actor, file: File, mappingValue: unknown, expected: string | null) {
  requirePermission(actor, 'materiales.importar');
  requirePermission(actor, 'materiales.consumos.crear');
  const { rows, fileHash } = await readRows(file);
  const columns = rows[0].map(cell);
  if (columns.some((value) => !value || value.length > 100) || new Set(columns).size !== columns.length) {
    invalid('Los encabezados deben ser únicos y no pueden estar vacíos.');
  }
  const requested = mappingValue && typeof mappingValue === 'object' ? mappingValue as Record<string, unknown> : {};
  const mapping = Object.fromEntries(camposImportacion.map((field) => [
    field, typeof requested[field] === 'string' ? requested[field] : columns.includes(field) ? field : '',
  ])) as Record<Column, string>;
  const mappingReady = Object.values(mapping).every((item) => columns.includes(item)) &&
    new Set(Object.values(mapping)).size === camposImportacion.length;
  const huella = createHash('sha256').update(JSON.stringify([fileHash, mapping])).digest('hex');
  const evaluate = (db: SycloxDatabase) => {
    const items: { origen: string; prepared: ReturnType<typeof prepareConsumo> }[] = [];
    const issues: { fila: number; mensaje: string }[] = [];
    const seen = new Set((db.importacionesMateriales ?? []).flatMap((batch) => batch.registros.map((row) => row.origen)));
    for (const [index, row] of rows.slice(1).entries()) {
      try {
        if (!mappingReady) invalid('Completa la correspondencia de columnas.');
        const rowInput = Object.fromEntries(camposImportacion.map((field) => [field, cell(row[columns.indexOf(mapping[field])])]));
        if (!/^[\w.-]{1,80}$/.test(rowInput.origen)) invalid('Identificador externo inválido.');
        const prepared = prepareConsumo(db, actor, rowInput.orden, parseConsumoInput(rowInput));
        const origin = `${prepared.order.empresaId}:${rowInput.origen}`;
        if (seen.has(origin)) invalid('Identificador externo duplicado para la empresa.');
        seen.add(origin);
        items.push({ origen: origin, prepared });
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        issues.push({ fila: index + 2, mensaje: error.message });
      }
    }
    return { items, issues };
  };
  if (expected === null) {
    const { items, issues } = evaluate(await readState());
    return {
      columns, mapping, huella, validas: items.length,
      rechazadas: mappingReady ? issues.length : 0, revision: mappingReady ? 0 : issues.length,
      issues, muestra: rows.slice(1, 6).map((row) => row.map(cell)),
    };
  }
  if (huella !== expected) invalid('El archivo o la correspondencia cambiaron. Previsualiza nuevamente.', 409);
  return withTransaction((db) => {
    const { items, issues } = evaluate(db);
    if (issues.length) invalid('El archivo ya contiene duplicados o cambió la validez de sus filas.', 409);
    const registros = items.map(({ origen, prepared }) => {
      const row = insertConsumo(db, actor, prepared);
      return { origen, ordenId: row.ordenId, consumoId: row.id };
    });
    const id = randomUUID();
    (db.importacionesMateriales ??= []).push({
      id, huella, archivo: file.name.slice(0, 160), autorId: actor.usuarioId, fecha: new Date().toISOString(), registros,
    });
    return { id, importadas: registros.length };
  });
}

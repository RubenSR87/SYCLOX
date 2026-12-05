export interface HanexCotizacionPdfInput {
  codigo: string;
  numeroDocumento: string;
  tipoDocumento: 'BOLETA DE VENTA COMERCIAL' | 'COTIZACIÓN COMERCIAL';
  adquirienteNombre: string;
  adquirienteRuc: string;
  adquirienteDireccion: string;
  fechaEmision: string;
  fechaVencimiento: string;
  formaPago: string;
  condicionPago: string;
  moneda: string;
  tiempoEntrega: string;
  vendedor: string;
  itemCodigo: string;
  itemDescripcion: string;
  itemNumeroParte: string;
  cantidad: number;
  unidadMedida: string;
  valorUnitarioSinIgv: number;
  descuento: number;
  precioUnitarioConIgv: number;
  importeTotal: number;
}

export interface HanexGuiaRemisionPdfInput {
  serieNumero: string;
  destinatarioRuc: string;
  destinatarioNombre: string;
  destinatarioDireccion: string;
  motivo: string;
  pesoKg: string;
  fechaEmision: string;
  fechaTraslado: string;
  fechaEntrega: string;
  puntoPartida: string;
  puntoDestino: string;
  conductorNombre: string;
  conductorLicencia: string;
  vehiculoPlaca: string;
  itemCodigo: string;
  itemDescripcion: string;
  itemNumeroParte: string;
  cantidad: number;
  unidadMedida: string;
  ordenCompraRef: string;
  hashVerificacion: string;
}

const HANEX_RAZON = 'HANEX S.A.C.';
const HANEX_RUC = '20605610332';
const HANEX_DIRECCION = 'JR. EGIDIO VALENTINI NRO. 629 LA VICTORIA LIMA LIMA';
const HANEX_TELEFONOS = '960775350 - 996667520';
const HANEX_EMAIL = 'hanexsac@gmail.com';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const LEFT = 34;
const RIGHT = PAGE_W - 34;
const CONTENT_W = RIGHT - LEFT;

function toWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B5/g, 'u')
    .replace(/[^\x20-\xFF]/g, '?');
}

function pdfEscape(text: string): string {
  const safe = toWinAnsi(text);
  let out = '';
  for (let i = 0; i < safe.length; i += 1) {
    const ch = safe[i];
    if (ch === '\\' || ch === '(' || ch === ')') {
      out += '\\' + ch;
    } else {
      out += ch;
    }
  }
  return out;
}

function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  const factor = bold ? 0.56 : 0.52;
  return text.length * fontSize * factor;
}

function wrapText(text: string, maxWidth: number, fontSize: number, bold = false): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimateTextWidth(candidate, fontSize, bold) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatDateDmy(value: string): string {
  const trimmed = value.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return value.trim() || '-';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatNum2(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(2);
}

const UNIDADES = [
  '',
  'UN',
  'DOS',
  'TRES',
  'CUATRO',
  'CINCO',
  'SEIS',
  'SIETE',
  'OCHO',
  'NUEVE',
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISEIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
  'VEINTE',
];
const DECENAS = ['', '', 'VEINTI', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
];

function chunkToWords(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (c > 0) parts.push(CENTENAS[c]);
  if (rest > 0) {
    if (rest <= 20) {
      parts.push(UNIDADES[rest]);
    } else {
      const d = Math.floor(rest / 10);
      const u = rest % 10;
      if (d === 2) {
        parts.push(`VEINTI${UNIDADES[u]}`);
      } else if (u === 0) {
        parts.push(DECENAS[d]);
      } else {
        parts.push(`${DECENAS[d]} Y ${UNIDADES[u]}`);
      }
    }
  }
  return parts.join(' ');
}

function integerToSpanishWords(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return 'CERO';
  const intVal = Math.floor(n);
  const millions = Math.floor(intVal / 1_000_000);
  const thousands = Math.floor((intVal % 1_000_000) / 1000);
  const hundreds = intVal % 1000;
  const parts: string[] = [];

  if (millions === 1) parts.push('UN MILLON');
  else if (millions > 1) parts.push(`${chunkToWords(millions)} MILLONES`);

  if (thousands === 1) parts.push('MIL');
  else if (thousands > 1) parts.push(`${chunkToWords(thousands)} MIL`);

  if (hundreds > 0) parts.push(chunkToWords(hundreds));

  return parts.join(' ').trim() || 'CERO';
}

export function numeroALetras(monto: number, moneda: string): string {
  const safe = Number.isFinite(monto) && monto >= 0 ? monto : 0;
  const entero = Math.floor(safe);
  const centavos = Math.round((safe - entero) * 100);
  const paddedCentavos = String(centavos === 100 ? 0 : centavos).padStart(2, '0');
  const adjustedEntero = centavos === 100 ? entero + 1 : entero;
  const monedaLabel =
    moneda.toUpperCase() === 'USD'
      ? 'US Dollar'
      : moneda.toUpperCase() === 'PEN'
        ? 'Soles'
        : moneda;
  return `${integerToSpanishWords(adjustedEntero)} CON ${paddedCentavos}/100 ${monedaLabel}`;
}

class PdfCanvas {
  private ops: string[] = [];

  private yPdf(topY: number): number {
    return PAGE_H - topY;
  }

  setStrokeColor(r: number, g: number, b: number) {
    this.ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  }

  setFillColor(r: number, g: number, b: number) {
    this.ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
  }

  setLineWidth(w: number) {
    this.ops.push(`${w.toFixed(2)} w`);
  }

  line(x1: number, topY1: number, x2: number, topY2: number) {
    this.ops.push(`${x1.toFixed(2)} ${this.yPdf(topY1).toFixed(2)} m ${x2.toFixed(2)} ${this.yPdf(topY2).toFixed(2)} l S`);
  }

  rect(x: number, topY: number, width: number, height: number, mode: 'S' | 'f' | 'B' = 'S') {
    const bottomY = this.yPdf(topY + height);
    this.ops.push(`${x.toFixed(2)} ${bottomY.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re ${mode}`);
  }

  text(
    value: string,
    x: number,
    topY: number,
    options?: { size?: number; bold?: boolean; align?: 'left' | 'right' | 'center'; boxWidth?: number; rgb?: [number, number, number] },
  ) {
    const size = options?.size ?? 9;
    const bold = options?.bold ?? false;
    const fontName = bold ? 'F2' : 'F1';
    const [r, g, b] = options?.rgb ?? [0.1, 0.13, 0.17];
    const clean = value ?? '';
    let drawX = x;
    if (options?.align === 'right' && options.boxWidth !== undefined) {
      drawX = x + options.boxWidth - estimateTextWidth(clean, size, bold);
    } else if (options?.align === 'center' && options.boxWidth !== undefined) {
      drawX = x + Math.max(0, (options.boxWidth - estimateTextWidth(clean, size, bold)) / 2);
    }
    this.ops.push(
      `BT ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg /${fontName} ${size.toFixed(1)} Tf ${drawX.toFixed(2)} ${this.yPdf(topY).toFixed(2)} Td (${pdfEscape(clean)}) Tj ET`,
    );
  }

  wrappedText(
    value: string,
    x: number,
    topY: number,
    maxWidth: number,
    options?: { size?: number; bold?: boolean; lineHeight?: number; rgb?: [number, number, number] },
  ): number {
    const size = options?.size ?? 8.5;
    const lineHeight = options?.lineHeight ?? size + 3;
    const lines = wrapText(value, maxWidth, size, options?.bold);
    lines.forEach((line, idx) => {
      this.text(line, x, topY + idx * lineHeight, {
        size,
        bold: options?.bold,
        rgb: options?.rgb,
      });
    });
    return topY + lines.length * lineHeight;
  }

  buildPdf(): Buffer {
    const streamStr = this.ops.join('\n');
    const streamBytes = Buffer.from(streamStr, 'latin1');

    const objects: Buffer[] = [
      Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'ascii'),
      Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'ascii'),
      Buffer.from(
        `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
        'ascii',
      ),
      Buffer.from(
        '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
        'ascii',
      ),
      Buffer.from(
        '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
        'ascii',
      ),
      Buffer.concat([
        Buffer.from(`6 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`, 'ascii'),
        streamBytes,
        Buffer.from('\nendstream\nendobj\n', 'ascii'),
      ]),
    ];

    const header = Buffer.from('%PDF-1.4\n', 'ascii');
    const chunks: Buffer[] = [header];
    const offsets: number[] = [0];
    let currentOffset = header.length;

    for (const obj of objects) {
      offsets.push(currentOffset);
      chunks.push(obj);
      currentOffset += obj.length;
    }

    const xrefOffset = currentOffset;
    const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
    for (let i = 1; i < offsets.length; i += 1) {
      xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(Buffer.from(xrefLines.join('') + trailer, 'ascii'));

    return Buffer.concat(chunks);
  }
}

function drawHanexHeader(
  canvas: PdfCanvas,
  rightBoxTitleLines: string[],
  rightBoxCode: string,
) {
  // Logo badge
  canvas.setFillColor(0.18, 0.21, 0.24);
  canvas.rect(LEFT + 70, 34, 96, 52, 'f');
  canvas.setFillColor(0.84, 0.56, 0.14);
  canvas.rect(LEFT + 102, 42, 32, 18, 'f');
  canvas.text('HANEX SAC', LEFT + 70, 72, {
    size: 11,
    bold: true,
    align: 'center',
    boxWidth: 96,
    rgb: [1, 1, 1],
  });
  canvas.text('Creatividad y Precision', LEFT + 70, 82, {
    size: 6.5,
    align: 'center',
    boxWidth: 96,
    rgb: [0.85, 0.85, 0.85],
  });

  // Left company data below logo
  canvas.text(HANEX_RAZON, LEFT, 106, { size: 11, bold: true, align: 'center', boxWidth: 235 });
  canvas.text(HANEX_DIRECCION, LEFT, 120, { size: 7.5, align: 'center', boxWidth: 235 });
  canvas.text(`Teléfono: ${HANEX_TELEFONOS}`, LEFT, 132, { size: 7.5, align: 'center', boxWidth: 235 });
  canvas.text(`Email: ${HANEX_EMAIL}`, LEFT, 143, { size: 7.5, align: 'center', boxWidth: 235 });

  // Right document box
  const boxX = 326;
  const boxW = RIGHT - boxX;
  const boxTop = 34;
  const boxH = 104;
  canvas.setStrokeColor(0.6, 0.63, 0.67);
  canvas.setLineWidth(0.9);
  canvas.rect(boxX, boxTop, boxW, boxH, 'S');
  canvas.line(boxX, boxTop + 28, RIGHT, boxTop + 28);
  canvas.line(boxX, boxTop + 72, RIGHT, boxTop + 72);

  canvas.text(`R.U.C. ${HANEX_RUC}`, boxX, boxTop + 18, {
    size: 11,
    bold: true,
    align: 'center',
    boxWidth: boxW,
  });

  if (rightBoxTitleLines.length === 1) {
    canvas.text(rightBoxTitleLines[0], boxX, boxTop + 53, {
      size: 10.5,
      bold: true,
      align: 'center',
      boxWidth: boxW,
    });
  } else {
    canvas.text(rightBoxTitleLines[0], boxX, boxTop + 46, {
      size: 10,
      bold: true,
      align: 'center',
      boxWidth: boxW,
    });
    canvas.text(rightBoxTitleLines[1] ?? '', boxX, boxTop + 60, {
      size: 10,
      bold: true,
      align: 'center',
      boxWidth: boxW,
    });
  }

  canvas.text(rightBoxCode, boxX, boxTop + 92, {
    size: 11,
    bold: true,
    align: 'center',
    boxWidth: boxW,
  });
}

export function buildCotizacionComprobantePdf(input: HanexCotizacionPdfInput): Buffer {
  const canvas = new PdfCanvas();

  drawHanexHeader(canvas, [input.tipoDocumento], `N° ${input.numeroDocumento}`);

  canvas.setStrokeColor(0.15, 0.17, 0.2);
  canvas.setLineWidth(1.1);
  canvas.line(LEFT, 160, RIGHT, 160);

  // Adquiriente + commercial details
  canvas.text('ADQUIRIENTE', LEFT, 178, { size: 9.5, bold: true });
  canvas.text('NOMBRE', LEFT, 196, { size: 8 });
  canvas.text(`: ${input.adquirienteNombre}`, LEFT + 76, 196, { size: 8, bold: true });
  canvas.text('RUC', LEFT, 210, { size: 8 });
  canvas.text(`: ${input.adquirienteRuc}`, LEFT + 76, 210, { size: 8 });
  canvas.text('DIRECCIÓN', LEFT, 224, { size: 8 });
  const afterDirY = canvas.wrappedText(`: ${input.adquirienteDireccion}`, LEFT + 76, 224, 210, {
    size: 8,
    lineHeight: 11,
  });

  const metaX = 338;
  const metaValX = 450;
  const metaRows: [string, string][] = [
    ['FECHA DE EMISIÓN', formatDateDmy(input.fechaEmision)],
    ['FECHA DE VENCIMIENTO', formatDateDmy(input.fechaVencimiento)],
    ['FORMA DE PAGO', input.formaPago],
    ['CONDICIÓN DE PAGO', input.condicionPago],
    ['TIPO DE MONEDA', input.moneda],
    ['TIEMPO DE ENTREGA', input.tiempoEntrega],
  ];
  metaRows.forEach(([label, val], idx) => {
    const y = 196 + idx * 14;
    canvas.text(label, metaX, y, { size: 7.5 });
    canvas.text(`: ${val}`, metaValX, y, { size: 8 });
  });

  const dividerY = Math.max(afterDirY + 12, 286);
  canvas.line(LEFT, dividerY, RIGHT, dividerY);

  const vendorY = dividerY + 16;
  canvas.text(`VENDEDOR : ${input.vendedor} · Ref. ${input.codigo}`, LEFT, vendorY, { size: 8 });

  // Items table
  const tableTop = vendorY + 18;
  const cols = [
    { label: 'CÓDIGO', width: 58, align: 'left' as const },
    { label: 'DESCRIPCIÓN', width: 146, align: 'left' as const },
    { label: 'N PARTE', width: 62, align: 'left' as const },
    { label: 'CANT.', width: 34, align: 'right' as const },
    { label: 'U. M.', width: 34, align: 'center' as const },
    { label: 'V. UNIT.', width: 48, align: 'right' as const },
    { label: 'DSCTO', width: 38, align: 'right' as const },
    { label: 'P. UNIT.', width: 50, align: 'right' as const },
    { label: 'VALOR TOTAL', width: CONTENT_W - 470, align: 'right' as const },
  ];

  canvas.setStrokeColor(0.25, 0.28, 0.32);
  canvas.setLineWidth(0.7);
  canvas.rect(LEFT, tableTop, CONTENT_W, 18, 'S');
  let cursorX = LEFT;
  for (const col of cols) {
    canvas.text(col.label, cursorX + 3, tableTop + 12, {
      size: 7.2,
      bold: true,
      align: col.align,
      boxWidth: col.width - 6,
    });
    cursorX += col.width;
  }

  const descLines = wrapText(input.itemDescripcion, cols[1].width - 8, 7.5);
  const rowH = Math.max(24, descLines.length * 10 + 10);
  const rowTop = tableTop + 18;
  canvas.line(LEFT, rowTop + rowH, RIGHT, rowTop + rowH);

  const cellValues = [
    input.itemCodigo,
    input.itemDescripcion,
    input.itemNumeroParte,
    String(input.cantidad),
    input.unidadMedida,
    formatNum2(input.valorUnitarioSinIgv),
    formatNum2(input.descuento),
    formatNum2(input.precioUnitarioConIgv),
    formatNum2(input.importeTotal),
  ];

  cursorX = LEFT;
  cols.forEach((col, idx) => {
    const val = cellValues[idx];
    if (idx === 1) {
      canvas.wrappedText(val, cursorX + 3, rowTop + 12, col.width - 6, { size: 7.5, lineHeight: 10 });
    } else {
      canvas.text(val, cursorX + 3, rowTop + 12, {
        size: 7.5,
        align: col.align,
        boxWidth: col.width - 6,
      });
    }
    cursorX += col.width;
  });

  // Totals + Bank info
  const footerTop = rowTop + rowH + 22;
  const totalWords = numeroALetras(input.importeTotal, input.moneda);
  canvas.wrappedText(`SON : ${totalWords}`, LEFT, footerTop, 310, { size: 8, bold: true, lineHeight: 11 });

  canvas.text('Cuentas Bancarias', LEFT, footerTop + 26, { size: 8, bold: true });
  canvas.text('BCP CUENTA DOLARES', LEFT, footerTop + 42, { size: 7.5, bold: true });
  canvas.text('N/C: 191-9902474-1-98', LEFT, footerTop + 53, { size: 7.5 });
  canvas.text('CCI: 00219100990247419857', LEFT, footerTop + 64, { size: 7.5 });

  canvas.text('BCP CUENTA SOLES', LEFT, footerTop + 82, { size: 7.5, bold: true });
  canvas.text('N/C: 193-8739497-0-45', LEFT, footerTop + 93, { size: 7.5 });
  canvas.text('CCI: 00219300873949704510', LEFT, footerTop + 104, { size: 7.5 });

  const baseGravada = input.importeTotal / 1.18;
  const igv = input.importeTotal - baseGravada;

  const totLabelX = 365;
  const totValX = 485;
  const totRows: [string, string, boolean][] = [
    ['OPERACIÓN GRAVADA :', formatNum2(baseGravada), false],
    ['OPERACIÓN INAFECTA :', '0.00', false],
    ['IGV (18%) :', formatNum2(igv), false],
    ['IMPORTE TOTAL :', formatNum2(input.importeTotal), true],
  ];
  totRows.forEach(([label, val, bold], idx) => {
    const y = footerTop + idx * 14;
    canvas.text(label, totLabelX, y, { size: 8, bold });
    canvas.text(val, totValX, y, { size: 8.5, bold, align: 'right', boxWidth: RIGHT - totValX });
  });

  canvas.setStrokeColor(0.75, 0.78, 0.82);
  canvas.line(LEFT, 776, RIGHT, 776);
  canvas.text(
    'Generado por SYCLOX · HANEX S.A.C. · Representación comercial pre-emisión (integración EMITE / SUNAT pendiente).',
    LEFT,
    792,
    { size: 7, align: 'center', boxWidth: CONTENT_W, rgb: [0.35, 0.4, 0.45] },
  );

  return canvas.buildPdf();
}

export function buildGuiaRemisionPdf(input: HanexGuiaRemisionPdfInput): Buffer {
  const canvas = new PdfCanvas();

  drawHanexHeader(
    canvas,
    ['GUÍA DE REMISIÓN ELECTRÓNICA', 'REMITENTE'],
    input.serieNumero,
  );

  // Destinatario & Traslado box
  const box1Top = 166;
  const box1H = 98;
  canvas.setStrokeColor(0.65, 0.68, 0.72);
  canvas.setLineWidth(0.7);
  canvas.rect(LEFT, box1Top, CONTENT_W, box1H, 'S');

  canvas.text('DESTINATARIO', LEFT + 10, box1Top + 16, { size: 9, bold: true });
  canvas.text('RUC :', LEFT + 10, box1Top + 34, { size: 8 });
  canvas.text(input.destinatarioRuc, LEFT + 68, box1Top + 34, { size: 8 });
  canvas.text('Nombre :', LEFT + 10, box1Top + 48, { size: 8 });
  canvas.wrappedText(input.destinatarioNombre, LEFT + 68, box1Top + 48, 225, { size: 8, bold: true, lineHeight: 11 });
  canvas.text('Dirección :', LEFT + 10, box1Top + 66, { size: 8 });
  canvas.wrappedText(input.destinatarioDireccion, LEFT + 68, box1Top + 66, 225, { size: 7.8, lineHeight: 10 });

  const rightMetaX = 326;
  const rightMetaValX = 434;
  const rows1: [string, string][] = [
    ['Motivo :', input.motivo],
    ['Peso :', `${input.pesoKg} KGM`],
    ['Fecha de emisión :', formatDateDmy(input.fechaEmision)],
    ['Fecha de traslado :', formatDateDmy(input.fechaTraslado)],
    ['Fecha de entrega :', formatDateDmy(input.fechaEntrega)],
  ];
  rows1.forEach(([label, val], idx) => {
    const y = box1Top + 34 + idx * 13;
    canvas.text(label, rightMetaX, y, { size: 8 });
    canvas.text(val, rightMetaValX, y, { size: 8 });
  });

  // Punto de partida / destino & Transporte / Conductor
  const box2Top = box1Top + box1H + 10;
  const box2H = 92;
  canvas.rect(LEFT, box2Top, CONTENT_W, box2H, 'S');
  canvas.text('PUNTO DE PARTIDA / DESTINO', LEFT + 10, box2Top + 16, { size: 9, bold: true });
  canvas.text('Partida :', LEFT + 10, box2Top + 34, { size: 8 });
  canvas.wrappedText(input.puntoPartida, LEFT + 68, box2Top + 34, 220, { size: 7.8, lineHeight: 10.5 });
  canvas.text('Destino :', LEFT + 10, box2Top + 64, { size: 8 });
  canvas.wrappedText(input.puntoDestino, LEFT + 68, box2Top + 64, 220, { size: 7.8, lineHeight: 10.5 });

  canvas.text('TRANSPORTE / CONDUCTOR', rightMetaX, box2Top + 16, { size: 9, bold: true });
  canvas.text('Nombre(s) :', rightMetaX, box2Top + 34, { size: 8 });
  canvas.wrappedText(input.conductorNombre, rightMetaValX, box2Top + 34, 120, { size: 8, lineHeight: 10.5 });
  canvas.text('Licencia(s) :', rightMetaX, box2Top + 62, { size: 8 });
  canvas.text(input.conductorLicencia, rightMetaValX, box2Top + 62, { size: 8 });
  canvas.text('Placa(s) :', rightMetaX, box2Top + 78, { size: 8 });
  canvas.text(input.vehiculoPlaca, rightMetaValX, box2Top + 78, { size: 8, bold: true });

  // Items table
  const tableTop = box2Top + box2H + 16;
  const gCols = [
    { label: 'N°', width: 28, align: 'center' as const },
    { label: 'Código', width: 68, align: 'left' as const },
    { label: 'Descripción', width: 215, align: 'left' as const },
    { label: 'N° Parte', width: 82, align: 'left' as const },
    { label: 'Cantidad', width: 64, align: 'right' as const },
    { label: 'U. Medida', width: CONTENT_W - 457, align: 'center' as const },
  ];

  canvas.setFillColor(0.95, 0.96, 0.97);
  canvas.setStrokeColor(0.55, 0.58, 0.62);
  canvas.rect(LEFT, tableTop, CONTENT_W, 20, 'B');

  let cx = LEFT;
  for (const col of gCols) {
    canvas.text(col.label, cx + 4, tableTop + 13, {
      size: 8,
      bold: true,
      align: col.align,
      boxWidth: col.width - 8,
    });
    cx += col.width;
  }

  const descLines = wrapText(input.itemDescripcion, gCols[2].width - 8, 8);
  const rowH = Math.max(24, descLines.length * 11 + 10);
  const rowTop = tableTop + 20;
  canvas.rect(LEFT, rowTop, CONTENT_W, rowH, 'S');

  const gValues = [
    '1',
    input.itemCodigo,
    input.itemDescripcion,
    input.itemNumeroParte,
    String(input.cantidad),
    input.unidadMedida,
  ];
  cx = LEFT;
  gCols.forEach((col, idx) => {
    if (idx === 2) {
      canvas.wrappedText(gValues[idx], cx + 4, rowTop + 13, col.width - 8, { size: 8, lineHeight: 11 });
    } else {
      canvas.text(gValues[idx], cx + 4, rowTop + 13, {
        size: 8,
        align: col.align,
        boxWidth: col.width - 8,
      });
    }
    cx += col.width;
  });

  const ocTop = rowTop + rowH + 16;
  canvas.text(`OC / Ref.: ${input.ordenCompraRef}`, LEFT, ocTop, { size: 8.5, bold: true });

  // Bottom verification block
  const verTop = ocTop + 18;
  canvas.setStrokeColor(0.65, 0.68, 0.72);
  canvas.rect(LEFT, verTop, CONTENT_W, 74, 'S');

  // Verification seal matrix box (stylized stamp)
  const sealX = LEFT + 14;
  const sealY = verTop + 10;
  canvas.rect(sealX, sealY, 54, 54, 'S');
  canvas.setFillColor(0.16, 0.19, 0.23);
  canvas.rect(sealX + 6, sealY + 6, 14, 14, 'f');
  canvas.rect(sealX + 34, sealY + 6, 14, 14, 'f');
  canvas.rect(sealX + 6, sealY + 34, 14, 14, 'f');
  canvas.rect(sealX + 24, sealY + 24, 10, 10, 'f');
  canvas.rect(sealX + 36, sealY + 36, 10, 10, 'f');

  canvas.text(input.hashVerificacion, LEFT + 86, verTop + 20, { size: 8, bold: true });
  canvas.text('Representación impresa de la Guía de Remisión del Remitente', LEFT + 86, verTop + 34, {
    size: 8,
  });
  canvas.text('Generado en SYCLOX · HANEX S.A.C. (pendiente envío oficial a EMITE / SUNAT)', LEFT + 86, verTop + 48, {
    size: 7.5,
    rgb: [0.35, 0.4, 0.45],
  });

  canvas.text('Procesado mediante', RIGHT - 110, verTop + 20, {
    size: 7.2,
    align: 'right',
    boxWidth: 100,
    rgb: [0.35, 0.4, 0.45],
  });
  canvas.text('SYCLOX / HANEX', RIGHT - 110, verTop + 36, {
    size: 9.5,
    bold: true,
    align: 'right',
    boxWidth: 100,
    rgb: [0.1, 0.35, 0.52],
  });

  return canvas.buildPdf();
}

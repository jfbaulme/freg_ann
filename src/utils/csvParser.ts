import type {
  CsvSeparator,
  DetectedEncoding,
  ExportEncoding,
  FieldAction,
  FieldRule,
  InputEncoding,
  ParsedDataset,
} from '../types/fregata';
import { normalizeFieldName } from '../data/defaultFieldRules';

/**
 * Decode an ArrayBuffer into a JS string with automatic BOM and UTF-16 heuristic detection.
 */
export function decodeBuffer(
  buffer: ArrayBuffer,
  requested: InputEncoding = 'auto'
): { text: string; detected: DetectedEncoding } {
  const bytes = new Uint8Array(buffer);

  if (requested === 'utf-16le') {
    const hasBom = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe;
    const decoder = new TextDecoder('utf-16le');
    return {
      text: decoder.decode(hasBom ? bytes.subarray(2) : bytes),
      detected: hasBom ? 'UTF-16 LE (BOM)' : 'UTF-16 LE',
    };
  }
  if (requested === 'utf-16be') {
    const hasBom = bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff;
    const decoder = new TextDecoder('utf-16be');
    return {
      text: decoder.decode(hasBom ? bytes.subarray(2) : bytes),
      detected: 'UTF-16 BE (BOM)',
    };
  }
  if (requested === 'utf-8') {
    const hasBom =
      bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    const decoder = new TextDecoder('utf-8');
    return {
      text: decoder.decode(hasBom ? bytes.subarray(3) : bytes),
      detected: hasBom ? 'UTF-8 (BOM)' : 'UTF-8',
    };
  }
  if (requested === 'windows-1252') {
    const decoder = new TextDecoder('windows-1252');
    return {
      text: decoder.decode(bytes),
      detected: 'Windows-1252',
    };
  }

  // Auto-detection via BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return {
      text: new TextDecoder('utf-16le').decode(bytes.subarray(2)),
      detected: 'UTF-16 LE (BOM)',
    };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return {
      text: new TextDecoder('utf-16be').decode(bytes.subarray(2)),
      detected: 'UTF-16 BE (BOM)',
    };
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      detected: 'UTF-8 (BOM)',
    };
  }

  // Heuristic for UTF-16LE without BOM: many zero bytes on odd indices
  const sampleLen = Math.min(bytes.length, 1024);
  if (sampleLen >= 16) {
    let oddNulls = 0;
    let evenNulls = 0;
    const pairs = Math.floor(sampleLen / 2);
    for (let i = 0; i < pairs * 2; i += 2) {
      if (bytes[i] === 0) evenNulls++;
      if (bytes[i + 1] === 0) oddNulls++;
    }
    if (oddNulls / pairs > 0.35 && evenNulls / pairs < 0.05) {
      return {
        text: new TextDecoder('utf-16le').decode(bytes),
        detected: 'UTF-16 LE',
      };
    }
    if (evenNulls / pairs > 0.35 && oddNulls / pairs < 0.05) {
      return {
        text: new TextDecoder('utf-16be').decode(bytes),
        detected: 'UTF-16 BE (BOM)',
      };
    }
  }

  // Try strict UTF-8, fallback to Windows-1252
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, detected: 'UTF-8' };
  } catch {
    return {
      text: new TextDecoder('windows-1252').decode(bytes),
      detected: 'Windows-1252',
    };
  }
}

/**
 * Detect separator from the header line if needed.
 */
export function detectSeparator(text: string): CsvSeparator {
  const firstBreak = text.indexOf('\n');
  const header = (firstBreak === -1 ? text : text.slice(0, firstBreak)).replace(/\r$/, '');
  const semi = (header.match(/;/g) || []).length;
  const comma = (header.match(/,/g) || []).length;
  const tab = (header.match(/\t/g) || []).length;
  if (semi >= comma && semi >= tab) return ';';
  if (tab >= comma) return '\t';
  return ',';
}

/**
 * Fast RFC 4180 CSV parser optimized for large datasets (20 000+ rows × 190 cols).
 * Uses a fast split path per line when no double-quotes appear in the entire text.
 */
export function parseCsvMatrix(text: string, separator: CsvSeparator): string[][] {
  if (!text) return [];
  // Strip leading BOM if any slipped through
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  // Fast path: no quotes anywhere (true for Fregata exports and DevenirChamps)
  if (!clean.includes('"')) {
    const rawLines = clean.split(/\r?\n/);
    const rows: string[][] = [];
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      if (line.length === 0) continue;
      rows.push(line.split(separator));
    }
    return rows;
  }

  // Full RFC 4180 state machine supporting quoted fields, escaped quotes, embedded newlines
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const len = clean.length;

  for (let i = 0; i < len; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === separator) {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (i + 1 < len && clean[i + 1] === '\n') i++;
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') {
          rows.push(row);
        }
        row = [];
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') {
          rows.push(row);
        }
        row = [];
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') {
      rows.push(row);
    }
  }

  return rows;
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  const exactSet = new Set(candidates);
  for (let i = 0; i < headers.length; i++) {
    if (exactSet.has(headers[i])) return i;
  }
  const normSet = new Set(candidates.map(normalizeFieldName));
  for (let i = 0; i < headers.length; i++) {
    if (normSet.has(normalizeFieldName(headers[i]))) return i;
  }
  return -1;
}

export function parseFregataBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  requestedEncoding: InputEncoding = 'auto',
  requestedSeparator?: CsvSeparator,
  isDemo = false
): ParsedDataset {
  const start = performance.now();
  const { text, detected } = decodeBuffer(buffer, requestedEncoding);
  const separator = requestedSeparator ?? detectSeparator(text);
  const matrix = parseCsvMatrix(text, separator);

  if (matrix.length === 0) {
    throw new Error('Le fichier sélectionné est vide ou ne contient aucune ligne lisible.');
  }

  const headers = matrix[0].map((h) => h.replace(/^\uFEFF/, ''));
  const expectedCols = headers.length;
  const rows: string[][] = new Array(Math.max(0, matrix.length - 1));

  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    if (r.length < expectedCols) {
      while (r.length < expectedCols) r.push('');
    } else if (r.length > expectedCols) {
      r.length = expectedCols;
    }
    rows[i - 1] = r;
  }

  const colIndex = {
    statut: findHeaderIndex(headers, ['Statut']),
    deptCode: findHeaderIndex(headers, ['UAI code département']),
    deptLib: findHeaderIndex(headers, ['UAI lib. Département']),
    regionCode: findHeaderIndex(headers, ['UAI code région']),
    regionLib: findHeaderIndex(headers, ['UAI libellé région']),
    rne: findHeaderIndex(headers, ['UAI code RNE']),
    etabOp: findHeaderIndex(headers, ['UAI opérationnelle']),
    formation: findHeaderIndex(headers, ['Formation']),
    libDivision: findHeaderIndex(headers, ['Libellé division']),
    regime: findHeaderIndex(headers, ['Régime courant']),
    dateNaiss: findHeaderIndex(headers, ['Date naiss.']),
    sexe: findHeaderIndex(headers, ['Sexe']),
  };

  return {
    fileName,
    fileSizeBytes: buffer.byteLength,
    detectedEncoding: detected,
    separator,
    headers,
    rows,
    parseDurationMs: Math.round(performance.now() - start),
    isDemo,
    colIndex,
  };
}

/**
 * Parse a custom DevenirChamps CSV file (2 columns: Champ actuel, Devenir).
 */
export function parseRulesBuffer(buffer: ArrayBuffer): FieldRule[] {
  const { text } = decodeBuffer(buffer, 'auto');
  const separator = detectSeparator(text);
  const matrix = parseCsvMatrix(text, separator);
  if (matrix.length < 2) {
    throw new Error('Le fichier de règles doit contenir un en-tête et au moins une ligne.');
  }

  const rules: FieldRule[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const [rawField, rawAction] = matrix[i];
    if (!rawField) continue;
    const norm = (rawAction || '').trim().toLowerCase();
    let action: FieldAction = 'Garder';
    if (norm.startsWith('anon')) action = 'Anonymiser';
    else if (norm.startsWith('supp')) action = 'Supprimer';
    else if (norm.startsWith('gard')) action = 'Garder';
    rules.push({
      field: rawField.replace(/^\uFEFF/, ''),
      action,
      order: rules.length,
    });
  }

  if (rules.length === 0) {
    throw new Error('Aucune règle valide détectée dans le fichier.');
  }
  return rules;
}

/**
 * Escape a CSV cell according to RFC 4180 only when required.
 */
function escapeCsvCell(value: string, separator: CsvSeparator): string {
  if (
    value.includes(separator) ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeCsv(
  headers: string[],
  rows: string[][],
  separator: CsvSeparator
): string {
  const lines = new Array<string>(rows.length + 1);
  lines[0] = headers.map((h) => escapeCsvCell(h, separator)).join(separator);

  const colCount = headers.length;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const parts = new Array<string>(colCount);
    for (let c = 0; c < colCount; c++) {
      parts[c] = escapeCsvCell(row[c] ?? '', separator);
    }
    lines[r + 1] = parts.join(separator);
  }
  return lines.join('\r\n');
}

/**
 * Encode a JS CSV string to bytes in UTF-8 (with or without BOM) or UTF-16 LE with BOM.
 */
export function encodeCsvBytes(csvText: string, encoding: ExportEncoding): Uint8Array {
  if (encoding === 'utf-16le-bom') {
    const buf = new Uint8Array(2 + csvText.length * 2);
    buf[0] = 0xff;
    buf[1] = 0xfe;
    for (let i = 0; i < csvText.length; i++) {
      const code = csvText.charCodeAt(i);
      buf[2 + i * 2] = code & 0xff;
      buf[2 + i * 2 + 1] = (code >> 8) & 0xff;
    }
    return buf;
  }

  const encoder = new TextEncoder();
  const contentBytes = encoder.encode(csvText);

  if (encoding === 'utf-8-bom') {
    const withBom = new Uint8Array(3 + contentBytes.length);
    withBom[0] = 0xef;
    withBom[1] = 0xbb;
    withBom[2] = 0xbf;
    withBom.set(contentBytes, 3);
    return withBom;
  }

  return contentBytes;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
}

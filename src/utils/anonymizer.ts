import type {
  CorrespondenceEntry,
  DepartmentOption,
  EstablishmentOption,
  FieldAction,
  FieldRule,
  ParsedDataset,
  ProcessedDataset,
  ProcessingOptions,
  RowFilterMeta,
  StatutCount,
} from '../types/fregata';
import { normalizeFieldName } from '../data/defaultFieldRules';

function saltedHashToken(value: string, salt: string): string {
  const input = `${salt}::${value.toUpperCase()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h1 >>> 16) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `ANON_${part1}${part2}`.slice(0, 17).toUpperCase();
}

function getFieldPrefix(fieldName: string): string {
  const norm = normalizeFieldName(fieldName);
  if (norm.startsWith('resp.lég1')) {
    if (norm.includes('nom naiss')) return 'RL1_NN';
    if (norm.includes('prénom')) return 'RL1_PRE';
    return 'RL1_NOM';
  }
  if (norm.startsWith('resp.lég2')) {
    if (norm.includes('nom naiss')) return 'RL2_NN';
    if (norm.includes('prénom')) return 'RL2_PRE';
    return 'RL2_NOM';
  }
  if (norm.includes('nom naiss')) return 'APP_NN';
  if (norm.includes('prénoms')) return 'APP_PRS';
  if (norm.includes('prénom')) return 'APP_PRE';
  return 'APP_NOM';
}

function normalizePersonKey(val: string): string {
  return val.trim().replace(/\s+/g, ' ').toUpperCase();
}

function compareStrings(a: string, b: string): number {
  return a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' });
}

export function processDataset(
  dataset: ParsedDataset,
  rules: FieldRule[],
  options: ProcessingOptions,
  sessionSalt: string
): ProcessedDataset {
  const start = performance.now();

  const exactRules = new Map<string, FieldAction>();
  const normRules = new Map<string, FieldAction>();
  const matchedNormRules = new Set<string>();

  for (const r of rules) {
    exactRules.set(r.field, r.action);
    normRules.set(normalizeFieldName(r.field), r.action);
  }

  const inputActions: FieldAction[] = [];
  const unmatchedInputHeaders: string[] = [];
  const outputHeaders: string[] = [];
  const outputSourceIndices: number[] = [];
  const outputColumnActions: FieldAction[] = [];
  const anonymizedOutputIndices: number[] = [];

  let keptCount = 0;
  let anonymizedCount = 0;
  let deletedCount = 0;

  if (options.addAnonymousIdColumn) {
    outputHeaders.push('ID_ANONYME');
  }

  for (let c = 0; c < dataset.headers.length; c++) {
    const h = dataset.headers[c];
    const norm = normalizeFieldName(h);
    let action: FieldAction | undefined = exactRules.get(h);
    if (action === undefined) {
      action = normRules.get(norm);
    }
    if (action === undefined) {
      unmatchedInputHeaders.push(h);
      action = 'Garder';
    } else {
      matchedNormRules.add(norm);
    }

    inputActions.push(action);

    if (action === 'Supprimer') {
      deletedCount++;
    } else {
      if (action === 'Garder') keptCount++;
      else anonymizedCount++;

      const outIdx = outputHeaders.length;
      outputHeaders.push(h);
      outputSourceIndices.push(c);
      outputColumnActions.push(action);
      if (action === 'Anonymiser') {
        anonymizedOutputIndices.push(outIdx);
      }
    }
  }

  const missingRuleHeaders: string[] = [];
  for (const r of rules) {
    if (!matchedNormRules.has(normalizeFieldName(r.field))) {
      missingRuleHeaders.push(r.field);
    }
  }

  const rowCount = dataset.rows.length;
  const order = new Array<number>(rowCount);
  for (let i = 0; i < rowCount; i++) order[i] = i;

  const { deptCode, rne, etabOp, statut } = dataset.colIndex;
  const dir = options.sortDirection === 'desc' ? -1 : 1;

  if (options.sortPreset !== 'none') {
    order.sort((idxA, idxB) => {
      const a = dataset.rows[idxA];
      const b = dataset.rows[idxB];
      let cmp = 0;

      if (options.sortPreset === 'dept-rne-statut') {
        if (deptCode >= 0) cmp = compareStrings(a[deptCode] || '', b[deptCode] || '');
        if (cmp === 0 && rne >= 0) cmp = compareStrings(a[rne] || '', b[rne] || '');
        if (cmp === 0 && statut >= 0) cmp = compareStrings(a[statut] || '', b[statut] || '');
      } else if (options.sortPreset === 'dept-op-statut') {
        if (deptCode >= 0) cmp = compareStrings(a[deptCode] || '', b[deptCode] || '');
        if (cmp === 0 && etabOp >= 0) cmp = compareStrings(a[etabOp] || '', b[etabOp] || '');
        if (cmp === 0 && statut >= 0) cmp = compareStrings(a[statut] || '', b[statut] || '');
      } else if (options.sortPreset === 'rne-statut') {
        if (rne >= 0) cmp = compareStrings(a[rne] || '', b[rne] || '');
        if (cmp === 0 && statut >= 0) cmp = compareStrings(a[statut] || '', b[statut] || '');
      } else if (options.sortPreset === 'statut-dept-rne') {
        if (statut >= 0) cmp = compareStrings(a[statut] || '', b[statut] || '');
        if (cmp === 0 && deptCode >= 0) cmp = compareStrings(a[deptCode] || '', b[deptCode] || '');
        if (cmp === 0 && rne >= 0) cmp = compareStrings(a[rne] || '', b[rne] || '');
      }

      if (cmp !== 0) return cmp * dir;
      return idxA - idxB;
    });
  }

  const valueToToken = new Map<string, string>();
  const prefixCounters = new Map<string, number>();
  const correspondence: CorrespondenceEntry[] = [];

  const getToken = (raw: string, fieldName: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';

    if (options.anonymizationMode === 'masque') {
      return 'ANONYME';
    }
    if (options.anonymizationMode === 'hash') {
      return saltedHashToken(trimmed, sessionSalt);
    }

    const prefix = getFieldPrefix(fieldName);
    const groupKey = prefix.endsWith('_NN')
      ? `${prefix.slice(0, -3)}_NOM`
      : prefix.endsWith('_PRS')
        ? `${prefix.slice(0, -4)}_PRE`
        : prefix;
    const lookupKey = `${groupKey}::${normalizePersonKey(trimmed)}`;

    const existing = valueToToken.get(lookupKey);
    if (existing) return existing;

    const next = (prefixCounters.get(groupKey) ?? 0) + 1;
    prefixCounters.set(groupKey, next);
    const token = `${groupKey}_${String(next).padStart(5, '0')}`;
    valueToToken.set(lookupKey, token);
    correspondence.push({
      token,
      originalValue: trimmed,
      field: groupKey,
    });
    return token;
  };

  const outRows = new Array<string[]>(rowCount);
  const rowMeta = new Array<RowFilterMeta>(rowCount);
  const { deptLib } = dataset.colIndex;
  const colOffset = options.addAnonymousIdColumn ? 1 : 0;
  const outColCount = outputHeaders.length;
  const srcCount = outputSourceIndices.length;

  for (let i = 0; i < rowCount; i++) {
    const srcRow = dataset.rows[order[i]];
    const outRow = new Array<string>(outColCount);

    if (options.addAnonymousIdColumn) {
      outRow[0] = `USG_${String(i + 1).padStart(5, '0')}`;
    }

    for (let j = 0; j < srcCount; j++) {
      const srcIdx = outputSourceIndices[j];
      const raw = srcRow[srcIdx] ?? '';
      if (outputColumnActions[j] === 'Anonymiser') {
        outRow[j + colOffset] = getToken(raw, outputHeaders[j + colOffset]);
      } else {
        outRow[j + colOffset] = raw;
      }
    }

    outRows[i] = outRow;
    rowMeta[i] = {
      deptCode: deptCode >= 0 ? (srcRow[deptCode] || '').trim() : '',
      deptLib: deptLib >= 0 ? (srcRow[deptLib] || '').trim() : '',
      rne: rne >= 0 ? (srcRow[rne] || '').trim() : '',
      etabOp: etabOp >= 0 ? (srcRow[etabOp] || '').trim() : '',
      statut: statut >= 0 ? (srcRow[statut] || '').trim() || 'Non renseigné' : 'Non renseigné',
    };
  }

  return {
    outputHeaders,
    anonymizedOutputIndices,
    sourceRowIndices: order,
    rows: outRows,
    rowMeta,
    correspondence,
    processDurationMs: Math.round(performance.now() - start),
    keptCount,
    anonymizedCount,
    deletedCount,
    unmatchedInputHeaders,
    missingRuleHeaders,
  };
}

/**
 * Compute department dropdown options sorted by code, establishment dropdown options
 * filtered by department and sorted by UAI code RNE, and headcounts by Statut.
 */
export function computeEffectifs(
  rowMeta: RowFilterMeta[],
  selectedDept: string,
  selectedRne: string
): {
  departments: DepartmentOption[];
  establishments: EstablishmentOption[];
  allEstablishments: EstablishmentOption[];
  allStatuts: string[];
  filteredTotal: number;
  byStatut: StatutCount[];
} {
  const deptMap = new Map<string, { code: string; libelle: string; count: number; etabs: Set<string> }>();
  const etabMap = new Map<string, EstablishmentOption>();
  const statutSet = new Set<string>();

  for (let i = 0; i < rowMeta.length; i++) {
    const m = rowMeta[i];
    const dKey = m.deptCode || 'NC';
    const rKey = m.rne || m.etabOp || 'NC';

    statutSet.add(m.statut);

    let d = deptMap.get(dKey);
    if (!d) {
      d = {
        code: m.deptCode || 'NC',
        libelle: m.deptLib || 'Non renseigné',
        count: 0,
        etabs: new Set<string>(),
      };
      deptMap.set(dKey, d);
    }
    d.count++;
    d.etabs.add(rKey);

    let e = etabMap.get(rKey);
    if (!e) {
      e = {
        rne: m.rne || 'NC',
        nom: m.etabOp || 'Non renseigné',
        deptCode: m.deptCode || 'NC',
        deptLib: m.deptLib || 'Non renseigné',
        count: 0,
        byStatut: {},
      };
      etabMap.set(rKey, e);
    }
    e.count++;
    e.byStatut[m.statut] = (e.byStatut[m.statut] || 0) + 1;
  }

  const departments: DepartmentOption[] = [...deptMap.values()]
    .map((d) => ({
      code: d.code,
      libelle: d.libelle,
      count: d.count,
      etabCount: d.etabs.size,
    }))
    .sort((a, b) => compareStrings(a.code, b.code));

  const allEstablishments: EstablishmentOption[] = [...etabMap.values()].sort((a, b) =>
    compareStrings(a.rne, b.rne)
  );

  const establishments = selectedDept
    ? allEstablishments.filter((e) => e.deptCode === selectedDept)
    : allEstablishments;

  const allStatuts = [...statutSet].sort((a, b) => compareStrings(a, b));

  const counts = new Map<string, number>();
  let filteredTotal = 0;

  for (let i = 0; i < rowMeta.length; i++) {
    const m = rowMeta[i];
    const dKey = m.deptCode || 'NC';
    const rKey = m.rne || m.etabOp || 'NC';
    if (selectedDept && dKey !== selectedDept) continue;
    if (selectedRne && rKey !== selectedRne) continue;
    filteredTotal++;
    counts.set(m.statut, (counts.get(m.statut) || 0) + 1);
  }

  const byStatut: StatutCount[] = [...counts.entries()]
    .map(([statut, count]) => ({
      statut,
      count,
      ratio: filteredTotal > 0 ? count / filteredTotal : 0,
    }))
    .sort((a, b) => b.count - a.count || compareStrings(a.statut, b.statut));

  return {
    departments,
    establishments,
    allEstablishments,
    allStatuts,
    filteredTotal,
    byStatut,
  };
}

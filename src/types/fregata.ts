export type FieldAction = 'Garder' | 'Anonymiser' | 'Supprimer';

export interface FieldRule {
  field: string;
  action: FieldAction;
  /** Original index from DevenirChamps reference */
  order: number;
}

export type InputEncoding = 'auto' | 'utf-16le' | 'utf-16be' | 'utf-8' | 'windows-1252';
export type DetectedEncoding = 'UTF-16 LE (BOM)' | 'UTF-16 BE (BOM)' | 'UTF-16 LE' | 'UTF-8 (BOM)' | 'UTF-8' | 'Windows-1252';
export type ExportEncoding = 'utf-8-bom' | 'utf-16le-bom' | 'utf-8';
export type CsvSeparator = ';' | ',' | '\t';

export type AnonymizationMode = 'pseudonyme' | 'masque' | 'hash';

export type SortPreset =
  | 'dept-rne-statut'
  | 'dept-op-statut'
  | 'rne-statut'
  | 'statut-dept-rne'
  | 'none';

export interface ProcessingOptions {
  anonymizationMode: AnonymizationMode;
  addAnonymousIdColumn: boolean;
  sortPreset: SortPreset;
  sortDirection: 'asc' | 'desc';
}

export interface ParsedDataset {
  fileName: string;
  fileSizeBytes: number;
  detectedEncoding: DetectedEncoding;
  separator: CsvSeparator;
  headers: string[];
  rows: string[][];
  parseDurationMs: number;
  isDemo: boolean;
  /** Quick column lookup map (exact + normalized key) */
  colIndex: {
    statut: number;
    deptCode: number;
    deptLib: number;
    regionCode: number;
    regionLib: number;
    rne: number;
    etabOp: number;
    formation: number;
    libDivision: number;
    regime: number;
    dateNaiss: number;
    sexe: number;
  };
}

export interface CorrespondenceEntry {
  token: string;
  originalValue: string;
  field: string;
}

export interface ProcessedDataset {
  outputHeaders: string[];
  /** Indices of output columns that were anonymized */
  anonymizedOutputIndices: number[];
  /** Parallel to rows: original source row index before sorting */
  sourceRowIndices: number[];
  /** Sorted & anonymized output rows */
  rows: string[][];
  /** Lightweight metadata extracted per processed row for fast filtering */
  rowMeta: RowFilterMeta[];
  /** Unique correspondence pairs for optional RGPD key export (only in pseudonyme mode) */
  correspondence: CorrespondenceEntry[];
  processDurationMs: number;
  keptCount: number;
  anonymizedCount: number;
  deletedCount: number;
  unmatchedInputHeaders: string[];
  missingRuleHeaders: string[];
}

export interface RowFilterMeta {
  deptCode: string;
  deptLib: string;
  rne: string;
  etabOp: string;
  statut: string;
}

export interface DepartmentOption {
  code: string;
  libelle: string;
  count: number;
  etabCount: number;
}

export interface EstablishmentOption {
  rne: string;
  nom: string;
  deptCode: string;
  deptLib: string;
  count: number;
  byStatut: Record<string, number>;
}

export interface StatutCount {
  statut: string;
  count: number;
  ratio: number;
}

export type AppTab = 'importer' | 'effectifs' | 'champs' | 'apercu';

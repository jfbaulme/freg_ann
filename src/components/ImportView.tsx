import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileSpreadsheet,
  FolderOpen,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type {
  AnonymizationMode,
  CsvSeparator,
  InputEncoding,
  ParsedDataset,
  ProcessedDataset,
  ProcessingOptions,
  SortPreset,
} from '../types/fregata';
import { formatFileSize } from '../utils/csvParser';

interface ImportViewProps {
  dataset: ParsedDataset | null;
  processed: ProcessedDataset | null;
  inputEncoding: InputEncoding;
  separatorOverride: 'auto' | CsvSeparator;
  options: ProcessingOptions;
  isLoading: boolean;
  error: string | null;
  onFileSelected: (file: File) => void;
  onLoadDemo: () => void;
  onClearFile: () => void;
  onEncodingChange: (enc: InputEncoding) => void;
  onSeparatorChange: (sep: 'auto' | CsvSeparator) => void;
  onOptionsChange: (opts: ProcessingOptions) => void;
  onNavigateTab: (tab: 'effectifs' | 'champs' | 'apercu') => void;
  onOpenExport: () => void;
}

const SORT_PRESETS: Array<{ value: SortPreset; label: string }> = [
  {
    value: 'dept-rne-statut',
    label: 'Département, puis UAI code RNE, puis Statut (recommandé)',
  },
  {
    value: 'dept-op-statut',
    label: 'Département, puis UAI opérationnelle, puis Statut',
  },
  {
    value: 'rne-statut',
    label: 'UAI code RNE, puis Statut',
  },
  {
    value: 'statut-dept-rne',
    label: 'Statut, puis Département, puis UAI code RNE',
  },
  {
    value: 'none',
    label: "Conserver l'ordre d'origine du fichier",
  },
];

const ANON_MODES: Array<{ value: AnonymizationMode; label: string; detail: string }> = [
  {
    value: 'pseudonyme',
    label: 'Pseudonymisation cohérente',
    detail: 'Remplace chaque identité par un identifiant unique (ex. APP_NOM_00001). Les valeurs identiques conservent le même code.',
  },
  {
    value: 'hash',
    label: 'Empreinte cryptée irréversible',
    detail: 'Transforme chaque nom/prénom en code hexadécimal salé non réversible (ex. ANON_4F8A91C2B013).',
  },
  {
    value: 'masque',
    label: 'Masquage générique',
    detail: 'Remplace chaque valeur non vide des 10 champs sensibles par la mention « ANONYME ».',
  },
];

export function ImportView({
  dataset,
  processed,
  inputEncoding,
  separatorOverride,
  options,
  isLoading,
  error,
  onFileSelected,
  onLoadDemo,
  onClearFile,
  onEncodingChange,
  onSeparatorChange,
  onOptionsChange,
  onNavigateTab,
  onOpenExport,
}: ImportViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-8">
      {/* Institutional intro strip */}
      <section className="border-b border-gris-850 pb-6">
        <p className="text-xs font-semibold tracking-wider text-gris-425 uppercase">
          République française · Liberté, Égalité, Fraternité
        </p>
        <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-gris-50 sm:text-4xl [text-wrap:balance]">
          Tri et anonymisation des données Fregata - Année en cours
        </h1>
        <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-gris-50 sm:text-4xl [text-wrap:balance]">
          Année en cours
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gris-425">
          <span className="inline-flex items-center gap-1.5 text-succes font-medium">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            Traitement 100 % local dans le navigateur
          </span>
          <span aria-hidden="true">·</span>
          <span>Aucune donnée transmise vers un serveur externe</span>
          <span aria-hidden="true">·</span>
          <span>Conforme à la minimisation RGPD</span>
        </div>
      </section>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Import zone & loaded file summary */}
        <section className="lg:col-span-7 space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border bg-white p-8 transition-colors ${
              isDragging
                ? 'border-bleu-france bg-bleu-france-975'
                : 'border-gris-850'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.txt"
              onChange={handleInputChange}
              className="hidden"
              aria-label="Choisir un fichier CSV Fregata"
            />

            <div className="flex flex-col items-start gap-5">
              <div className="flex h-12 w-12 items-center justify-center bg-bleu-france-950 text-bleu-france">
                <Upload className="h-6 w-6" aria-hidden="true" />
              </div>

              <div>
                <h2 className="text-xl font-bold text-gris-50">
                  {dataset ? 'Remplacer le fichier CSV importé' : 'Importer un fichier CSV Fregata'}
                </h2>
                <p className="mt-1 text-sm text-gris-425">
                  Glissez-déposez votre fichier ici ou parcourez votre ordinateur.
                  Encodages reconnus automatiquement : UTF-16 LE/BE, UTF-8, Windows-1252.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 bg-bleu-france px-5 text-sm font-medium text-white transition-colors hover:bg-bleu-france-hover cursor-pointer disabled:opacity-60"
                >
                  <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{isLoading ? 'Lecture en cours…' : 'Parcourir les fichiers'}</span>
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={onLoadDemo}
                  className="inline-flex h-10 items-center gap-2 border border-bleu-france bg-white px-4 text-sm font-medium text-bleu-france transition-colors hover:bg-bleu-france-975 cursor-pointer disabled:opacity-60"
                >
                  <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Charger les données test</span>
                </button>

                {dataset && (
                  <button
                    type="button"
                    onClick={onClearFile}
                    className="inline-flex h-10 items-center gap-1.5 px-3 text-sm font-medium text-gris-425 hover:text-erreur cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Réinitialiser</span>
                  </button>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex w-full items-start gap-2.5 border border-erreur bg-erreur-fond p-3.5 text-sm text-erreur"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          </div>

          {/* Active file summary */}
          {dataset && processed && (
            <div className="border border-gris-850 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gris-900 px-6 py-4">
                <div>
                  <h3 className="text-base font-bold text-gris-50">
                    Fichier traité prêt à l’analyse et à l’export
                  </h3>
                  <p className="mt-0.5 text-xs text-gris-425 font-mono">
                    {dataset.fileName}
                    {dataset.isDemo ? ' (jeu de démonstration fourni)' : ''}
                  </p>
                </div>
                <span className="text-xs font-medium text-gris-425 tabular-nums">
                  {dataset.detectedEncoding} · sép. « {dataset.separator === '\t' ? 'TAB' : dataset.separator} » · {formatFileSize(dataset.fileSizeBytes)}
                </span>
              </div>

              {/* Tabular KPI grid */}
              <div className="grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-y-0 sm:divide-x divide-gris-900">
                <div className="px-6 py-4">
                  <p className="text-xs text-gris-425">Lignes traitées</p>
                  <p className="mt-1 text-2xl font-bold text-gris-50 font-mono tabular-nums">
                    {dataset.rows.length.toLocaleString('fr-FR')}
                  </p>
                </div>
                <div className="px-6 py-4">
                  <p className="text-xs text-gris-425">Colonnes gardées</p>
                  <p className="mt-1 text-2xl font-bold text-succes font-mono tabular-nums">
                    {processed.keptCount}
                  </p>
                </div>
                <div className="px-6 py-4">
                  <p className="text-xs text-gris-425">Colonnes anonymisées</p>
                  <p className="mt-1 text-2xl font-bold text-avertissement font-mono tabular-nums">
                    {processed.anonymizedCount}
                  </p>
                </div>
                <div className="px-6 py-4">
                  <p className="text-xs text-gris-425">Colonnes supprimées</p>
                  <p className="mt-1 text-2xl font-bold text-erreur font-mono tabular-nums">
                    {processed.deletedCount}
                  </p>
                </div>
              </div>

              {(processed.unmatchedInputHeaders.length > 0 ||
                processed.missingRuleHeaders.length > 0) && (
                <div className="border-t border-gris-900 bg-avertissement-fond px-6 py-3 text-xs text-avertissement">
                  {processed.unmatchedInputHeaders.length > 0 && (
                    <p>
                      <strong>{processed.unmatchedInputHeaders.length}</strong> colonne(s) du
                      fichier ne figurent pas dans DevenirChamps (conservées par défaut).
                    </p>
                  )}
                  {processed.missingRuleHeaders.length > 0 && (
                    <p>
                      <strong>{processed.missingRuleHeaders.length}</strong> champ(s) du
                      référentiel sont absents du fichier importé.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gris-900 bg-gris-950 px-6 py-3.5">
                <div className="flex flex-wrap items-center gap-4 text-xs text-gris-425 tabular-nums">
                  <span>
                    Sortie : <strong className="text-gris-50">{processed.outputHeaders.length} colonnes</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Traitement en <strong className="text-gris-50">{dataset.parseDurationMs + processed.processDurationMs} ms</strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('effectifs')}
                    className="inline-flex h-9 items-center gap-1.5 text-sm font-semibold text-bleu-france hover:underline cursor-pointer"
                  >
                    <span>Consulter les effectifs</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenExport}
                    className="inline-flex h-9 items-center bg-bleu-france px-4 text-sm font-medium text-white hover:bg-bleu-france-hover cursor-pointer"
                  >
                    Choisir le dossier & exporter
                  </button>
                </div>
              </div>
            </div>
          )}

        </section>

        {/* Right: Processing & import parameters */}
        <aside className="lg:col-span-5 border border-gris-850 bg-white">
          <div className="flex items-center gap-2 border-b border-gris-900 px-6 py-4">
            <SlidersHorizontal className="h-4 w-4 text-bleu-france shrink-0" aria-hidden="true" />
            <h2 className="text-base font-bold text-gris-50">Paramètres de traitement</h2>
          </div>

          <div className="divide-y divide-gris-900">
            {/* Encoding & Separator */}
            <div className="p-6 space-y-4">
              <h3 className="text-xs font-semibold text-gris-425 uppercase tracking-wide">
                Lecture du fichier source
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="input-encoding"
                    className="block text-sm font-medium text-gris-50 mb-1.5"
                  >
                    Encodage
                  </label>
                  <select
                    id="input-encoding"
                    value={inputEncoding}
                    onChange={(e) => onEncodingChange(e.target.value as InputEncoding)}
                    className="dsfr-select h-10 w-full px-3 text-sm text-gris-50"
                  >
                    <option value="auto">Détection automatique</option>
                    <option value="utf-16le">UTF-16 LE (Fregata)</option>
                    <option value="utf-16be">UTF-16 BE</option>
                    <option value="utf-8">UTF-8</option>
                    <option value="windows-1252">Windows-1252 (ANSI)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="input-separator"
                    className="block text-sm font-medium text-gris-50 mb-1.5"
                  >
                    Séparateur
                  </label>
                  <select
                    id="input-separator"
                    value={separatorOverride}
                    onChange={(e) =>
                      onSeparatorChange(e.target.value as 'auto' | CsvSeparator)
                    }
                    className="dsfr-select h-10 w-full px-3 text-sm text-gris-50"
                  >
                    <option value="auto">Détection auto (; par défaut)</option>
                    <option value=";">Point-virgule ( ; )</option>
                    <option value=",">Virgule ( , )</option>
                    <option value={'\t'}>Tabulation</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Anonymization strategy */}
            <div className="p-6 space-y-3">
              <h3 className="text-xs font-semibold text-gris-425 uppercase tracking-wide">
                Méthode d’anonymisation
              </h3>
              <fieldset className="space-y-2.5">
                <legend className="sr-only">Choisir la méthode d’anonymisation</legend>
                {ANON_MODES.map((m) => {
                  const checked = options.anonymizationMode === m.value;
                  return (
                    <label
                      key={m.value}
                      className={`flex items-start gap-3 border p-3 cursor-pointer transition-colors ${
                        checked
                          ? 'border-bleu-france bg-bleu-france-975'
                          : 'border-gris-900 hover:bg-gris-950'
                      }`}
                    >
                      <input
                        type="radio"
                        name="anon-mode"
                        value={m.value}
                        checked={checked}
                        onChange={() =>
                          onOptionsChange({ ...options, anonymizationMode: m.value })
                        }
                        className="mt-1 h-4 w-4 accent-bleu-france shrink-0"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-gris-50">
                          {m.label}
                        </span>
                        <span className="mt-0.5 block text-xs text-gris-425 leading-relaxed">
                          {m.detail}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>

              <label className="mt-2 flex items-start gap-2.5 pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.addAnonymousIdColumn}
                  onChange={(e) =>
                    onOptionsChange({
                      ...options,
                      addAnonymousIdColumn: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-bleu-france shrink-0"
                />
                <span className="text-sm text-gris-200">
                  Ajouter une colonne <code className="font-mono text-xs">ID_ANONYME</code> en
                  première position
                </span>
              </label>
            </div>

            {/* Sorting */}
            <div className="p-6 space-y-4">
              <h3 className="text-xs font-semibold text-gris-425 uppercase tracking-wide">
                Tri des lignes en sortie
              </h3>
              <div>
                <label
                  htmlFor="sort-preset"
                  className="block text-sm font-medium text-gris-50 mb-1.5"
                >
                  Clés de tri
                </label>
                <select
                  id="sort-preset"
                  value={options.sortPreset}
                  onChange={(e) =>
                    onOptionsChange({
                      ...options,
                      sortPreset: e.target.value as SortPreset,
                    })
                  }
                  className="dsfr-select h-10 w-full px-3 text-sm text-gris-50"
                >
                  {SORT_PRESETS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {options.sortPreset !== 'none' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOptionsChange({ ...options, sortDirection: 'asc' })}
                    className={`h-9 flex-1 border text-sm font-medium transition-colors cursor-pointer ${
                      options.sortDirection === 'asc'
                        ? 'border-bleu-france bg-bleu-france text-white'
                        : 'border-gris-850 bg-white text-gris-200 hover:bg-gris-950'
                    }`}
                  >
                    Croissant (A → Z, 0 → 9)
                  </button>
                  <button
                    type="button"
                    onClick={() => onOptionsChange({ ...options, sortDirection: 'desc' })}
                    className={`h-9 flex-1 border text-sm font-medium transition-colors cursor-pointer ${
                      options.sortDirection === 'desc'
                        ? 'border-bleu-france bg-bleu-france text-white'
                        : 'border-gris-850 bg-white text-gris-200 hover:bg-gris-950'
                    }`}
                  >
                    Décroissant (Z → A, 9 → 0)
                  </button>
                </div>
              )}
            </div>

            {/* Footer link to customize fields */}
            <div className="bg-gris-950 px-6 py-3.5 flex items-center justify-between gap-2">
              <span className="text-xs text-gris-425">
                Référentiel actif : 190 règles DevenirChamps
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('champs')}
                className="text-xs font-semibold text-bleu-france hover:underline cursor-pointer whitespace-nowrap"
              >
                Vérifier les champs →
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

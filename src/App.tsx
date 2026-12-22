/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { DsfrHeader } from './components/DsfrHeader';
import { ImportView } from './components/ImportView';
import { EffectifsView } from './components/EffectifsView';
import { FieldsView } from './components/FieldsView';
import { PreviewView } from './components/PreviewView';
import { ExportModal } from './components/ExportModal';
import { DEFAULT_FIELD_RULES } from './data/defaultFieldRules';
import { parseFregataBuffer } from './utils/csvParser';
import { processDataset } from './utils/anonymizer';
import type {
  AppTab,
  CsvSeparator,
  FieldAction,
  FieldRule,
  InputEncoding,
  ParsedDataset,
  ProcessingOptions,
} from './types/fregata';

function createSessionSalt(): string {
  const arr = new Uint32Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    return Array.from(arr, (n) => n.toString(16)).join('');
  }
  return String(Date.now());
}

const DEMO_FILE_URL = './assets/aistudio/donn_es_test_d8a8dbb3.csv';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('importer');
  const [rules, setRules] = useState<FieldRule[]>(DEFAULT_FIELD_RULES);
  const [inputEncoding, setInputEncoding] = useState<InputEncoding>('auto');
  const [separatorOverride, setSeparatorOverride] = useState<'auto' | CsvSeparator>('auto');
  const [options, setOptions] = useState<ProcessingOptions>({
    anonymizationMode: 'pseudonyme',
    addAnonymousIdColumn: false,
    sortPreset: 'dept-rne-statut',
    sortDirection: 'asc',
  });

  const [dataset, setDataset] = useState<ParsedDataset | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedDept, setSelectedDept] = useState('');
  const [selectedRne, setSelectedRne] = useState('');

  const [exportOpen, setExportOpen] = useState(false);
  const [exportFilteredInitial, setExportFilteredInitial] = useState(false);

  const lastBufferRef = useRef<{
    buffer: ArrayBuffer;
    fileName: string;
    isDemo: boolean;
  } | null>(null);

  const sessionSaltRef = useRef<string>(createSessionSalt());

  const parseFromBuffer = useCallback(
    (
      buffer: ArrayBuffer,
      fileName: string,
      enc: InputEncoding,
      sep: 'auto' | CsvSeparator,
      isDemo: boolean
    ) => {
      try {
        setError(null);
        const parsed = parseFregataBuffer(
          buffer,
          fileName,
          enc,
          sep === 'auto' ? undefined : sep,
          isDemo
        );
        setDataset(parsed);
        setSelectedDept('');
        setSelectedRne('');
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Erreur lors de la lecture du fichier CSV.'
        );
      }
    },
    []
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      setIsLoading(true);
      setError(null);
      try {
        const buffer = await file.arrayBuffer();
        lastBufferRef.current = { buffer, fileName: file.name, isDemo: false };
        parseFromBuffer(buffer, file.name, inputEncoding, separatorOverride, false);
      } catch {
        setError('Impossible de lire ce fichier. Vérifiez qu’il n’est pas verrouillé.');
      } finally {
        setIsLoading(false);
      }
    },
    [inputEncoding, separatorOverride, parseFromBuffer]
  );

  const handleLoadDemo = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(DEMO_FILE_URL);
      if (!response.ok) {
        throw new Error('Fichier de démonstration introuvable.');
      }
      const buffer = await response.arrayBuffer();
      const fileName = 'donnees_test_fregata.csv';
      lastBufferRef.current = { buffer, fileName, isDemo: true };
      parseFromBuffer(buffer, fileName, 'auto', ';', true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données de démonstration.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [parseFromBuffer]);

  const handleClearFile = useCallback(() => {
    lastBufferRef.current = null;
    setDataset(null);
    setSelectedDept('');
    setSelectedRne('');
    setError(null);
    setActiveTab('importer');
  }, []);

  const handleEncodingChange = useCallback(
    (enc: InputEncoding) => {
      setInputEncoding(enc);
      if (lastBufferRef.current) {
        const { buffer, fileName, isDemo } = lastBufferRef.current;
        parseFromBuffer(buffer, fileName, enc, separatorOverride, isDemo);
      }
    },
    [separatorOverride, parseFromBuffer]
  );

  const handleSeparatorChange = useCallback(
    (sep: 'auto' | CsvSeparator) => {
      setSeparatorOverride(sep);
      if (lastBufferRef.current) {
        const { buffer, fileName, isDemo } = lastBufferRef.current;
        parseFromBuffer(buffer, fileName, inputEncoding, sep, isDemo);
      }
    },
    [inputEncoding, parseFromBuffer]
  );

  const handleUpdateRuleAction = useCallback((fieldName: string, action: FieldAction) => {
    setRules((prev) =>
      prev.map((r) => (r.field === fieldName ? { ...r, action } : r))
    );
  }, []);

  const handleReplaceRules = useCallback((newRules: FieldRule[]) => {
    setRules(newRules);
  }, []);

  const handleResetRules = useCallback(() => {
    setRules(DEFAULT_FIELD_RULES);
  }, []);

  const processed = useMemo(() => {
    if (!dataset) return null;
    return processDataset(dataset, rules, options, sessionSaltRef.current);
  }, [dataset, rules, options]);

  const handleOpenExport = useCallback((filteredOnly = false) => {
    setExportFilteredInitial(filteredOnly);
    setExportOpen(true);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-gris-950 text-gris-50">
      <DsfrHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasDataset={Boolean(processed)}
        onOpenExport={() => handleOpenExport(false)}
      />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeTab === 'importer' && (
          <ImportView
            dataset={dataset}
            processed={processed}
            inputEncoding={inputEncoding}
            separatorOverride={separatorOverride}
            options={options}
            isLoading={isLoading}
            error={error}
            onFileSelected={handleFileSelected}
            onLoadDemo={handleLoadDemo}
            onClearFile={handleClearFile}
            onEncodingChange={handleEncodingChange}
            onSeparatorChange={handleSeparatorChange}
            onOptionsChange={setOptions}
            onNavigateTab={setActiveTab}
            onOpenExport={() => handleOpenExport(false)}
          />
        )}

        {activeTab === 'effectifs' && processed && (
          <EffectifsView
            processed={processed}
            selectedDept={selectedDept}
            selectedRne={selectedRne}
            onDeptChange={setSelectedDept}
            onRneChange={setSelectedRne}
            onOpenExport={handleOpenExport}
          />
        )}

        {activeTab === 'champs' && (
          <FieldsView
            rules={rules}
            dataset={dataset}
            onUpdateRuleAction={handleUpdateRuleAction}
            onReplaceRules={handleReplaceRules}
            onResetRules={handleResetRules}
          />
        )}

        {activeTab === 'apercu' && dataset && processed && (
          <PreviewView
            dataset={dataset}
            processed={processed}
            selectedDept={selectedDept}
            selectedRne={selectedRne}
            onDeptChange={setSelectedDept}
            onRneChange={setSelectedRne}
          />
        )}
      </main>

      <footer className="mt-12 border-t-2 border-bleu-france bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <svg
              width="24"
              height="16"
              viewBox="0 0 28 18"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0 border border-gris-900"
            >
              <rect width="9.33" height="18" fill="#000091" />
              <rect x="9.33" width="9.34" height="18" fill="#FFFFFF" />
              <rect x="18.67" width="9.33" height="18" fill="#E1000F" />
            </svg>
            <div className="text-xs leading-snug">
              <p className="font-bold text-gris-50 uppercase tracking-wide">
                République française
              </p>
              <p className="text-gris-425">Liberté · Égalité · Fraternité</p>
            </div>
          </div>

          <p className="text-xs text-gris-425 max-w-xl sm:text-right leading-relaxed">
            Outil de tri, d’anonymisation et d’analyse des effectifs Fregata respectant la
            charte de l’État (DSFR). Tous les traitements sont exécutés localement dans
            votre navigateur : aucune donnée nominative n’est envoyée sur un serveur.
          </p>
        </div>
      </footer>

      {dataset && processed && (
        <ExportModal
          isOpen={exportOpen}
          dataset={dataset}
          processed={processed}
          options={options}
          selectedDept={selectedDept}
          selectedRne={selectedRne}
          initialFilteredOnly={exportFilteredInitial}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}

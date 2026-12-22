import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FolderOpen,
  Save,
  X,
} from 'lucide-react';
import type {
  CsvSeparator,
  ExportEncoding,
  ParsedDataset,
  ProcessedDataset,
  ProcessingOptions,
} from '../types/fregata';
import { encodeCsvBytes, serializeCsv } from '../utils/csvParser';

interface ExportModalProps {
  isOpen: boolean;
  dataset: ParsedDataset;
  processed: ProcessedDataset;
  options: ProcessingOptions;
  selectedDept: string;
  selectedRne: string;
  initialFilteredOnly: boolean;
  onClose: () => void;
}

type FsWindow = Window & {
  showDirectoryPicker?: (opts?: { mode?: 'readwrite' | 'read' }) => Promise<FileSystemDirectoryHandle>;
  showSaveFilePicker?: (opts?: {
    suggestedName?: string;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
};

function sanitizeFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[^\w\-àâäéèêëîïôöùûüç]/gi, '_');
  const today = new Date().toISOString().slice(0, 10);
  return `${base}_anonymise_${today}.csv`;
}

function triggerDownload(bytes: Uint8Array, fileName: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function ExportModal({
  isOpen,
  dataset,
  processed,
  options,
  selectedDept,
  selectedRne,
  initialFilteredOnly,
  onClose,
}: ExportModalProps) {
  const [fileName, setFileName] = useState(() => sanitizeFileName(dataset.fileName));
  const [encoding, setEncoding] = useState<ExportEncoding>('utf-8-bom');
  const [separator, setSeparator] = useState<CsvSeparator>(';');
  const [filteredOnly, setFilteredOnly] = useState(initialFilteredOnly);
  const [exportKeyTable, setExportKeyTable] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFileName(sanitizeFileName(dataset.fileName));
      setFilteredOnly(initialFilteredOnly && Boolean(selectedDept || selectedRne));
      setStatusMessage(null);
      setExportKeyTable(false);
    }
  }, [isOpen, dataset.fileName, initialFilteredOnly, selectedDept, selectedRne]);

  if (!isOpen) return null;

  const hasActiveFilter = Boolean(selectedDept || selectedRne);
  const fsWin = window as FsWindow;
  const supportsDirectoryPicker = typeof fsWin.showDirectoryPicker === 'function';
  const supportsSavePicker = typeof fsWin.showSaveFilePicker === 'function';

  const getRowsToExport = (): string[][] => {
    if (!filteredOnly || !hasActiveFilter) return processed.rows;
    const subset: string[][] = [];
    for (let i = 0; i < processed.rows.length; i++) {
      const m = processed.rowMeta[i];
      if (selectedDept && (m.deptCode || 'NC') !== selectedDept) continue;
      if (selectedRne && (m.rne || m.etabOp || 'NC') !== selectedRne) continue;
      subset.push(processed.rows[i]);
    }
    return subset;
  };

  const buildPayload = () => {
    const cleanName = fileName.trim().endsWith('.csv')
      ? fileName.trim()
      : `${fileName.trim() || 'fregata_anonymise'}.csv`;
    const rows = getRowsToExport();
    const csvText = serializeCsv(processed.outputHeaders, rows, separator);
    const bytes = encodeCsvBytes(csvText, encoding);

    let keyBytes: Uint8Array | null = null;
    let keyName = '';
    if (exportKeyTable && options.anonymizationMode === 'pseudonyme' && processed.correspondence.length > 0) {
      const keyHeaders = ['Code_Pseudonyme', 'Valeur_Originale', 'Categorie_Champ'];
      const keyRows = processed.correspondence.map((c) => [c.token, c.originalValue, c.field]);
      const keyCsv = serializeCsv(keyHeaders, keyRows, separator);
      keyBytes = encodeCsvBytes(keyCsv, encoding);
      keyName = cleanName.replace(/\.csv$/i, '_table_correspondance_CONFIDENTIEL.csv');
    }

    return { cleanName, rowCount: rows.length, bytes, keyBytes, keyName };
  };

  const handleSaveToDirectory = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    const { cleanName, rowCount, bytes, keyBytes, keyName } = buildPayload();

    try {
      if (supportsDirectoryPicker && fsWin.showDirectoryPicker) {
        const dirHandle = await fsWin.showDirectoryPicker({ mode: 'readwrite' });
        const fileHandle = await dirHandle.getFileHandle(cleanName, { create: true });
        const writable = await fileHandle.createWritable();
        const dataBuf = new Uint8Array(bytes.byteLength);
        dataBuf.set(bytes);
        await writable.write(dataBuf);
        await writable.close();

        if (keyBytes && keyName) {
          const keyHandle = await dirHandle.getFileHandle(keyName, { create: true });
          const keyWritable = await keyHandle.createWritable();
          const keyBuf = new Uint8Array(keyBytes.byteLength);
          keyBuf.set(keyBytes);
          await keyWritable.write(keyBuf);
          await keyWritable.close();
        }

        setStatusMessage({
          type: 'success',
          text: `${rowCount.toLocaleString('fr-FR')} ligne(s) enregistrée(s) dans le dossier « ${dirHandle.name} » (${cleanName}).`,
        });
      } else {
        throw new Error('UNSUPPORTED');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage({
          type: 'info',
          text: 'Sélection du répertoire annulée.',
        });
      } else {
        triggerDownload(bytes, cleanName);
        if (keyBytes && keyName) {
          setTimeout(() => triggerDownload(keyBytes, keyName), 300);
        }
        setStatusMessage({
          type: 'info',
          text: `La sélection directe de répertoire n’est pas autorisée dans cette fenêtre ou ce navigateur. Le fichier « ${cleanName} » (${rowCount.toLocaleString('fr-FR')} lignes) a été téléchargé dans votre dossier de téléchargements.`,
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAsFile = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    const { cleanName, rowCount, bytes, keyBytes, keyName } = buildPayload();

    try {
      if (supportsSavePicker && fsWin.showSaveFilePicker) {
        const handle = await fsWin.showSaveFilePicker({
          suggestedName: cleanName,
          types: [{ description: 'Fichier CSV', accept: { 'text/csv': ['.csv'] } }],
        });
        const writable = await handle.createWritable();
        const dataBuf = new Uint8Array(bytes.byteLength);
        dataBuf.set(bytes);
        await writable.write(dataBuf);
        await writable.close();

        if (keyBytes && keyName) {
          triggerDownload(keyBytes, keyName);
        }

        setStatusMessage({
          type: 'success',
          text: `${rowCount.toLocaleString('fr-FR')} ligne(s) enregistrée(s) sous « ${handle.name} ».`,
        });
      } else {
        throw new Error('UNSUPPORTED');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage({ type: 'info', text: 'Enregistrement annulé.' });
      } else {
        triggerDownload(bytes, cleanName);
        if (keyBytes && keyName) {
          setTimeout(() => triggerDownload(keyBytes, keyName), 300);
        }
        setStatusMessage({
          type: 'info',
          text: `Téléchargement direct lancé pour « ${cleanName} » (${rowCount.toLocaleString('fr-FR')} lignes).`,
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDirectDownload = () => {
    const { cleanName, rowCount, bytes, keyBytes, keyName } = buildPayload();
    triggerDownload(bytes, cleanName);
    if (keyBytes && keyName) {
      setTimeout(() => triggerDownload(keyBytes, keyName), 300);
    }
    setStatusMessage({
      type: 'success',
      text: `Téléchargement lancé pour « ${cleanName} » (${rowCount.toLocaleString('fr-FR')} lignes).`,
    });
  };

  const targetRowCount = getRowsToExport().length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border border-gris-850 bg-white dsfr-shadow max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-gris-900 px-6 py-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-bold text-gris-50">
              Exporter le fichier traité
            </h2>
            <p className="mt-0.5 text-xs text-gris-425 tabular-nums">
              {targetRowCount.toLocaleString('fr-FR')} ligne(s) · {processed.outputHeaders.length}{' '}
              colonnes
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-8 w-8 items-center justify-center text-gris-425 hover:text-gris-50 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div>
            <label
              htmlFor="export-filename"
              className="block text-sm font-medium text-gris-50 mb-1.5"
            >
              Nom du fichier de sortie
            </label>
            <input
              id="export-filename"
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              className="dsfr-input h-10 w-full px-3 text-sm font-mono text-gris-50"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="export-encoding"
                className="block text-sm font-medium text-gris-50 mb-1.5"
              >
                Encodage de sortie
              </label>
              <select
                id="export-encoding"
                value={encoding}
                onChange={(e) => setEncoding(e.target.value as ExportEncoding)}
                className="dsfr-select h-10 w-full px-3 text-sm text-gris-50"
              >
                <option value="utf-8-bom">UTF-8 avec BOM (Excel / Calc)</option>
                <option value="utf-16le-bom">UTF-16 LE avec BOM (Fregata)</option>
                <option value="utf-8">UTF-8 sans BOM</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="export-sep"
                className="block text-sm font-medium text-gris-50 mb-1.5"
              >
                Séparateur
              </label>
              <select
                id="export-sep"
                value={separator}
                onChange={(e) => setSeparator(e.target.value as CsvSeparator)}
                className="dsfr-select h-10 w-full px-3 text-sm text-gris-50"
              >
                <option value=";">Point-virgule ( ; )</option>
                <option value=",">Virgule ( , )</option>
                <option value={'\t'}>Tabulation</option>
              </select>
            </div>
          </div>

          {hasActiveFilter && (
            <label className="flex items-start gap-2.5 border border-gris-900 bg-gris-950 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={filteredOnly}
                onChange={(e) => setFilteredOnly(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-bleu-france shrink-0"
              />
              <span className="text-sm text-gris-50">
                Exporter uniquement la sélection active{' '}
                <span className="text-xs text-gris-425">
                  ({selectedRne ? `RNE ${selectedRne}` : `département ${selectedDept}`})
                </span>
              </span>
            </label>
          )}

          {options.anonymizationMode === 'pseudonyme' && processed.correspondence.length > 0 && (
            <label className="flex items-start gap-2.5 border border-avertissement/30 bg-avertissement-fond p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={exportKeyTable}
                onChange={(e) => setExportKeyTable(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-avertissement shrink-0"
              />
              <span className="text-xs text-avertissement leading-relaxed">
                <strong>Option RGPD :</strong> générer également un fichier séparé contenant la
                table de correspondance des pseudonymes (à conserver dans un espace sécurisé à
                accès restreint).
              </span>
            </label>
          )}

          {statusMessage && (
            <div
              role="status"
              className={`flex items-start gap-2.5 border p-3.5 text-sm ${
                statusMessage.type === 'success'
                  ? 'border-succes bg-succes-fond text-succes'
                  : statusMessage.type === 'error'
                    ? 'border-erreur bg-erreur-fond text-erreur'
                    : 'border-bleu-france bg-bleu-france-975 text-bleu-france'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          <div className="space-y-2.5 pt-2 border-t border-gris-900">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveToDirectory}
              className="flex h-11 w-full items-center justify-center gap-2 bg-bleu-france px-4 text-sm font-semibold text-white hover:bg-bleu-france-hover cursor-pointer disabled:opacity-60"
            >
              <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isSaving
                  ? 'Enregistrement en cours…'
                  : 'Choisir le répertoire de sauvegarde et enregistrer'}
              </span>
            </button>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveAsFile}
                className="flex h-10 items-center justify-center gap-2 border border-bleu-france bg-white px-4 text-sm font-medium text-bleu-france hover:bg-bleu-france-975 cursor-pointer disabled:opacity-60"
              >
                <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Enregistrer sous…</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleDirectDownload}
                className="flex h-10 items-center justify-center gap-2 border border-gris-850 bg-white px-4 text-sm font-medium text-gris-200 hover:bg-gris-950 cursor-pointer disabled:opacity-60"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Télécharger directement</span>
              </button>
            </div>

            <p className="text-[11px] text-gris-425 leading-relaxed pt-1">
              La sélection directe du répertoire repose sur l’API navigateur (Chrome / Edge en
              usage autonome). Si elle n’est pas disponible dans votre navigateur ou dans une
              fenêtre intégrée, le téléchargement standard s’exécute automatiquement.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

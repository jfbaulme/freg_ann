import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  Search,
  X,
} from 'lucide-react';
import type { ParsedDataset, ProcessedDataset } from '../types/fregata';

interface PreviewViewProps {
  dataset: ParsedDataset;
  processed: ProcessedDataset;
  selectedDept: string;
  selectedRne: string;
  onDeptChange: (dept: string) => void;
  onRneChange: (rne: string) => void;
}

const PAGE_SIZE = 50;

const ESSENTIAL_HEADERS = new Set([
  'ID_ANONYME',
  'Civilité',
  'Nom',
  'Prénom',
  'Sexe',
  'Date naiss.',
  'Statut',
  'UAI code département',
  'UAI code RNE',
  'UAI opérationnelle',
  'Formation',
  'Libellé division',
  'Régime courant',
]);

export function PreviewView({
  dataset,
  processed,
  selectedDept,
  selectedRne,
  onDeptChange,
  onRneChange,
}: PreviewViewProps) {
  const [columnMode, setColumnMode] = useState<'essential' | 'all'>('essential');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [inspectedRowIdx, setInspectedRowIdx] = useState<number | null>(null);

  const visibleColIndices = useMemo(() => {
    if (columnMode === 'all') {
      return processed.outputHeaders.map((_, i) => i);
    }
    const picked: number[] = [];
    processed.outputHeaders.forEach((h, i) => {
      if (ESSENTIAL_HEADERS.has(h)) picked.push(i);
    });
    return picked.length > 0 ? picked : processed.outputHeaders.slice(0, 12).map((_, i) => i);
  }, [columnMode, processed.outputHeaders]);

  const anonymizedSet = useMemo(
    () => new Set(processed.anonymizedOutputIndices),
    [processed.anonymizedOutputIndices]
  );

  const matchingIndices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const out: number[] = [];
    for (let i = 0; i < processed.rows.length; i++) {
      const m = processed.rowMeta[i];
      if (selectedDept && (m.deptCode || 'NC') !== selectedDept) continue;
      if (selectedRne && (m.rne || m.etabOp || 'NC') !== selectedRne) continue;
      if (q) {
        const hitMeta =
          m.rne.toLowerCase().includes(q) ||
          m.etabOp.toLowerCase().includes(q) ||
          m.statut.toLowerCase().includes(q) ||
          m.deptCode.toLowerCase().includes(q);
        if (!hitMeta) {
          const row = processed.rows[i];
          let hitRow = false;
          for (let k = 0; k < visibleColIndices.length; k++) {
            const val = row[visibleColIndices[k]];
            if (val && val.toLowerCase().includes(q)) {
              hitRow = true;
              break;
            }
          }
          if (!hitRow) continue;
        }
      }
      out.push(i);
    }
    return out;
  }, [processed.rows, processed.rowMeta, selectedDept, selectedRne, searchQuery, visibleColIndices]);

  const totalPages = Math.max(1, Math.ceil(matchingIndices.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageIndices = matchingIndices.slice(start, start + PAGE_SIZE);

  const inspectedComparison = useMemo(() => {
    if (inspectedRowIdx === null) return null;
    const srcIdx = processed.sourceRowIndices[inspectedRowIdx];
    const srcRow = dataset.rows[srcIdx];
    const outRow = processed.rows[inspectedRowIdx];
    const srcColMap = new Map<string, number>();
    dataset.headers.forEach((h, i) => srcColMap.set(h, i));

    const items = processed.anonymizedOutputIndices.map((outColIdx) => {
      const header = processed.outputHeaders[outColIdx];
      const origColIdx = srcColMap.get(header) ?? -1;
      return {
        header,
        before: origColIdx >= 0 ? srcRow[origColIdx] : '',
        after: outRow[outColIdx],
      };
    });
    return {
      meta: processed.rowMeta[inspectedRowIdx],
      items,
    };
  }, [inspectedRowIdx, processed, dataset]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gris-850 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gris-50 sm:text-3xl">
            Aperçu du fichier traité
          </h1>
          <p className="mt-1.5 text-sm text-gris-425 tabular-nums">
            {matchingIndices.length.toLocaleString('fr-FR')} ligne(s) affichée(s) ·{' '}
            {processed.outputHeaders.length} colonnes en sortie (les colonnes supprimées ne
            figurent plus ci-dessous).
          </p>
        </div>

        {(selectedDept || selectedRne) && (
          <button
            type="button"
            onClick={() => {
              onDeptChange('');
              onRneChange('');
              setPage(1);
            }}
            className="inline-flex h-9 items-center gap-1.5 border border-gris-850 bg-white px-3 text-xs font-medium text-gris-200 hover:bg-gris-950 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Retirer le filtre {selectedRne ? `(${selectedRne})` : `(dép. ${selectedDept})`}
            </span>
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 border border-gris-850 bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setColumnMode('essential')}
            className={`h-8 px-3 text-xs font-medium cursor-pointer transition-colors ${
              columnMode === 'essential'
                ? 'bg-bleu-france text-white'
                : 'text-gris-200 hover:bg-gris-950'
            }`}
          >
            Colonnes essentielles ({Math.min(visibleColIndices.length, columnMode === 'essential' ? visibleColIndices.length : ESSENTIAL_HEADERS.size)})
          </button>
          <button
            type="button"
            onClick={() => setColumnMode('all')}
            className={`h-8 px-3 text-xs font-medium cursor-pointer transition-colors ${
              columnMode === 'all'
                ? 'bg-bleu-france text-white'
                : 'text-gris-200 hover:bg-gris-950'
            }`}
          >
            Toutes les colonnes ({processed.outputHeaders.length})
          </button>
        </div>

        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gris-425"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Rechercher RNE, formation, statut…"
            className="dsfr-input h-10 w-full pl-9 pr-3 text-sm text-gris-50"
            aria-label="Rechercher dans l'aperçu"
          />
        </div>
      </div>

      <div className="overflow-x-auto border border-gris-850 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b-2 border-gris-50 bg-gris-950 font-semibold text-gris-200">
              <th className="sticky left-0 z-10 bg-gris-950 border-r border-gris-900 px-3 py-3 text-center whitespace-nowrap">
                Vérifier
              </th>
              {visibleColIndices.map((colIdx) => {
                const isAnon = anonymizedSet.has(colIdx);
                return (
                  <th
                    key={colIdx}
                    className={`px-3.5 py-3 whitespace-nowrap ${
                      isAnon ? 'text-avertissement' : ''
                    }`}
                  >
                    {processed.outputHeaders[colIdx]}
                    {isAnon ? ' *' : ''}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-gris-900">
            {pageIndices.map((rowIdx) => {
              const row = processed.rows[rowIdx];
              return (
                <tr key={rowIdx} className="hover:bg-gris-950">
                  <td className="sticky left-0 z-10 bg-white border-r border-gris-900 px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => setInspectedRowIdx(rowIdx)}
                      className="inline-flex h-7 w-7 items-center justify-center text-bleu-france hover:bg-bleu-france-975 cursor-pointer"
                      title="Comparer avant / après anonymisation"
                      aria-label="Comparer avant et après anonymisation"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                  {visibleColIndices.map((colIdx) => {
                    const isAnon = anonymizedSet.has(colIdx);
                    const val = row[colIdx];
                    return (
                      <td
                        key={colIdx}
                        className={`max-w-[260px] truncate px-3.5 py-2 whitespace-nowrap ${
                          isAnon
                            ? 'font-mono text-avertissement bg-avertissement-fond/50'
                            : 'text-gris-50'
                        }`}
                        title={val}
                      >
                        {val || '—'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {pageIndices.length === 0 && (
              <tr>
                <td
                  colSpan={visibleColIndices.length + 1}
                  className="px-4 py-10 text-center text-sm text-gris-425"
                >
                  Aucune ligne ne correspond à vos critères.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-gris-425">
          * Les colonnes surlignées ont été anonymisées. Cliquez sur l’icône œil d’une ligne
          pour contrôler la transformation avant / après.
        </p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage(1)}
            aria-label="Première page"
            className="inline-flex h-9 w-9 items-center justify-center border border-gris-850 bg-white text-gris-50 hover:bg-gris-950 disabled:text-gris-625 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
            aria-label="Page précédente"
            className="inline-flex h-9 w-9 items-center justify-center border border-gris-850 bg-white text-gris-50 hover:bg-gris-950 disabled:text-gris-625 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="px-3 text-xs font-medium text-gris-50 font-mono tabular-nums">
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage(safePage + 1)}
            aria-label="Page suivante"
            className="inline-flex h-9 w-9 items-center justify-center border border-gris-850 bg-white text-gris-50 hover:bg-gris-950 disabled:text-gris-625 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage(totalPages)}
            aria-label="Dernière page"
            className="inline-flex h-9 w-9 items-center justify-center border border-gris-850 bg-white text-gris-50 hover:bg-gris-950 disabled:text-gris-625 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronsRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {inspectedComparison && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compare-modal-title"
          onClick={() => setInspectedRowIdx(null)}
        >
          <div
            className="w-full max-w-2xl border border-gris-850 bg-white dsfr-shadow max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-gris-900 px-6 py-4">
              <div>
                <h2 id="compare-modal-title" className="text-lg font-bold text-gris-50">
                  Contrôle d’anonymisation (Avant / Après)
                </h2>
                <p className="mt-0.5 text-xs text-gris-425">
                  {inspectedComparison.meta.rne} — {inspectedComparison.meta.etabOp} ·{' '}
                  {inspectedComparison.meta.statut}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedRowIdx(null)}
                aria-label="Fermer"
                className="inline-flex h-8 w-8 items-center justify-center text-gris-425 hover:text-gris-50 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-4">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-gris-50 text-gris-200">
                    <th className="py-2 pr-3">Champ anonymisé</th>
                    <th className="py-2 px-3">Donnée source (locale)</th>
                    <th className="py-2 pl-3">Valeur exportée</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gris-900">
                  {inspectedComparison.items.map((it) => (
                    <tr key={it.header}>
                      <td className="py-2.5 pr-3 font-medium text-gris-50">{it.header}</td>
                      <td className="py-2.5 px-3 text-gris-425">{it.before || '—'}</td>
                      <td className="py-2.5 pl-3 font-mono font-semibold text-avertissement">
                        {it.after || '—'}
                      </td>
                    </tr>
                  ))}
                  {inspectedComparison.items.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-gris-425">
                        Aucun champ n’est actuellement marqué « Anonymiser ».
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-gris-900 bg-gris-950 px-6 py-3 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectedRowIdx(null)}
                className="h-9 bg-bleu-france px-4 text-sm font-medium text-white hover:bg-bleu-france-hover cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

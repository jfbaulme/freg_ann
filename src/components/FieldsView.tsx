import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw, Search, Upload } from 'lucide-react';
import type { FieldAction, FieldRule, ParsedDataset } from '../types/fregata';
import { normalizeFieldName } from '../data/defaultFieldRules';
import { parseRulesBuffer } from '../utils/csvParser';

interface FieldsViewProps {
  rules: FieldRule[];
  dataset: ParsedDataset | null;
  onUpdateRuleAction: (fieldName: string, action: FieldAction) => void;
  onReplaceRules: (newRules: FieldRule[]) => void;
  onResetRules: () => void;
}

const ACTION_FILTERS: Array<{ value: 'all' | FieldAction; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'Garder', label: 'Garder' },
  { value: 'Anonymiser', label: 'Anonymiser' },
  { value: 'Supprimer', label: 'Supprimer' },
];

export function FieldsView({
  rules,
  dataset,
  onUpdateRuleAction,
  onReplaceRules,
  onResetRules,
}: FieldsViewProps) {
  const [filter, setFilter] = useState<'all' | FieldAction>('all');
  const [query, setQuery] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const inputHeaderSet = useMemo(() => {
    if (!dataset) return null;
    const set = new Set<string>();
    dataset.headers.forEach((h) => set.add(normalizeFieldName(h)));
    return set;
  }, [dataset]);

  const counts = useMemo(() => {
    let garder = 0;
    let anonymiser = 0;
    let supprimer = 0;
    for (const r of rules) {
      if (r.action === 'Garder') garder++;
      else if (r.action === 'Anonymiser') anonymiser++;
      else supprimer++;
    }
    return { all: rules.length, garder, anonymiser, supprimer };
  }, [rules]);

  const filteredRules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rules.filter((r) => {
      if (filter !== 'all' && r.action !== filter) return false;
      if (q && !r.field.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rules, filter, query]);

  const handleRulesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setImportError(null);
      const buffer = await file.arrayBuffer();
      const parsed = parseRulesBuffer(buffer);
      onReplaceRules(parsed);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Impossible de lire le fichier de règles.'
      );
    }
  };

  const getCountFor = (v: 'all' | FieldAction) => {
    if (v === 'all') return counts.all;
    if (v === 'Garder') return counts.garder;
    if (v === 'Anonymiser') return counts.anonymiser;
    return counts.supprimer;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gris-850 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gris-50 sm:text-3xl">
            Champs et règles DevenirChamps
          </h1>
          <p className="mt-1.5 text-sm text-gris-425">
            Consultez et ajustez si nécessaire le devenir de chacun des {counts.all} champs
            Fregata. Toute modification est répercutée immédiatement sur l’aperçu et l’export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleRulesUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 border border-bleu-france bg-white px-4 text-sm font-medium text-bleu-france hover:bg-bleu-france-975 cursor-pointer"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Importer un autre DevenirChamps</span>
          </button>
          <button
            type="button"
            onClick={onResetRules}
            className="inline-flex h-10 items-center gap-1.5 border border-gris-850 bg-white px-4 text-sm font-medium text-gris-200 hover:bg-gris-950 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Rétablir par défaut</span>
          </button>
        </div>
      </div>

      {importError && (
        <div
          role="alert"
          className="border border-erreur bg-erreur-fond px-4 py-3 text-sm text-erreur"
        >
          {importError}
        </div>
      )}

      {/* Filter & search toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 border border-gris-850 bg-white p-1">
          {ACTION_FILTERS.map((af) => {
            const active = filter === af.value;
            return (
              <button
                key={af.value}
                type="button"
                onClick={() => setFilter(af.value)}
                className={`h-8 px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors tabular-nums ${
                  active
                    ? 'bg-bleu-france text-white'
                    : 'text-gris-200 hover:bg-gris-950'
                }`}
              >
                {af.label} ({getCountFor(af.value)})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gris-425"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un nom de champ…"
            className="dsfr-input h-10 w-full pl-9 pr-3 text-sm text-gris-50"
            aria-label="Rechercher un champ"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-gris-850 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-gris-50 bg-gris-950 text-xs font-semibold text-gris-200">
              <th className="w-16 px-4 py-3 text-right font-mono">#</th>
              <th className="px-4 py-3">Nom du champ Fregata</th>
              {inputHeaderSet && (
                <th className="w-40 px-4 py-3">Présence fichier</th>
              )}
              <th className="w-36 px-4 py-3">Règle actuelle</th>
              <th className="w-52 px-4 py-3">Modifier le devenir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gris-900">
            {filteredRules.map((rule) => {
              const present = inputHeaderSet
                ? inputHeaderSet.has(normalizeFieldName(rule.field))
                : true;
              const actionTextClass =
                rule.action === 'Garder'
                  ? 'text-succes font-semibold'
                  : rule.action === 'Anonymiser'
                    ? 'text-avertissement font-semibold'
                    : 'text-erreur font-semibold';

              return (
                <tr key={`${rule.order}-${rule.field}`} className="hover:bg-gris-950">
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-gris-425 tabular-nums">
                    {rule.order + 1}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-gris-50">
                    {rule.field}
                  </td>
                  {inputHeaderSet && (
                    <td className="px-4 py-2.5 text-xs">
                      {present ? (
                        <span className="text-succes font-medium">Présent</span>
                      ) : (
                        <span className="text-gris-425">Absent</span>
                      )}
                    </td>
                  )}
                  <td className="px-4 py-2.5 text-xs">
                    <span className={actionTextClass}>{rule.action}</span>
                  </td>
                  <td className="px-4 py-2">
                    <select
                      aria-label={`Devenir du champ ${rule.field}`}
                      value={rule.action}
                      onChange={(e) =>
                        onUpdateRuleAction(rule.field, e.target.value as FieldAction)
                      }
                      className="dsfr-select h-8 w-full px-2.5 text-xs text-gris-50"
                    >
                      <option value="Garder">Garder</option>
                      <option value="Anonymiser">Anonymiser</option>
                      <option value="Supprimer">Supprimer</option>
                    </select>
                  </td>
                </tr>
              );
            })}
            {filteredRules.length === 0 && (
              <tr>
                <td
                  colSpan={inputHeaderSet ? 5 : 4}
                  className="px-4 py-10 text-center text-sm text-gris-425"
                >
                  Aucun champ ne correspond à votre recherche.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

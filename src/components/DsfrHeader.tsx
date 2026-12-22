import { Download } from 'lucide-react';
import type { AppTab } from '../types/fregata';

interface DsfrHeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  hasDataset: boolean;
  onOpenExport: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; requiresData?: boolean }> = [
  { id: 'importer', label: 'Importer' },
  { id: 'effectifs', label: 'Effectifs', requiresData: true },
  { id: 'champs', label: 'Champs' },
  { id: 'apercu', label: 'Aperçu', requiresData: true },
];

export function DsfrHeader({
  activeTab,
  onTabChange,
  hasDataset,
  onOpenExport,
}: DsfrHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-gris-850">
      {/* Subtle 3px official tricolor top hairline */}
      <div className="flex h-[3px] w-full" aria-hidden="true">
        <div className="w-1/3 bg-bleu-france" />
        <div className="w-1/3 bg-white" />
        <div className="w-1/3 bg-rouge-marianne" />
      </div>

      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand mark */}
        <button
          type="button"
          onClick={() => onTabChange('importer')}
          className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Accueil — Fregata Anonymisation"
        >
          <svg
            width="28"
            height="18"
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
          <span className="text-[17px] font-bold tracking-tight text-gris-50 whitespace-nowrap shrink-0">
            Fregata Anonymisation
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation tabs */}
        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center h-full gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const isDisabled = Boolean(item.requiresData && !hasDataset);
            return (
              <button
                key={item.id}
                type="button"
                disabled={isDisabled}
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex h-full items-center px-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:text-gris-625 ${
                  isActive
                    ? 'text-bleu-france font-semibold'
                    : 'text-gris-200 hover:text-bleu-france'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-bleu-france"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={!hasDataset}
            onClick={onOpenExport}
            className="inline-flex h-10 items-center gap-2 bg-bleu-france px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-bleu-france-hover active:bg-bleu-france-active disabled:bg-gris-925 disabled:text-gris-625 cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Exporter CSV</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Navigation mobile"
        className="flex md:hidden items-center overflow-x-auto border-t border-gris-900 px-4 gap-5"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const isDisabled = Boolean(item.requiresData && !hasDataset);
          return (
            <button
              key={item.id}
              type="button"
              disabled={isDisabled}
              onClick={() => onTabChange(item.id)}
              className={`relative py-2.5 text-sm font-medium whitespace-nowrap shrink-0 disabled:text-gris-625 ${
                isActive ? 'text-bleu-france font-semibold' : 'text-gris-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-bleu-france"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

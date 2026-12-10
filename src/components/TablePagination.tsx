import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  getPaginationPages,
  PAGE_SIZE_OPTIONS,
  paginateItems,
  type PageSizeOption,
  type PaginationResult,
} from '../utils/bookstoreLogic';

export function useTablePagination<T>(
  items: T[],
  initialPageSize: PageSizeOption = 10
): PaginationResult<T> & {
  setPage: (page: number) => void;
  setPageSize: (size: PageSizeOption) => void;
} {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(initialPageSize);

  const result = useMemo(
    () => paginateItems(items, page, pageSize),
    [items, page, pageSize]
  );

  function setPageSize(nextSize: PageSizeOption) {
    setPageSizeState(nextSize);
    setPage(1);
  }

  return {
    ...result,
    setPage,
    setPageSize,
  };
}

interface TablePaginationProps {
  totalItems: number;
  startItem: number;
  endItem: number;
  currentPage: number;
  totalPages: number;
  pageSize: PageSizeOption;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  itemLabel?: string;
}

export function TablePagination({
  totalItems,
  startItem,
  endItem,
  currentPage,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'registros',
}: TablePaginationProps) {
  const pages = getPaginationPages(currentPage, totalPages);

  return (
    <div className="canaria flex flex-col gap-3 border-t border-[#E7E5E0] bg-[#FAF9F6] px-4 py-3 text-xs text-[#57534E] sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
        <span className="font-mono tabular-nums">
          {totalItems === 0
            ? `0 ${itemLabel}`
            : `Mostrando ${startItem}–${endItem} de ${totalItems} ${itemLabel}`}
        </span>

        <div className="flex items-center gap-2">
          <span className="text-[#57534E]">Por página:</span>
          <div
            className="inline-flex items-center gap-0.5 rounded-lg bg-[#EFECE5] p-0.5"
            role="group"
            aria-label={`Cantidad de ${itemLabel} por página`}
          >
            {PAGE_SIZE_OPTIONS.map((option) => {
              const isActive = pageSize === option;
              const label = option === 'all' ? 'Todos' : String(option);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onPageSizeChange(option)}
                  aria-pressed={isActive}
                  className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#57534E] hover:text-[#141413]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {totalPages > 1 && (
        <nav
          aria-label={`Paginación de ${itemLabel}`}
          className="flex flex-wrap items-center justify-end gap-1"
        >
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="Página anterior"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D6D3CD] bg-white px-2.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Anterior</span>
          </button>

          {pages.map((entry, idx) =>
            entry === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 font-mono text-xs text-[#78716C]"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                aria-label={`Página ${entry}`}
                aria-current={entry === currentPage ? 'page' : undefined}
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                  entry === currentPage
                    ? 'border-[#1B4332] bg-[#1B4332] text-white'
                    : 'border-[#D6D3CD] bg-white text-[#141413] hover:bg-[#EFECE5]'
                }`}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            aria-label="Página siguiente"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D6D3CD] bg-white px-2.5 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span className="hidden sm:inline">Siguiente</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  );
}

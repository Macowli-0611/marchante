import React from 'react';
import { ArrowLeft, ArrowRight, Edit3, X } from 'lucide-react';
import type { CatalogCategoryItem, CategoryDialogState } from './types';

interface CategoryStripProps {
  categories: CatalogCategoryItem[];
  onMove: (index: number, direction: -1 | 1) => void;
  onRename: (state: CategoryDialogState) => void;
  onArchive: (category: CatalogCategoryItem) => void;
}

const ICON_BUTTON = 'h-11 w-11 sm:h-8 sm:w-8 inline-flex items-center justify-center cursor-pointer';

/** Tira de categorías con orden, renombrado y borrado de las vacías (B1). */
export function CategoryStrip({
  categories,
  onMove,
  onRename,
  onArchive,
}: CategoryStripProps) {
  return (
    <details className="card-boleto px-4">
      <summary className="cursor-pointer py-3 text-sm font-bold">Administrar categorías ({categories.length})</summary>
      <div className="flex flex-wrap items-center gap-2 pb-4">
        {categories.map((cat, idx) => (
          <div key={cat.id} className="flex max-w-full flex-wrap items-center rounded-xl border border-line bg-paper">
            <span className="min-w-0 break-words px-3 py-2 text-xs font-bold text-ink">
              {cat.name} ({cat.productCount})
            </span>
            <div className="flex items-center border-l border-line bg-canvas px-1">
              <button
                type="button"
                onClick={() => onMove(idx, -1)}
                disabled={idx === 0}
                title="Mover categoría antes"
                aria-label={`Mover ${cat.name} antes`}
                className={`${ICON_BUTTON} text-ink-muted hover:text-ink disabled:opacity-30`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMove(idx, 1)}
                disabled={idx === categories.length - 1}
                title="Mover categoría después"
                aria-label={`Mover ${cat.name} después`}
                className={`${ICON_BUTTON} text-ink-muted hover:text-ink disabled:opacity-30`}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRename({ mode: 'rename', categoryId: cat.id, name: cat.name })}
                title="Renombrar categoría"
                aria-label={`Renombrar ${cat.name}`}
                className={`${ICON_BUTTON} text-ink-muted hover:text-brand`}
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              {cat.productCount === 0 && categories.length > 1 && (
                <button
                  type="button"
                  onClick={() => onArchive(cat)}
                  title="Eliminar categoría vacía"
                  aria-label={`Eliminar categoría ${cat.name}`}
                  className={`${ICON_BUTTON} text-danger hover:bg-danger-soft`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}

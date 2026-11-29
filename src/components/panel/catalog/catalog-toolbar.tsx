import React from 'react';
import { Search } from 'lucide-react';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { CatalogCategoryItem, ProductStatusFilter } from './types';

const STATUS_OPTIONS: Array<{ id: ProductStatusFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'available', label: 'Disponibles' },
  { id: 'sold_out', label: 'Agotados' },
  { id: 'hidden', label: 'Ocultos' },
];

interface CatalogToolbarProps {
  categories: CatalogCategoryItem[];
  categoryId: string;
  onCategoryChange: (id: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  status: ProductStatusFilter;
  onStatusChange: (status: ProductStatusFilter) => void;
}

/** Buscador y filtro por estado del catálogo (B7). */
export function CatalogToolbar({ categories, categoryId, onCategoryChange, search, onSearchChange, status, onStatusChange }: CatalogToolbarProps) {
  return (
    <section className="flex flex-wrap items-center gap-3">
      <div className="relative w-full sm:min-w-56 sm:flex-1">
        <Search className="h-4 w-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          enterKeyHint="search"
          maxLength={100}
          aria-label="Buscar producto"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar producto por nombre o descripción..."
          className="w-full min-h-[44px] rounded-xl border border-line bg-paper pl-10 pr-4 py-2 text-base sm:text-sm text-ink"
        />
      </div>
      <select aria-label="Filtrar por categoría" value={categoryId} onChange={e => onCategoryChange(e.target.value)}
        className="min-h-11 w-full max-w-full rounded-xl border border-line bg-paper px-3 text-base text-ink sm:w-auto sm:max-w-64 sm:text-sm">
        <option value="all">Todas las categorías</option>
        {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name} ({cat.productCount})</option>)}
      </select>
      <SegmentedControl label="Filtrar por estado" options={STATUS_OPTIONS} value={status} onChange={onStatusChange} />
    </section>
  );
}

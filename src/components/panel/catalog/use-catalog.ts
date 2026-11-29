'use client';

import { useEffect, useRef, useState } from 'react';
import { useFilteredList } from '../use-filtered-list';
import type { Feedback } from '@/components/ui/feedback-banner';
import type {
  CatalogCategoryItem,
  CatalogPagination,
  CatalogProductItem,
  ProductFormValues,
  ProductStatusFilter,
} from './types';

interface CatalogQuery {
  search: string;
  categoryId: string;
  status: ProductStatusFilter;
  page: number;
  pageSize: number;
}

async function loadProducts(query: CatalogQuery, signal: AbortSignal) {
  const params = new URLSearchParams({ ...query, page: String(query.page), pageSize: String(query.pageSize) });
  const res = await fetch(`/api/panel/products?${params}`, { signal, cache: 'no-store' });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error('No se pudo cargar el catálogo.');
  return { products: data.items as CatalogProductItem[], pagination: data.pagination as CatalogPagination };
}

async function sendJson(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok && data.ok, data };
}

/**
 * Estado y acciones del administrador de catálogo (B1..B7): filtros, categorías,
 * productos y avisos. Los componentes visuales solo llaman estas funciones.
 */
export function useCatalog(initial: {
  categories: CatalogCategoryItem[];
  products: CatalogProductItem[];
  pagination: CatalogPagination;
}) {
  const [categories, setCategories] = useState(initial.categories);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const list = useFilteredList<CatalogQuery, { products: CatalogProductItem[]; pagination: CatalogPagination }>(
    { search: '', categoryId: 'all', status: 'all', page: initial.pagination.page, pageSize: initial.pagination.pageSize },
    { products: initial.products, pagination: initial.pagination }, loadProducts,
  );
  const categoryRequest = useRef<AbortController | null>(null);
  useEffect(() => () => categoryRequest.current?.abort(), []);

  async function refreshCategories() {
    categoryRequest.current?.abort();
    const controller = new AbortController();
    categoryRequest.current = controller;
    try {
      const res = await fetch('/api/panel/categories', { signal: controller.signal, cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error();
      if (!controller.signal.aborted) setCategories(data.categories);
    } catch {
      if (!controller.signal.aborted) setFeedback({ type: 'error', message: 'No se pudieron actualizar las categorías. Vuelve a cargar la página.' });
    }
  }

  // ------------------------------------------------------------- Categorías (B1)
  async function saveCategory(mode: 'create' | 'rename', name: string, categoryId?: string) {
    setFeedback(null);
    const isCreate = mode === 'create';
    const { ok, data } = await sendJson(
      '/api/panel/categories',
      isCreate ? 'POST' : 'PATCH',
      isCreate ? { name } : { categoryId, name },
    );
    if (!ok) {
      setFeedback({ type: 'error', message: data.error || 'No se pudo guardar la categoría' });
      return false;
    }
    setFeedback({ type: 'success', message: isCreate ? '¡Categoría creada!' : '¡Categoría renombrada!' });
    await Promise.all([refreshCategories(), list.refresh()]);
    return true;
  }

  async function moveCategory(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved!);
    categoryRequest.current?.abort();
    setCategories(reordered);
    const { ok } = await sendJson('/api/panel/categories', 'PATCH', { orderedCategoryIds: reordered.map((c) => c.id) });
    if (!ok) await refreshCategories();
  }

  async function archiveCategory(cat: CatalogCategoryItem) {
    setFeedback(null);
    const { ok, data } = await sendJson(`/api/panel/categories?id=${cat.id}`, 'DELETE');
    if (!ok) {
      setFeedback({ type: 'error', message: data.error || 'No se pudo eliminar la categoría' });
      return;
    }
    setFeedback({ type: 'success', message: `Categoría "${cat.name}" eliminada.` });
    await Promise.all([refreshCategories(), list.refresh(current => current.categoryId === cat.id ? { categoryId: 'all', page: 1 } : {})]);
  }

  // -------------------------------------------------------------- Productos (B2..B6)
  async function saveProduct(values: ProductFormValues, productId: string | null) {
    setFeedback(null);
    if (!values.categoryId) {
      setFeedback({ type: 'error', message: 'Primero crea o elige una categoría para tu producto.' });
      return false;
    }
    const isEdit = Boolean(productId);
    const { ok, data } = await sendJson('/api/panel/products', isEdit ? 'PUT' : 'POST', {
      ...(isEdit ? { productId } : {}),
      ...values,
    });
    if (!ok) {
      setFeedback({ type: 'error', message: data.error || 'No se pudo guardar el producto' });
      return false;
    }
    setFeedback({
      type: 'success',
      message: isEdit
        ? `¡"${values.name}" actualizado en tu vitrina!`
        : `¡"${values.name}" publicado en tu catálogo!`,
    });
    await Promise.all([refreshCategories(), list.refresh()]);
    return true;
  }

  /** Cambio de 1 toque (B4/B5) con actualización optimista. */
  async function quickToggle(prod: CatalogProductItem, patch: { isHidden?: boolean; isSoldOut?: boolean }) {
    list.setData(prev => ({ ...prev, products: prev.products.map(item => item.id === prod.id ? { ...item, ...patch } : item) }));
    try {
      const { ok } = await sendJson('/api/panel/products', 'PATCH', { productId: prod.id, ...patch });
      if (!ok) throw new Error();
    } catch {
      setFeedback({ type: 'error', message: 'No se pudo confirmar el cambio de estado.' });
    }
    await list.refresh();
  }

  async function archiveProduct(prod: CatalogProductItem) {
    setFeedback(null);
    const { ok, data } = await sendJson(`/api/panel/products?id=${prod.id}`, 'DELETE');
    if (!ok) {
      setFeedback({ type: 'error', message: data.error || 'No se pudo archivar el producto' });
      return;
    }
    setFeedback({
      type: 'success',
      message: `"${prod.name}" fue archivado y retirado de la vitrina (sus ventas históricas se conservan intactas).`,
    });
    await Promise.all([refreshCategories(), list.refresh()]);
  }

  return {
    categories,
    ...list.data,
    search: list.query.search,
    selectedCategoryId: list.query.categoryId,
    statusFilter: list.query.status,
    listStatus: list.status,
    retry: () => list.refresh(),
    feedback,
    clearFeedback: () => setFeedback(null),
    changeSearch: (search: string) => list.refresh({ search, page: 1 }, Boolean(search)),
    changeCategory: (categoryId: string) => list.refresh({ categoryId, page: 1 }),
    changeStatus: (status: ProductStatusFilter) => list.refresh({ status, page: 1 }),
    goToPage: (page: number) => list.refresh({ page }),
    saveCategory,
    moveCategory,
    archiveCategory,
    saveProduct,
    quickToggle,
    archiveProduct,
  };
}

export type CatalogState = ReturnType<typeof useCatalog>;

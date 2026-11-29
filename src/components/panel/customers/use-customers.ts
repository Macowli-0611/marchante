'use client';

import { useEffect, useRef, useState } from 'react';
import { useFilteredList } from '../use-filtered-list';
import type { Feedback } from '@/components/ui/feedback-banner';
import type { CustomerDetail, CustomerFormValues, CustomerSort, CustomerSummaryItem } from './types';

type CustomerQuery = { search: string; sortBy: CustomerSort };

async function loadCustomers(query: CustomerQuery, signal: AbortSignal): Promise<CustomerSummaryItem[]> {
  const params = new URLSearchParams(query);
  const res = await fetch(`/api/panel/customers?${params}`, { signal, cache: 'no-store' });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error('No se pudieron cargar los clientes.');
  return data.customers;
}

export function useCustomers(initialCustomers: CustomerSummaryItem[]) {
  const list = useFilteredList<CustomerQuery, CustomerSummaryItem[]>({ search: '', sortBy: 'top_spent' }, initialCustomers, loadCustomers);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const historyRequest = useRef<AbortController | null>(null);
  useEffect(() => () => historyRequest.current?.abort(), []);

  function closeHistory() {
    historyRequest.current?.abort();
    setDetail(null);
    setLoadingDetail(false);
  }

  async function openHistory(customer: Pick<CustomerSummaryItem, 'id'>) {
    historyRequest.current?.abort();
    const controller = new AbortController();
    historyRequest.current = controller;
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/panel/customers?id=${customer.id}`, { signal: controller.signal, cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error();
      if (!controller.signal.aborted) setDetail({ customer: data.customer, purchases: data.purchases });
    } catch {
      if (!controller.signal.aborted) {
        setDetail(null);
        setFeedback({ type: 'error', message: 'No se pudo cargar el historial. Intenta abrirlo de nuevo.' });
      }
    } finally {
      if (!controller.signal.aborted) setLoadingDetail(false);
    }
  }

  async function saveCustomer(values: CustomerFormValues, customerId: string | null): Promise<boolean> {
    setFeedback(null);
    const isEdit = Boolean(customerId);
    const res = await fetch('/api/panel/customers', {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(isEdit ? { customerId } : {}), ...values }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      setFeedback({ type: 'error', message: data.error || 'No se pudo guardar el cliente' });
      return false;
    }
    setFeedback({
      type: 'success',
      message: isEdit ? `Ficha de "${values.name}" actualizada.` : `¡Cliente "${values.name}" agregado a tu cuaderno!`,
    });
    await list.refresh();
    if (detail && detail.customer.id === customerId) await openHistory(data.customer);
    return true;
  }

  return {
    customers: list.data,
    search: list.query.search,
    sortBy: list.query.sortBy,
    listStatus: list.status,
    retry: () => list.refresh(),
    feedback,
    detail,
    loadingDetail,
    changeSearch: (search: string) => list.refresh({ search }, Boolean(search)),
    changeSort: (sortBy: CustomerSort) => list.refresh({ sortBy }),
    openHistory,
    closeHistory,
    saveCustomer,
  };
}

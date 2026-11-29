'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PaymentMethodCode } from '@/db/schema';
import { formatCop } from '@/modules/shared/currency';
import { lineMissingCost } from '@/modules/shared/cost-coverage';
import { findPendingSale, newSaleId, removePendingSale, savePendingSale, type PendingSale } from './pending-sale';
import { triggerSaleFeedback } from './sale-feedback';
import type {
  PendingOrderView,
  QuickSaleInitialData,
  QuickSaleLine,
  QuickSaleProduct,
  StampBanner,
  TodaySaleView,
} from './types';

async function postJson(url: string, method: string, body: unknown, signal?: AbortSignal) {
  const res = await fetch(url, {
    method,
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok && data.ok, status: res.status, data };
}

/**
 * Estado y acciones de /panel/vender: tiquete en curso (E2), pedidos pendientes
 * (E4, E5), ventas de hoy con anulación (E7) y sello de celebración (E6).
 */
export function useQuickSale(initialData: QuickSaleInitialData) {
  const router = useRouter();
  const [pendingOrders, setPendingOrders] = useState(initialData.pendingOrders);
  const [todaySales, setTodaySales] = useState(initialData.todaySales);
  const [customers, setCustomers] = useState(initialData.customers);

  // Tiquete en curso
  const [lines, setLines] = useState<QuickSaleLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodCode>(
    initialData.paymentMethods[0]?.code || 'cash',
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [showNewCustomerFields, setShowNewCustomerFields] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [cashTenderedCop, setCashTenderedCop] = useState(0);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [stampBanner, setStampBanner] = useState<StampBanner | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const businessId = initialData.businessId;
  const sending = useRef(false);
  const draftSaleId = useRef<string | null>(null);
  const [pendingSale, setPendingSale] = useState<PendingSale | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  useEffect(() => {
    try {
      setPendingSale(findPendingSale(businessId));
      setStorageReady(true);
    } catch {
      setStorageReady(false);
      setErrorMsg('No se pudo leer el tiquete guardado. Revisa el almacenamiento del navegador y vuelve a cargar el mostrador.');
    }
  }, [businessId]);

  const ticketTotals = useMemo(() => {
    let totalCop = 0;
    let totalCostCop = 0;
    let totalUnits = 0;
    for (const line of lines) {
      totalCop += line.unitPriceCop * line.quantity;
      totalCostCop += line.unitCostCop * line.quantity;
      totalUnits += line.quantity;
    }
    return { totalCop, totalCostCop, missingCost: lines.some(lineMissingCost), grossProfitCop: totalCop - totalCostCop, totalUnits };
  }, [lines]);

  const [todaySummary, setTodaySummary] = useState(initialData.todaySummary);

  const refreshVersion = useRef(0);
  const refreshWorkspace = useCallback(async () => {
    const version = ++refreshVersion.current;
    try {
      const res = await fetch('/api/panel/sales', { cache: 'no-store' });
      const data = await res.json();
      if (version !== refreshVersion.current) return;
      if (!res.ok || !data.ok) throw new Error();
      setPendingOrders(data.pendingOrders);
      setTodaySales(data.todaySales);
      setTodaySummary(data.todaySummary);
      setCustomers(data.customers);
    } catch {
      if (version === refreshVersion.current) setErrorMsg('No se pudo actualizar el mostrador. Vuelve a cargarlo para ver los últimos movimientos.');
    }
  }, []);

  // ------------------------------------------------------------ Tiquete (E2)
  function addProduct(prod: QuickSaleProduct) {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.productId === prod.id);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [
        ...prev,
        { productId: prod.id, name: prod.name, quantity: 1, unitPriceCop: prod.priceCop, unitCostCop: prod.costCop, zeroCostConfirmed: prod.zeroCostConfirmed },
      ];
    });
  }

  function changeQuantity(productId: string, delta: number) {
    setLines((prev) =>
      prev
        .map((l) => (l.productId === productId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  }

  function changeUnitPrice(productId: string, unitPriceCop: number) {
    setLines((prev) => prev.map((l) => (l.productId === productId ? { ...l, unitPriceCop } : l)));
  }

  function finishPending(request: PendingSale) {
    try {
      removePendingSale(businessId, request);
      setPendingSale(findPendingSale(businessId));
    } catch {
      setPendingSale(request);
      setErrorMsg('El navegador no pudo actualizar el tiquete guardado. Puedes volver a comprobar el mismo cobro.');
    }
  }

  async function sendSale(request: PendingSale) {
    if (sending.current) return;
    sending.current = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const { ok, status, data } = await postJson('/api/panel/sales', 'POST', request, controller.signal);
      if (!ok || !data.sale?.saleCode || !Array.isArray(data.items)) {
        if ([400, 404, 422].includes(status) && data.ok === false) {
          finishPending(request);
          setErrorMsg(data.error || 'El tiquete necesita una corrección antes de cobrar.');
        } else {
          setErrorMsg(data.error || 'Falta confirmar este cobro. Compruébalo cuando tengas conexión.');
        }
        return;
      }

      finishPending(request);
      if (draftSaleId.current === request.clientSaleId) {
        draftSaleId.current = null;
        setLines([]);
        setSelectedCustomerId('');
        setNewCustomerName('');
        setNewCustomerPhone('');
        setShowNewCustomerFields(false);
        setSaleNotes('');
        setCashTenderedCop(0);
      }
      router.refresh();
      const { sale } = data;
      if (sale.voidedAt) {
        setStampBanner({ title: `Venta #${sale.saleCode} anulada`, subtitle: 'Este comprobante ya fue anulado.' });
      } else {
        setStampBanner({
          title: `Venta #${sale.saleCode} registrada · ${formatCop(sale.totalCop)}`,
          subtitle: data.items.some(lineMissingCost) ? 'Margen pendiente. Hay productos sin costo confirmado.' : `Margen bruto estimado: ${formatCop(sale.grossProfitCop)}`,
        });
        triggerSaleFeedback(soundEnabled);
      }
      await refreshWorkspace();
    } catch {
      setErrorMsg('Se perdió la conexión. Tu tiquete está guardado. Usa «Comprobar cobro» para recuperar el comprobante.');
    } finally {
      window.clearTimeout(timeout);
      sending.current = false;
      setSubmitting(false);
    }
  }

  async function recordSale(e: React.FormEvent) {
    e.preventDefault();
    if (!lines.length || sending.current || pendingSale || !storageReady) return;
    let request: PendingSale;
    try {
      const existing = findPendingSale(businessId);
      if (existing) {
        setPendingSale(existing);
        return;
      }
      request = {
        clientSaleId: newSaleId(),
        items: lines.map(({ productId, quantity, unitPriceCop }) => ({ productId, quantity, unitPriceCop })),
        paymentMethod,
        customerId: selectedCustomerId || null,
        newCustomerName: showNewCustomerFields ? newCustomerName : undefined,
        newCustomerPhone: showNewCustomerFields ? newCustomerPhone : undefined,
        notes: saleNotes,
      };
      savePendingSale(businessId, request);
      draftSaleId.current = request.clientSaleId;
    } catch {
      setErrorMsg('No se pudo guardar el tiquete en este dispositivo. Revisa el espacio y los permisos de almacenamiento antes de cobrar.');
      return;
    }
    setPendingSale(request);
    await sendSale(request);
  }

  // -------------------------------------------------- Pedidos pendientes (E4, E5)
  async function confirmOrder(ord: PendingOrderView) {
    setBusyOrderId(ord.id);
    setErrorMsg(null);
    try {
      const { ok, data } = await postJson('/api/panel/orders', 'POST', {
        action: 'confirm',
        orderId: ord.id,
        paymentMethod: ord.paymentMethod,
      });
      if (!ok) {
        setErrorMsg(data.error || 'No se pudo confirmar el pedido.');
        return;
      }
      router.refresh();
      triggerSaleFeedback(soundEnabled);
      setStampBanner({
        title: `¡Pedido #${ord.orderCode} confirmado como venta #${data.sale.saleCode}!`,
        subtitle: data.items?.some(lineMissingCost) ? 'Margen pendiente. Hay productos sin costo confirmado.' : `${ord.customerName} · +${formatCop(data.sale.totalCop)} pa' la cuenta`,
      });
      await refreshWorkspace();
    } catch {
      setErrorMsg('Error de conexión al confirmar el pedido.');
    } finally {
      setBusyOrderId(null);
    }
  }

  async function cancelOrder(ord: PendingOrderView) {
    setBusyOrderId(ord.id);
    setErrorMsg(null);
    try {
      const { ok, data } = await postJson('/api/panel/orders', 'POST', {
        action: 'cancel',
        orderId: ord.id,
        reason: 'Pedido descartado desde el mostrador',
      });
      if (ok) router.refresh();
      else setErrorMsg(data.error || 'No se pudo descartar el pedido.');
      await refreshWorkspace();
    } catch {
      setErrorMsg('Error de conexión al descartar el pedido.');
    } finally {
      setBusyOrderId(null);
    }
  }

  // ---------------------------------------------------------- Anulación (E7)
  async function voidSale(sale: TodaySaleView) {
    setErrorMsg(null);
    const { ok, data } = await postJson('/api/panel/sales', 'PATCH', {
      saleId: sale.id,
      reason: 'Anulada por corrección del vendedor',
    }).catch(() => ({ ok: false, data: { error: 'Se perdió la conexión. Actualiza las ventas para comprobar la anulación.' } }));
    if (!ok) {
      setErrorMsg(data.error || 'No se pudo anular la venta.');
      return;
    }
    router.refresh();
    await refreshWorkspace();
  }

  return {
    pendingOrders,
    todaySales,
    customers,
    todaySummary,
    ticket: {
      lines,
      totals: ticketTotals,
      paymentMethod,
      setPaymentMethod,
      selectedCustomerId,
      setSelectedCustomerId,
      showNewCustomerFields,
      toggleNewCustomerFields: () => setShowNewCustomerFields((v) => !v),
      newCustomerName,
      setNewCustomerName,
      newCustomerPhone,
      setNewCustomerPhone,
      cashTenderedCop,
      setCashTenderedCop,
      clear: () => setLines([]),
      changeQuantity,
      changeUnitPrice,
      submitting,
      storageReady,
      pendingSale,
      retry: () => pendingSale && sendSale(pendingSale),
      submit: recordSale,
    },
    addProduct,
    refreshWorkspace,
    soundEnabled,
    toggleSound: () => setSoundEnabled((s) => !s),
    busyOrderId,
    confirmOrder,
    cancelOrder,
    voidSale,
    stampBanner,
    dismissStamp: () => setStampBanner(null),
    errorMsg,
  };
}

export type QuickSaleState = ReturnType<typeof useQuickSale>;
export type TicketState = QuickSaleState['ticket'];

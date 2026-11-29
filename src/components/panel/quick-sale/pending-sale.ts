import type { PaymentMethodCode } from '@/db/schema';

export interface PendingSale {
  clientSaleId: string;
  items: Array<{ productId: string; quantity: number; unitPriceCop: number }>;
  paymentMethod: PaymentMethodCode;
  customerId: string | null;
  newCustomerName?: string;
  newCustomerPhone?: string;
  notes: string;
}

export function newSaleId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function keyPrefix(businessId: string) {
  return 'marchante:pending-sale:' + businessId + ':';
}

export function findPendingSale(businessId: string): PendingSale | null {
  const prefix = keyPrefix(businessId);
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const sale: PendingSale = JSON.parse(localStorage.getItem(key) || 'null');
    if (sale?.clientSaleId && key === prefix + sale.clientSaleId && Array.isArray(sale.items)) return sale;
    throw new Error('Tiquete guardado ilegible');
  }
  return null;
}

export function savePendingSale(businessId: string, sale: PendingSale) {
  localStorage.setItem(keyPrefix(businessId) + sale.clientSaleId, JSON.stringify(sale));
}

export function removePendingSale(businessId: string, sale: PendingSale) {
  localStorage.removeItem(keyPrefix(businessId) + sale.clientSaleId);
}


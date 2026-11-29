import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { registerSeller } from '@/modules/auth/service';
import { createProduct, listCategories, updateProduct } from '@/modules/catalog/service';
import { listProductsWithCostingSummary, updateProductCosting } from '@/modules/catalog/costing';
import { confirmPendingOrderOneTap, getQuickSaleWorkspaceData, recordQuickSale, voidSale } from '@/modules/sales/service';
import { createPublicPendingOrder } from '@/modules/orders/service';
import { getDailySummary } from '@/modules/analytics/daily-summary';
import { getBusinessStatistics } from '@/modules/analytics/statistics';
import { getFinanceLedger } from '@/modules/finance/service';
import { getOrderIdByCode } from './helpers';

async function shop() {
  const slug = 'caja-' + randomUUID().slice(0, 8);
  const { businessId } = await registerSeller({ ownerName: 'Ana Torres', businessName: 'Tienda de Ana', category: 'otros', slug,
    email: slug + '@example.invalid', password: 'prueba-cobros-123', whatsappPhone: '3000000001' });
  const [category] = await listCategories(businessId);
  const product = await createProduct(businessId, { categoryId: category!.id, name: 'Bolsa de tela', priceCop: 10000 });
  return { businessId, slug, product };
}

async function coverage(id: string, expected: number) {
  const daily = await getDailySummary(id);
  const stats = await getBusinessStatistics(id, { period: 'today' });
  const ledger = await getFinanceLedger(id, { period: 'today' });
  expect([daily.metrics.missingCostSalesCount, stats.overview.missingCostSalesCount, ledger.totals.missingCostSalesCount]).toEqual([expected, expected, expected]);
  expect(daily.narrative.storyParagraph.includes('sin costo confirmado')).toBe(expected > 0);
}

it('dos envíos simultáneos y un reintento tardío conservan un único comprobante y un solo abono al cliente', async () => {
  const { businessId, product } = await shop();
  const request = { clientSaleId: randomUUID(), newCustomerName: 'Ana', newCustomerPhone: '3000000002',
    items: [{ productId: product.id, quantity: 2 }] };
  const pair = await Promise.all([recordQuickSale(businessId, request), recordQuickSale(businessId, request)]);
  expect(pair[0].sale.id).toBe(pair[1].sale.id);
  expect(pair.map(r => r.replayed).sort()).toEqual([false, true]);
  expect(pair[0].items).toHaveLength(1);
  await expect(recordQuickSale(businessId, { ...request, items: [{ productId: product.id, quantity: 3 }] })).rejects.toMatchObject({ status: 409 });
  const workspace = await getQuickSaleWorkspaceData(businessId);
  expect(workspace.todaySummary).toEqual({ count: 1, totalSold: 20000 });
  expect(workspace.customers).toHaveLength(1);
  expect(workspace.customers[0]!.totalSpentCop).toBe(20000);
  const second = await recordQuickSale(businessId, { ...request, clientSaleId: randomUUID() });
  expect(second.sale.id).not.toEqual(pair[0].sale.id);
  await voidSale(businessId, { saleId: pair[0].sale.id, reason: 'Corrección' });
  const late = await recordQuickSale(businessId, request);
  expect(late.sale.id).toEqual(pair[0].sale.id);
  expect(late.sale.voidedAt).toBeTruthy();
  expect((await getQuickSaleWorkspaceData(businessId)).todaySummary.count).toBe(1);
});

it('el identificador de un cobro pertenece al negocio que lo registra', async () => {
  const a = await shop();
  const b = await shop();
  const clientSaleId = randomUUID();
  for (const { businessId, product } of [a, b]) {
    const result = await recordQuickSale(businessId, { clientSaleId, items: [{ productId: product.id, quantity: 1 }] });
    expect(result.replayed).toBe(false);
    expect(result.sale.businessId).toBe(businessId);
  }
});

it('un pedido y una venta conservan el costo que tenían, y los informes excluyen ventas anuladas o de otro periodo', async () => {
  const { businessId, slug, product } = await shop();
  const another = await createProduct(businessId, { categoryId: product.categoryId, name: 'Cinta', priceCop: 2000 });
  const items = [{ productId: product.id, quantity: 1 }, { productId: another.id, quantity: 1 }];
  const first = await recordQuickSale(businessId, { items });
  await coverage(businessId, 1);
  const order = await createPublicPendingOrder({ businessSlug: slug, clientOrderId: randomUUID(),
    customerName: 'Ana Torres', items, paymentMethod: 'cash' });
  await updateProductCosting(businessId, { productId: product.id, priceCop: 10000, costCop: 0, zeroCostConfirmed: true });
  await updateProduct(businessId, { productId: another.id, categoryId: another.categoryId, name: another.name, priceCop: 2000, costCop: 500 });
  expect((await listProductsWithCostingSummary(businessId)).summary.missingCostCount).toBe(0);
  const current = await recordQuickSale(businessId, { items });
  expect(current.items.find(i => i.productId === product.id)?.zeroCostConfirmed).toBe(true);
  expect(current.sale.grossProfitCop).toBe(11500);
  const confirmed = await confirmPendingOrderOneTap(businessId, { orderId: await getOrderIdByCode(businessId, order.order.orderCode) });
  await coverage(businessId, 2);
  await voidSale(businessId, { saleId: first.sale.id, reason: 'Corrección' });
  await coverage(businessId, 1);
  await voidSale(businessId, { saleId: confirmed.sale.id, reason: 'Corrección' });
  await updateProductCosting(businessId, { productId: product.id, priceCop: 10000, costCop: 0, zeroCostConfirmed: false });
  await recordQuickSale(businessId, { items, soldAt: new Date('2020-03-01T15:00:00Z') });
  await coverage(businessId, 0);
  expect((await getBusinessStatistics(businessId, { period: 'custom', fromYmd: '2020-03-01', toYmd: '2020-03-01' })).overview.missingCostSalesCount).toBe(1);
  expect((await getFinanceLedger(businessId, { period: 'custom', fromYmd: '2020-03-01', toYmd: '2020-03-01' })).totals.missingCostSalesCount).toBe(1);
});


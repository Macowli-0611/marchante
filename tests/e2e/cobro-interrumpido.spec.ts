import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

async function createShop(page: Page, baseURL: string) {
  const slug = 'mostrador-' + randomUUID().slice(0, 8);
  const api = page.request;
  const headers = { Origin: new URL(baseURL).origin };
  const registered = await api.post('/api/auth/register', { headers, data: {
    ownerName: 'Ana Torres', businessName: 'Mostrador de prueba', slug,
    email: slug + '@example.invalid', password: randomUUID(), whatsappPhone: '3000000000',
  } });
  expect(registered.ok()).toBe(true);
  const { categories } = await (await api.get('/api/panel/categories')).json();
  const added = await api.post('/api/panel/products', { headers, data: {
    name: 'Bolsa de tela', categoryId: categories[0].id, priceCop: 10000,
  } });
  expect(added.ok()).toBe(true);
  const { product } = await added.json();
  return { slug, product, headers };
}

test('recuperar el comprobante tras perder la respuesta y conservar una venta al cancelar su anulación', async ({ page, baseURL }) => {
  await createShop(page, baseURL!);
  const api = page.request;

  await page.goto('/panel/vender');
  await page.getByRole('button', { name: /Bolsa de tela/ }).click();
  await expect(page.locator('#tiquete')).toContainText('sin costo confirmado');
  let saleCode = '';
  await page.route('**/api/panel/sales', async route => {
    if (route.request().method() !== 'POST' || saleCode) return route.continue();
    const saved = await route.fetch();
    expect(saved.status()).toBe(201);
    saleCode = (await saved.json()).sale.saleCode;
    await route.abort('connectionreset');
  });
  await page.getByRole('button', { name: /Vendí esto/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Se perdió la conexión' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Comprobar cobro' }).click();
  await expect(page.getByRole('status')).toContainText(saleCode);
  const workspace = async () => (await api.get('/api/panel/sales')).json();
  expect((await workspace()).todaySummary).toEqual({ count: 1, totalSold: 10000 });

  const trigger = page.getByRole('button', { name: 'Anular venta #' + saleCode });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('10.000');
  await expect(dialog.getByRole('button', { name: 'Conservar venta' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect((await workspace()).todaySummary.count).toBe(1);
  await trigger.click();
  await dialog.getByRole('button', { name: 'Conservar venta' }).click();
  expect((await workspace()).todaySummary.count).toBe(1);
  await trigger.click();
  await dialog.getByRole('button', { name: 'Sí, anular venta' }).click();
  await expect(trigger).toHaveCount(0);
  expect((await workspace()).todaySummary).toEqual({ count: 0, totalSold: 0 });
});


test('conservar o anular pedidos y movimientos, y recuperar una venta con costo cero confirmado', async ({ page, baseURL }) => {
  const { slug, product, headers } = await createShop(page, baseURL!);
  const api = page.request;
  const ledger = async () => (await api.get('/api/panel/finance?period=today')).json();
  const workspace = async () => (await api.get('/api/panel/sales')).json();
  const dialog = page.getByRole('dialog');

  await test.step('Conservar y luego descartar un pedido sin sumar una venta', async () => {
    const result = await api.post('/api/public/orders', { headers, data: {
      businessSlug: slug, clientOrderId: randomUUID(), customerName: 'Luz Torres',
      items: [{ productId: product.id, quantity: 2 }],
    } });
    expect(result.ok()).toBe(true);
    const { order } = await result.json();
    await page.goto('/panel/vender?vista=pedidos');
    const discard = page.getByRole('button', { name: 'Descartar pedido #' + order.orderCode });
    await discard.click();
    await expect(dialog).toContainText('20.000');
    await dialog.getByRole('button', { name: 'Conservar pedido' }).click();
    await expect(discard).toBeVisible();
    await discard.click();
    await dialog.getByRole('button', { name: 'Sí, descartar pedido' }).click();
    await expect(discard).toHaveCount(0);
    expect((await workspace()).todaySummary.count).toBe(0);
  });

  for (const [kind, label] of [['EXPENSE', 'gasto'], ['EXTRA_INCOME', 'ingreso']]) {
    await test.step('Conservar y luego anular un ' + label, async () => {
      const before = await ledger();
      const creation = await api.post('/api/panel/finance', { headers, data: {
        kind, description: 'Ejemplo de ' + label, amountCop: 3500,
        ...(kind === 'EXPENSE' ? { categoryId: before.categories[0].id } : {}),
      } });
      expect(creation.ok()).toBe(true);
      const { movement } = await creation.json();
      const saved = await ledger();
      const entry = saved.entries.find((row: { id: string }) => row.id === movement.id);
      await page.goto('/panel/movimientos');
      const cancel = page.getByRole('button', { name: 'Anular movimiento ' + entry.title });
      await cancel.click();
      await expect(dialog).toContainText('3.500');
      await dialog.getByRole('button', { name: 'Conservar movimiento' }).click();
      expect((await ledger()).totals.netCashBalanceCop).toBe(saved.totals.netCashBalanceCop);
      await cancel.click();
      await dialog.getByRole('button', { name: 'Sí, anular ' + label }).click();
      await expect(cancel).toHaveCount(0);
      expect((await ledger()).totals.netCashBalanceCop).toBe(before.totals.netCashBalanceCop);
    });
  }

  await page.goto('/panel/costos');
  await page.getByRole('checkbox', { name: 'Confirmo que el costo es $0' }).check();
  await page.getByRole('button', { name: 'Guardar costos de Bolsa de tela' }).click();
  await expect(page.getByText(/Costos de "Bolsa de tela" guardados/)).toBeVisible();
  await page.goto('/panel/vender');
  await page.getByRole('button', { name: /Bolsa de tela/ }).click();
  await expect(page.locator('#tiquete')).toContainText('Ganancia estimada en esta venta');
  let offline = true;
  await page.route('**/api/panel/sales', async route => {
    if (offline && route.request().method() === 'POST') {
      offline = false;
      return route.abort('internetdisconnected');
    }
    return route.continue();
  });
  await page.getByRole('button', { name: /Vendí esto/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Se perdió la conexión' })).toBeVisible();
  expect((await workspace()).todaySummary.count).toBe(0);
  await page.reload();
  await page.getByRole('button', { name: 'Comprobar cobro' }).click();
  await expect(page.getByRole('status')).toContainText('Margen bruto estimado');
  expect((await ledger()).totals.missingCostSalesCount).toBe(0);
  expect((await workspace()).todaySummary).toEqual({ count: 1, totalSold: 10000 });
});

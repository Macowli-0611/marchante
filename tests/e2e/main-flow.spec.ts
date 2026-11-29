import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

async function fitsScreen(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  }), { message: 'La página debe caber sin desplazamiento horizontal' }).toBeLessThanOrEqual(1);
}

test.describe('Flujo E2E Principal de Marchante', () => {
  test('Crear cuenta/producto → Pedido en catálogo público → Confirmar venta en 1 toque → Ver en resumen y estadísticas', async ({
    page, browser, baseURL, viewport, isMobile, hasTouch, userAgent,
  }) => {
    const uniqueSuffix = randomUUID().slice(0, 8);
    const slug = `arepas-e2e-${uniqueSuffix}`;
    const email = `e2e-${uniqueSuffix}@marchante.co`;

    // 1. Registro de un nuevo emprendedor
    await page.goto('/registro');
    await page.fill('#ownerName', 'Doña Marina E2E');
    await page.fill('#businessName', `Arepas Marina ${uniqueSuffix}`);
    await page.fill('#slug', slug);
    await page.fill('#whatsappPhone', '3157778899');
    await page.fill('#email', email);
    await page.fill('#password', 'clave-segura-2026');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/panel/);
    await expect(page.locator('h1')).toContainText('Marina');

    // 2. Ir al Catálogo y crear un producto nuevo con precio y costo en COP
    await page.getByRole('navigation').getByRole('link', { name: 'Productos', exact: true }).click();
    await fitsScreen(page);
    await page.click('button:has-text("Nuevo producto")');
    await page.fill('#prod-name', 'Arepa de Queso Campesino E2E');
    await page.fill('#prod-price', '10000');
    await page.fill('#prod-cost', '4000');
    await page.fill('#prod-desc', 'Asada al carbón con mantequilla y queso doble crema.');
    await page.click('button:has-text("Publicar en mi catálogo")');

    await expect(page.locator('text=Arepa de Queso Campesino E2E').first()).toBeVisible();

    // 3. Abrir el Catálogo Público (/[slug]), armar carrito y crear pedido PENDIENTE antes de WhatsApp
    const buyer = await browser.newPage({ baseURL, viewport, isMobile, hasTouch, userAgent });
    await buyer.context().route('https://wa.me/**', route => route.fulfill({ status: 200, body: 'WhatsApp de prueba' }));
    await buyer.goto(`/${slug}`);
    await expect(buyer.locator('h1')).toContainText(`Arepas Marina ${uniqueSuffix}`);
    await fitsScreen(buyer);
    await buyer.getByRole('button', { name: 'Pedir', exact: true }).click();
    const dialog = buyer.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cerrar detalle' })).toBeFocused();
    await buyer.keyboard.press('Shift+Tab');
    // Los controles que quedan detrás del diálogo no deben recibir el foco.
    expect(await buyer.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement?.closest('dialog')))).toBe(true);

    // Aumentar cantidad a 2 unidades ($ 20.000 total)
    await buyer.click('button[aria-label="Aumentar cantidad"]');
    await buyer.click('button:has-text("Agregar al pedido")');

    // Abrir carrito y completar checkout
    await buyer.click('button:has-text("Ver mi pedido y enviar por WhatsApp")');
    await buyer.fill('#cust-name', 'Carlos Comprador E2E');
    await buyer.fill('#cust-phone', '3101239876');
    await fitsScreen(buyer);
    if (isMobile && viewport) {
      await buyer.setViewportSize({ width: viewport.width, height: 338 });
      await expect(buyer.getByLabel('Tu celular / WhatsApp')).toBeInViewport();
    }
    await buyer.click('button:has-text("Enviar pedido por WhatsApp")');

    // Verificar que el pedido quedó registrado como pendiente (#M-101) y armó el mensaje de WhatsApp
    await expect(buyer.locator('text=Pedido #M-101 registrado')).toBeVisible();
    await expect(buyer.locator('pre')).toContainText('Arepa de Queso Campesino E2E × 2');
    await expect(buyer.locator('pre')).toContainText('$ 20.000');
    await expect(buyer.getByRole('link', { name: /Abrir WhatsApp/ })).toHaveAttribute('href', /wa\.me/);
    await buyer.close();

    const workspace = async () => (await page.request.get('/api/panel/sales')).json();
    const pending = await workspace();
    expect(pending.todaySummary).toEqual({ count: 0, totalSold: 0 });
    expect(pending.pendingOrders).toHaveLength(1);

    // 4. Volver al panel (/panel/vender) y confirmar el pedido pendiente con UN SOLO TOQUE
    await page.getByRole('navigation').getByRole('link', { name: 'Vender', exact: true }).click();
    await page.getByRole('button', { name: /Pedidos pendientes/ }).click();
    await expect(page.locator('text=#M-101').first()).toBeVisible();
    await expect(page.locator('text=Carlos Comprador E2E').first()).toBeVisible();
    await fitsScreen(page);
    await page.click('button:has-text("Confirmar venta")');

    await expect(page.locator('text=confirmado como venta #V-101').first()).toBeVisible();

    const paid = await workspace();
    expect(paid.pendingOrders).toHaveLength(0);
    expect(paid.todaySummary).toEqual({ count: 1, totalSold: 20000 });
    expect(paid.todaySales[0]).toMatchObject({
      source: 'CATALOG_ORDER', saleCode: 'V-101', totalCostCop: 8000, grossProfitCop: 12000, paymentMethod: 'cash',
    });
    const ledger = await (await page.request.get('/api/panel/finance?period=today')).json();
    expect(ledger.totals).toMatchObject({ salesCount: 1, salesIncomeCop: 20000, netProfitAfterExpensesCop: 12000 });

    // 5. Verificar en el Resumen Diario (/panel)
    await page.getByRole('navigation').getByRole('link', { name: 'Hoy', exact: true }).click();
    await expect(page).toHaveURL(/\/panel$/);
    await fitsScreen(page);
    await expect(page.locator('text=$ 20.000').first()).toBeVisible();
    await expect(page.locator('text=Arepa de Queso Campesino E2E').first()).toBeVisible();

    // 6. Verificar en Estadísticas y Gráficas (/panel/estadisticas)
    const accountsLink = page.getByRole('navigation').getByRole('link', { name: isMobile ? 'Cuentas' : 'Gastos e ingresos', exact: true });
    await accountsLink.click();
    await expect(page.getByText('Ingresos por ventas (1)')).toBeVisible();
    await expect(page.getByText(/Venta #?V-101/i).first()).toBeVisible();
    await fitsScreen(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Resultados', exact: true }).click();
    await expect(page.locator('text=$ 20.000').first()).toBeVisible();
    await expect(page.locator('text=Arepa de Queso Campesino E2E').first()).toBeVisible();
    await expect(page.locator('text=Carlos Comprador E2E').first()).toBeVisible();
    await fitsScreen(page);
    if (isMobile) {
      await page.getByRole('button', { name: 'Abrir más opciones' }).click();
      await page.getByRole('dialog').getByRole('link', { name: 'Clientes' }).click();
    } else {
      await page.getByRole('navigation').getByRole('link', { name: 'Clientes', exact: true }).click();
    }
    await page.getByRole('searchbox', { name: 'Buscar cliente' }).fill('Carlos');
    await page.getByRole('button', { name: 'Ver historial de Carlos Comprador E2E' }).click();
    await expect(page.getByRole('dialog')).toContainText('#V-101');
    await expect(page.getByRole('dialog')).toContainText('1 compra(s)');
    await page.getByRole('button', { name: 'Cerrar historial' }).click();
    await fitsScreen(page);
  });
});

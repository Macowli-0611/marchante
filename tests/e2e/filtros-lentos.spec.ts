import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

async function seed(page: Page, baseURL: string) {
  const slug = 'filtros-' + randomUUID().slice(0, 8);
  const create = async (path: string, data: object) => {
    const res = await page.request.post(path, { data, headers: { Origin: new URL(baseURL).origin } });
    expect(res.ok(), path).toBeTruthy();
    return res.json();
  };
  await create('/api/auth/register', { ownerName: 'Ana Rojas', businessName: 'Taller de filtros', slug,
    email: slug + '@example.invalid', password: randomUUID(), whatsappPhone: '3000000000' });
  const { categories } = await (await page.request.get('/api/panel/categories')).json();
  const { category } = await create('/api/panel/categories', { name: 'Accesorios' });
  categories.push(category);
  for (const [index, name] of ['Azul', 'Verde'].entries()) {
    await create('/api/panel/products', { name: 'Bolsa ' + name, categoryId: categories[index].id, priceCop: 10000, isSoldOut: index === 1 });
    await create('/api/panel/customers', { name: 'Cliente ' + name });
  }
  return categories;
}

for (const kind of ['productos', 'clientes'] as const) {
  test(kind + ' conserva el filtro vigente al llegar una respuesta antigua y al reintentar', async ({ page, baseURL }) => {
    const categories = await seed(page, baseURL!);
    const products = kind === 'productos';
    const route = products ? '/panel/catalogo' : '/panel/clientes';
    const path = products ? '/api/panel/products' : '/api/panel/customers';
    const label = products ? 'Buscar producto' : 'Buscar cliente';
    const prefix = products ? 'Bolsa ' : 'Cliente ';
    const query = page.getByRole('searchbox', { name: label });
    let releaseClear!: () => void;
    const clearGate = new Promise<void>(resolve => { releaseClear = resolve; });
    let clearStarted!: () => void;
    const beforeClear = new Promise<void>(resolve => { clearStarted = resolve; });
    let clearDone!: () => void;
    const afterClear = new Promise<void>(resolve => { clearDone = resolve; });
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let oldReady!: () => void;
    const waiting = new Promise<void>(resolve => { oldReady = resolve; });
    let oldDone!: () => void;
    const done = new Promise<void>(resolve => { oldDone = resolve; });
    let failNext = true;
    await page.route('**' + path + '?**', async request => {
      const params = new URL(request.request().url()).searchParams;
      if (params.get('search') === 'Azul') {
        const response = await request.fetch();
        oldReady();
        await gate;
        try { await request.fulfill({ response }); } finally { oldDone(); }
      } else if (params.get('search') === 'Ver') {
        const response = await request.fetch();
        clearStarted();
        await clearGate;
        try { await request.fulfill({ response }); } finally { clearDone(); }
      } else if (params.get('search') === 'Nada' && failNext) {
        failNext = false;
        await request.abort();
      } else await request.continue();
    });
    await page.goto(route);
    await query.fill('Azul');
    await waiting;
    await query.fill('Verde');
    await expect(page.getByRole('heading', { name: prefix + 'Verde' })).toBeVisible();
    await expect(page.getByRole('heading', { name: prefix + 'Azul' })).toHaveCount(0);
    release();
    await done;
    // Navegación al siguiente cuadro para permitir que React procese el resultado anterior.
    await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    await expect(page.getByRole('heading', { name: prefix + 'Verde' })).toBeVisible();
    await query.fill('Ver');
    await beforeClear;
    await query.fill('');
    if (products) {
      await page.getByRole('button', { name: 'Agotados' }).click();
      await page.getByLabel('Filtrar por categoría').selectOption(categories[1].id);
    } else await page.getByRole('button', { name: 'A–Z' }).click();
    await expect(page.getByRole('heading', { name: prefix + 'Verde' })).toBeVisible();
    if (products) await expect(page.getByRole('heading', { name: prefix + 'Azul' })).toHaveCount(0);
    else await expect(page.getByRole('heading', { name: prefix + 'Azul' })).toBeVisible();
    releaseClear();
    await afterClear;
    await expect(query).toHaveValue('');
    await expect(page.getByRole('heading', { name: prefix + 'Verde' })).toBeVisible();
    if (!products) await expect(page.getByRole('heading', { name: prefix + 'Azul' })).toBeVisible();
    await query.fill('Nada');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(page.getByRole('heading', { name: prefix + 'Verde' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText(products ? 'No encontramos productos con estos filtros' : 'No encontramos clientes con esa búsqueda')).toBeVisible();
  });
}

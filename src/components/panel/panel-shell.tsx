'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, Calculator, ExternalLink, LogOut, MoreHorizontal, Package, Palette, Store, Sun, Users, Wallet, X, Zap } from 'lucide-react';
import { MarchanteLogo } from '@/components/ui/marchante-logo';

export interface PanelShellBusinessInfo {
  id: string;
  name: string;
  ownerName: string;
  slug: string;
  category: string;
  bogotaDateLabel: string;
}

const today = { href: '/panel', label: 'Hoy', icon: Sun };
const sell = { href: '/panel/vender', label: 'Vender', icon: Zap };
const products = { href: '/panel/catalogo', label: 'Productos', icon: Package };
const productPages = [products, { href: '/panel/costos', label: 'Costos y márgenes', icon: Calculator }];
const moneyPages = [
  { href: '/panel/movimientos', label: 'Gastos e ingresos', icon: Wallet },
  { href: '/panel/estadisticas', label: 'Resultados', icon: BarChart3 },
];
const businessPages = [
  { href: '/panel/clientes', label: 'Clientes', icon: Users },
  { href: '/panel/diseno', label: 'Diseño de la vitrina', icon: Palette },
  { href: '/panel/perfil', label: 'Datos del negocio', icon: Store },
];
const groups = [
  { title: 'Mostrador', pages: [today, sell] },
  { title: 'Catálogo', pages: productPages },
  { title: 'Cuentas', pages: moneyPages },
  { title: 'Mi negocio', pages: businessPages },
];

export function PanelShell({ business, children }: { business: PanelShellBusinessInfo; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const menu = useRef<HTMLDialogElement>(null);
  const inProducts = productPages.some((item) => item.href === pathname);
  const inMoney = moneyPages.some((item) => item.href === pathname);
  const inMore = businessPages.some((item) => item.href === pathname);
  const section = inProducts ? groups[1] : inMoney ? groups[2] : null;
  const shortcuts = [
    { ...today, active: pathname === today.href },
    { ...products, active: inProducts },
    { ...sell, active: pathname === sell.href },
    { ...moneyPages[0], label: 'Cuentas', active: inMoney },
  ];

  useEffect(() => { menu.current?.close(); }, [pathname]);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 64rem)');
    function closeOnDesktop() { if (wide.matches) menu.current?.close(); }
    wide.addEventListener('change', closeOnDesktop);
    return () => wide.removeEventListener('change', closeOnDesktop);
  }, []);

  async function logout() {
    const result = await fetch('/api/auth/logout', { method: 'POST' });
    if (result.ok) {
      menu.current?.close();
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-canvas">
      <a href="#panel-main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-3 focus:z-50 focus:bg-paper focus:p-3">Saltar al contenido principal</a>
      <div className="h-1.5 toldo-stripe sticky top-0 z-30" />
      <header className="sticky top-1.5 z-30 border-b border-line bg-paper/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/panel" aria-label="Marchante, ir a Hoy" className="hidden sm:flex"><MarchanteLogo size="sm" /></Link>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-ink truncate">{business.name}</p>
              <p className="text-xs text-ink-muted truncate">{business.ownerName} · {business.bogotaDateLabel}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link href={`/${business.slug}`} target="_blank" rel="noreferrer" className="min-h-11 px-3 inline-flex items-center gap-2 rounded-xl border border-line text-sm font-semibold hover:bg-subtle">
              <ExternalLink aria-hidden="true" className="h-4 w-4 text-brand" /> Ver vitrina
            </Link>
            <button type="button" onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión" className="hidden lg:grid size-11 place-items-center rounded-xl text-ink-muted hover:bg-subtle"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-7xl flex-1 grid lg:grid-cols-[220px_minmax(0,1fr)] gap-6 px-4 pt-5 pb-28 lg:pb-12">
        <aside className="hidden lg:block">
          <nav aria-label="Menú principal del negocio" className="card-boleto sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto p-3 space-y-4">
            {groups.map((group) => (
              <div key={group.title}>
                <p className="px-3 mb-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">{group.title}</p>
                {group.pages.map(({ href, label, icon: Icon }) => (
                  <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
                    className={`min-h-11 px-3 flex items-center gap-3 rounded-xl text-sm font-semibold ${pathname === href ? 'bg-brand-soft text-brand-strong' : 'text-ink-soft hover:bg-subtle'}`}>
                    <Icon aria-hidden="true" className="h-4 w-4" />{label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <main id="panel-main-content" tabIndex={-1} className="min-w-0">
          {section && (
            <nav aria-label={section.title} className="lg:hidden mb-4 flex gap-1 rounded-xl border border-line bg-paper p-1">
              {section.pages.map(({ href, label }) => (
                <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
                  className={`flex-1 min-h-11 inline-flex items-center justify-center rounded-lg text-sm font-semibold ${pathname === href ? 'bg-ink text-paper' : 'text-ink-muted hover:bg-subtle'}`}>{label}</Link>
              ))}
            </nav>
          )}
          {children}
        </main>
      </div>
      <nav aria-label="Navegación rápida móvil" className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-paper px-1 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1 py-1">
          {shortcuts.map(({ href, label, icon: Icon, active }) => (
            <Link key={href} href={href} aria-current={active ? (pathname === href ? 'page' : 'location') : undefined}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold ${active ? 'bg-brand-soft text-brand-strong' : 'text-ink-muted hover:bg-subtle'}`}>
              <Icon aria-hidden="true" className="size-5" />{label}
            </Link>
          ))}
          <button type="button" aria-haspopup="dialog" aria-controls="more-menu" aria-current={inMore ? 'location' : undefined} aria-label="Abrir más opciones" onClick={() => menu.current?.showModal()}
            className={`min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold ${inMore ? 'bg-brand-soft text-brand-strong' : 'text-ink-muted hover:bg-subtle'}`}>
            <MoreHorizontal aria-hidden="true" className="size-5" />Más
          </button>
        </div>
      </nav>
      <dialog ref={menu} id="more-menu" aria-labelledby="more-title" onClick={(event) => { if (event.target === event.currentTarget) menu.current?.close(); }}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto w-full max-w-md max-h-[85dvh] rounded-t-3xl bg-paper text-ink backdrop:bg-ink/45">
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between mb-3">
            <h2 id="more-title" className="font-display text-xl font-bold">Mi negocio</h2>
            <button type="button" aria-label="Cerrar menú" onClick={() => menu.current?.close()} className="grid size-11 place-items-center rounded-xl hover:bg-subtle"><X className="size-5" /></button>
          </div>
          {businessPages.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => menu.current?.close()} aria-current={pathname === href ? 'page' : undefined}
              className="flex min-h-12 items-center gap-3 border-t border-line text-sm font-semibold hover:bg-subtle">
              <Icon aria-hidden="true" className="size-4 text-brand" />{label}
            </Link>
          ))}
          <button type="button" onClick={logout} className="flex min-h-12 items-center gap-3 text-sm font-semibold text-ink-muted"><LogOut className="size-4" />Cerrar sesión</button>
        </div>
      </dialog>
    </div>
  );
}

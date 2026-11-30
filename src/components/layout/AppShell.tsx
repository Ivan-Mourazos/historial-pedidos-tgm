"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const NAV = [
  [
    { href: "/", label: "Buscador" },
    { href: "/historico", label: "Histórico" },
    { href: "/pendientes", label: "Pendientes RPS" },
  ],
  [
    { href: "/clientes", label: "Clientes" },
    { href: "/tecnicos", label: "Técnicos" },
  ],
];

const HEADER_PILL =
  "inline-flex h-9 shrink-0 items-center justify-center rounded-full border text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-text";
const HEADER_SURFACE =
  "border-app-border bg-surface text-app-text dark:border-(--border-strong) dark:bg-surface-2";

function SunIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="2" x2="12" y2="4" />
      <line x1="12" y1="20" x2="12" y2="22" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="2" y1="12" x2="4" y2="12" />
      <line x1="20" y1="12" x2="22" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19V5" />
      <path d="M5 12l7-7 7 7" />
    </svg>
  );
}

type Pildora = { x: number; y: number; w: number; h: number; lista: boolean };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [showBackTop, setShowBackTop] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const [pildora, setPildora] = useState<Pildora | null>(null);

  // La pestaña actual se desliza de una a otra, como en CoordinaOT: se mide la
  // pestaña con aria-current y una sola píldora, debajo de todas, viaja hasta
  // ella. La primera vez se coloca sin animar; a partir de ahí, se desliza.
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    let frame = 0;
    const colocar = () => {
      const elegida = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!elegida || !elegida.offsetWidth) {
        setPildora(null);
        return;
      }
      const a = elegida.getBoundingClientRect();
      const c = nav.getBoundingClientRect();
      const x = a.left - c.left;
      const y = a.top - c.top;
      setPildora((antes) => ({ x, y, w: a.width, h: a.height, lista: antes !== null }));
    };
    const pedir = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(colocar);
    };
    colocar();
    const tamano = new ResizeObserver(pedir);
    tamano.observe(nav);
    document.fonts?.ready.then(pedir).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      tamano.disconnect();
    };
  }, [pathname]);

  useEffect(() => {
    function handleScroll() {
      setShowBackTop(window.scrollY > 360);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  function toggleDark() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }

  function scrollToTop() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-app-bg">
      <a href="#contenido-principal" className="sr-only z-[100] rounded bg-surface px-3 py-2 text-app-text focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Saltar al contenido
      </a>
      <header className="sticky top-0 z-30 bg-app-bg">
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-2 min-[54rem]:grid-cols-[auto_1fr_auto]">
          {/* Logo */}
          <div
            aria-label="TGM Pedidos"
            className="col-start-1 row-start-1 h-9 w-[140px] bg-[url('/tgm-pedidos-claro.PNG')] bg-contain bg-left bg-no-repeat dark:bg-[url('/rgm-pedidos-oscuro.PNG')]"
            role="img"
          />

          <nav ref={navRef} aria-label="Principal" className="relative isolate col-span-2 col-start-1 row-start-2 flex flex-wrap items-center gap-y-1 min-[54rem]:col-span-1 min-[54rem]:col-start-2 min-[54rem]:row-start-1">
            {pildora && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute left-0 top-0 -z-10 rounded-full border ${HEADER_SURFACE} ${
                  pildora.lista
                    ? "transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
                    : ""
                }`}
                style={{
                  transform: `translate(${pildora.x}px, ${pildora.y}px)`,
                  width: pildora.w,
                  height: pildora.h,
                }}
              />
            )}
            {NAV.map((group) => (
              <ul key={group[0].href} className="flex flex-wrap items-center gap-1 sm:[&+ul]:ml-3 sm:[&+ul]:before:mr-2 sm:[&+ul]:before:h-3 sm:[&+ul]:before:w-px sm:[&+ul]:before:bg-(--border-strong)">
                {group.map((item) => {
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`${HEADER_PILL} px-2 font-medium sm:px-3 ${
                          active
                            ? pildora
                              ? "border-transparent text-app-text"
                              : HEADER_SURFACE
                            : "border-transparent text-app-muted hover:bg-surface-2 hover:text-app-text"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ))}
          </nav>

          <div className="col-start-2 row-start-1 flex items-center gap-2 min-[54rem]:col-start-3">
            <Link
              href="/nuevo"
              aria-current={pathname.startsWith("/nuevo") ? "page" : undefined}
              className={`${HEADER_PILL} ${HEADER_SURFACE} w-9 gap-1.5 font-semibold hover:border-(--border-strong) aria-[current=page]:underline aria-[current=page]:underline-offset-3 sm:w-auto sm:px-3 dark:hover:border-app-muted`}
            >
              <PlusIcon />
              <span className="sr-only sm:not-sr-only">Nuevo pedido</span>
            </Link>

            <button
              type="button"
              onClick={toggleDark}
              aria-label="Cambiar tema claro u oscuro"
              className={`${HEADER_PILL} ${HEADER_SURFACE} w-9 hover:border-(--border-strong) dark:hover:border-app-muted`}
            >
              <span className="dark:hidden"><MoonIcon /></span>
              <span className="hidden dark:inline"><SunIcon /></span>
            </button>
          </div>
        </div>
      </header>

      <main id="contenido-principal" className="relative z-[1] mx-auto w-full max-w-6xl flex-1 px-4 py-4">
        {children}
      </main>

      {showBackTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Volver arriba"
          title="Volver arriba"
          className="fixed bottom-5 right-5 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full border border-orange-200 bg-white text-orange-700 shadow-lg shadow-slate-900/10 transition-[background-color,border-color,color,transform] hover:-translate-y-0.5 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-800 focus-visible:ring-2 focus-visible:ring-orange-400/40 dark:border-orange-400/25 dark:bg-slate-900 dark:text-orange-200 dark:shadow-black/40 dark:hover:border-orange-400/40 dark:hover:bg-orange-400/10 dark:hover:text-orange-100"
        >
          <ArrowUpIcon />
        </button>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Bell,
  Users,
  CalendarDays,
  DollarSign,
  MessageSquare,
  LogOut,
  Package,
  List,
  Globe,
  Store,
  Star,
  X,
} from "lucide-react";

const links = [
  { href: "/", label: "Início", icon: LayoutDashboard },
  { href: "/pendencias", label: "Pendências", icon: Bell },
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/clientes", label: "Clientes", icon: Users },
  { href: "/financeiro", label: "Financeiro", icon: DollarSign },
  { href: "/mensagens", label: "Mensagens", icon: MessageSquare },
  { href: "/servicos", label: "Serviços", icon: Package },
  { href: "/conteudo-vitrine", label: "Vitrine", icon: Store },
  { href: "/avaliacoes", label: "Avaliações", icon: Star },
];

/** No celular, a barra de baixo mostra só as quatro telas do dia a dia; o resto fica em "Mais". */
const MOBILE_MAIN_HREFS = ["/", "/agenda", "/clientes", "/financeiro"];
const mobileMain = MOBILE_MAIN_HREFS.flatMap((href) => links.filter((l) => l.href === href));
/** Pendências fica fora de "Mais": no celular o caminho é o sino da Início. */
const mobileMore = links.filter((l) => !MOBILE_MAIN_HREFS.includes(l.href) && l.href !== "/pendencias");

/** Item da barra lateral: pílula com rótulo no computador, círculo de 44px só com o ícone no tablet. */
const railItem =
  "flex min-h-11 items-center gap-3 rounded-full text-[15px] max-lg:w-11 max-lg:justify-center lg:w-full lg:px-4";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Bolinha com o número de pendências. Quem anuncia ao leitor de tela é o aria-label do link. */
function CountBadge({ count, className }: { count: number; className: string }) {
  return (
    <span
      aria-hidden
      className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-none text-white ${className}`}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Número de pendências da agenda, buscado de novo a cada troca de tela. Falha vira 0. */
function usePendenciasCount(pathname: string) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (pathname === "/login" || pathname.startsWith("/vitrine")) return;
    let ignore = false;
    async function load() {
      let next = 0;
      try {
        const res = await fetch("/api/pendencias/contagem", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (typeof data?.count === "number") next = data.count;
        }
      } catch {
        // Sem rede ou resposta inválida: some a bolinha.
      }
      if (!ignore) setCount(next);
    }
    load();
    return () => {
      ignore = true;
    };
  }, [pathname]);

  return count;
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const count = usePendenciasCount(pathname);
  const [moreOpen, setMoreOpen] = useState(false);
  // Destaque imediato no toque: vale até a tela trocar (aí o pathname assume).
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const pendingHref = tapped && tapped.from === pathname ? tapped.href : null;

  if (pathname === "/login" || pathname.startsWith("/vitrine")) return null;

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const moreActive = pendingHref
    ? mobileMore.some((l) => l.href === pendingHref)
    : mobileMore.some((l) => isActive(pathname, l.href));

  return (
    <>
      {/* Computador: barra lateral clara, com a assinatura no topo. Fica parada enquanto a página rola.
          No tablet (md até lg) vira uma faixa só de ícones, para sobrar espaço ao conteúdo. */}
      <aside className="sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col border-r border-gray-200 bg-white py-6 md:flex lg:w-60">
        <div className="mb-8 hidden px-6 lg:block">
          <p className="font-display text-[23px] leading-none text-gray-900">Humberto Bove</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="h-px w-8 bg-amber-500" />
            <span className="font-display text-[10px] font-medium uppercase tracking-[0.24em] text-gray-500">Massoterapeuta</span>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3 max-lg:items-center">
          {links.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            const showCount = href === "/pendencias" && count > 0;
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-label={showCount ? `${count} pendências` : undefined}
                aria-current={active ? "page" : undefined}
                className={`${railItem} relative transition-colors ${
                  active
                    ? "bg-violet-600 font-medium text-white"
                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                }`}
              >
                <Icon size={18} strokeWidth={1.75} className="shrink-0" />
                <span className="max-lg:sr-only">{label}</span>
                {showCount && <CountBadge count={count} className="max-lg:absolute max-lg:-right-1 max-lg:-top-1 lg:ml-auto" />}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-col px-3 max-lg:items-center">
          <Link
            href="/vitrine"
            target="_blank"
            title="Ver vitrine"
            className={`${railItem} text-gray-600 hover:bg-gray-100`}
          >
            <Globe size={18} strokeWidth={1.75} className="shrink-0" />
            <span className="max-lg:sr-only">Ver vitrine</span>
          </Link>
          <button onClick={handleLogout} title="Sair" className={`${railItem} text-gray-500 hover:bg-gray-100`}>
            <LogOut size={18} strokeWidth={1.75} className="shrink-0" />
            <span className="max-lg:sr-only">Sair</span>
          </button>
        </div>
      </aside>

      {/* Celular: barra inferior com alvos de 56px */}
      <nav
        data-mobile-nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {mobileMain.map(({ href, label, icon: Icon }) => {
          const active = pendingHref ? pendingHref === href : isActive(pathname, href);
          const showCount = href === "/" && count > 0;
          return (
            <Link
              key={href}
              href={href}
              aria-label={showCount ? `${count} pendências` : undefined}
              onClick={() => {
                setMoreOpen(false);
                if (!isActive(pathname, href)) setTapped({ href, from: pathname });
              }}
              className={`flex h-16 touch-manipulation flex-col items-center justify-center gap-1 text-[11px] ${
                active ? "font-semibold text-violet-700" : "text-gray-500"
              }`}
            >
              <span className={`relative flex h-8 w-14 items-center justify-center rounded-full ${active ? "bg-violet-100" : ""}`}>
                <Icon size={22} strokeWidth={1.75} />
                {showCount && <CountBadge count={count} className="absolute -top-1 right-1" />}
              </span>
              {label}
            </Link>
          );
        })}
        <button
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          className={`flex h-16 touch-manipulation flex-col items-center justify-center gap-1 text-[11px] ${
            moreActive || moreOpen ? "font-semibold text-violet-700" : "text-gray-500"
          }`}
        >
          <span className={`flex h-8 w-14 items-center justify-center rounded-full ${moreActive || moreOpen ? "bg-violet-100" : ""}`}>
            <List size={22} strokeWidth={1.75} />
          </span>
          Mais
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-30 md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-gray-950/50" />
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-gray-50 px-5 pb-28 pt-3 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-300" />
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-2xl text-gray-900">Mais</p>
              <button
                onClick={() => setMoreOpen(false)}
                aria-label="Fechar"
                className="flex h-11 w-11 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              {mobileMore.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => {
                    setMoreOpen(false);
                    if (!isActive(pathname, href)) setTapped({ href, from: pathname });
                  }}
                  className="flex min-h-14 touch-manipulation items-center gap-3 border-b border-gray-200 px-4 text-base text-gray-800"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <Icon size={20} strokeWidth={1.75} />
                  </span>
                  {label}
                </Link>
              ))}
              <Link
                href="/vitrine"
                target="_blank"
                onClick={() => setMoreOpen(false)}
                className="flex min-h-14 items-center gap-3 border-b border-gray-200 px-4 text-base text-gray-800"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <Globe size={20} strokeWidth={1.75} />
                </span>
                Ver vitrine
              </Link>
              <button onClick={handleLogout} className="flex min-h-14 w-full items-center gap-3 px-4 text-base text-gray-500">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100">
                  <LogOut size={20} strokeWidth={1.75} />
                </span>
                Sair
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

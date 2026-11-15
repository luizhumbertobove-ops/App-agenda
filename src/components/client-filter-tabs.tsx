import Link from "next/link";

type Filtro = "todos" | "sumidos";

const BASE =
  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors";
const ATIVO = "border-violet-600 bg-violet-600 text-white";
const INATIVO = "border-gray-200 bg-white text-gray-700 hover:bg-gray-50";

function href(filtro: Filtro, q?: string): string {
  const params = new URLSearchParams();
  if (filtro === "sumidos") params.set("filtro", "sumidos");
  if (q) params.set("q", q);
  const qs = params.toString();
  return qs ? `/clientes?${qs}` : "/clientes";
}

export function ClientFilterTabs({
  filtro,
  sumidosCount,
  q,
}: {
  filtro: Filtro;
  sumidosCount: number;
  q?: string;
}) {
  return (
    <nav aria-label="Filtro de clientes" className="flex items-center gap-2">
      <Link
        href={href("todos", q)}
        aria-current={filtro === "todos" ? "page" : undefined}
        className={`${BASE} ${filtro === "todos" ? ATIVO : INATIVO}`}
      >
        Todos
      </Link>
      <Link
        href={href("sumidos", q)}
        aria-current={filtro === "sumidos" ? "page" : undefined}
        className={`${BASE} ${filtro === "sumidos" ? ATIVO : INATIVO}`}
      >
        Sumidos · {sumidosCount}
      </Link>
    </nav>
  );
}

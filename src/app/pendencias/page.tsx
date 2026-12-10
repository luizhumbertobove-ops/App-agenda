export const dynamic = "force-dynamic";

import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { pageShell } from "@/components/page-shell";
import { PushToggle } from "@/components/push-toggle";
import { formatDateBR, formatTimeBR } from "@/lib/date";
import {
  janelasDaTela,
  listSemBaixa,
  listSemConfirmacao,
  resumoCobrancas,
  type PendenciaAtendimento,
} from "@/lib/domain/pendencias";
import { formatCurrencyBR } from "@/lib/format";

const listClass = "mt-3 overflow-hidden rounded-xl border border-gray-200 bg-white";
const rowClass = "flex min-h-16 items-center justify-between gap-3 border-b border-gray-200 px-4 py-3 last:border-b-0";

function ddmm(date: Date): string {
  return formatDateBR(date).slice(0, 5);
}

function BlocoAtendimentos({
  titulo,
  subtitulo,
  itens,
}: {
  titulo: string;
  subtitulo: string;
  itens: PendenciaAtendimento[];
}) {
  if (itens.length === 0) return null;
  return (
    <section>
      <h2 className="text-[17px] font-semibold text-gray-900">
        {titulo} · {itens.length}
      </h2>
      <p className="text-sm text-gray-500">{subtitulo}</p>
      <ul className={listClass}>
        {itens.map((item) => (
          <li key={item.id} className="border-b border-gray-200 last:border-b-0">
            <Link
              href={`/agenda?date=${item.dateKey}`}
              className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50"
            >
              <span className="min-w-0 truncate text-gray-900">{item.nome}</span>
              <span className="shrink-0 text-sm tabular-nums text-gray-500">
                {ddmm(item.startTime)} às {formatTimeBR(item.startTime)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function PendenciasPage() {
  const now = new Date();
  const janelas = janelasDaTela(now);
  const [semBaixa, semConfirmacao, cobrancas] = await Promise.all([
    listSemBaixa(janelas.semBaixa, now),
    listSemConfirmacao(janelas.semConfirmacao, now),
    resumoCobrancas(),
  ]);
  const total = semBaixa.length + semConfirmacao.length;

  return (
    <div className={pageShell({ narrow: true })}>
      <header>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-amber-700">
          {total} {total === 1 ? "pendência" : "pendências"} na agenda
        </p>
        <h1 className="font-display text-3xl text-gray-900">Pendências</h1>
      </header>

      <div className="mt-6 flex flex-col gap-6">
        {total === 0 && (
          <EmptyState
            icon={<CircleCheck size={32} strokeWidth={1.75} className="mx-auto mb-3 text-green-700" aria-hidden />}
            title="Tudo em dia."
            subtitle="Nenhuma pendência na agenda."
          />
        )}

        <BlocoAtendimentos
          titulo="Sem baixa"
          subtitulo="Atendimentos que já passaram e não foram concluídos (últimos 30 dias)."
          itens={semBaixa}
        />
        <BlocoAtendimentos
          titulo="Sem confirmação"
          subtitulo="Hoje e amanhã, ainda sem confirmação do cliente."
          itens={semConfirmacao}
        />

        {cobrancas.count > 0 && (
          <section>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[17px] font-semibold text-gray-900">Cobranças em aberto · {cobrancas.count}</h2>
              <span className="shrink-0 font-display text-2xl text-amber-700">
                {formatCurrencyBR(cobrancas.total)}
              </span>
            </div>
            <p className="text-sm text-gray-500">Não entram no número de pendências.</p>
            <ul className={listClass}>
              {cobrancas.maisAntigas.map((c) => (
                <li key={c.id} className={rowClass}>
                  <span className="min-w-0 truncate text-gray-900">{c.nome}</span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="tabular-nums text-gray-900">{formatCurrencyBR(c.amount)}</span>
                    <span className="text-sm text-gray-500">desde {ddmm(c.createdAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/financeiro" className="mt-1 inline-flex min-h-11 items-center text-sm text-violet-700">
              Ver no Financeiro
            </Link>
          </section>
        )}

        <PushToggle />
      </div>
    </div>
  );
}

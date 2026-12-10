import type { Prisma } from "@/generated/prisma/client";
import { dateKeyBR } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { OPEN_PAYMENT_STATUSES } from "./constants";

const DAY_MS = 24 * 60 * 60 * 1000;
const DIAS_SEM_BAIXA = 30;
const MAX_COBRANCAS = 10;

export type Janela = { inicio: Date; fim: Date };
export type PendenciaAtendimento = { id: string; nome: string; startTime: Date; endTime: Date; dateKey: string };
export type CobrancaAberta = { id: string; nome: string; amount: number; createdAt: Date };

/** 00:00 de Brasília do dia de `d`. */
export function inicioDoDiaBR(d: Date): Date {
  return new Date(`${dateKeyBR(d)}T00:00:00-03:00`);
}

/** Segunda 00:00 de Brasília da semana de `d`. */
export function inicioDaSemanaBR(d: Date): Date {
  const dia = inicioDoDiaBR(d);
  // 00:00 de Brasília é 03:00 UTC do mesmo dia, então o dia da semana em UTC é o mesmo.
  const desdeSegunda = (dia.getUTCDay() + 6) % 7;
  return new Date(dia.getTime() - desdeSegunda * DAY_MS);
}

/** Sem baixa: últimos 30 dias. Sem confirmação: o resto de hoje e amanhã. */
export function janelasDaTela(now: Date = new Date()): { semBaixa: Janela; semConfirmacao: Janela } {
  return {
    semBaixa: { inicio: new Date(now.getTime() - DIAS_SEM_BAIXA * DAY_MS), fim: now },
    semConfirmacao: { inicio: now, fim: new Date(inicioDoDiaBR(now).getTime() + 2 * DAY_MS) },
  };
}

// Terminou e ninguém marcou como feito ou cancelado.
function semBaixaWhere(j: Janela, now: Date): Prisma.AppointmentWhereInput {
  return {
    endTime: { gte: j.inicio, lt: j.fim < now ? j.fim : now },
    status: { in: ["SCHEDULED", "CONFIRMED"] },
  };
}

// Ainda vai começar e o cliente não confirmou. Parceria e horário sem cliente ficam de fora.
function semConfirmacaoWhere(j: Janela, now: Date): Prisma.AppointmentWhereInput {
  return {
    startTime: { gte: j.inicio > now ? j.inicio : now, lt: j.fim },
    status: "SCHEDULED",
    clientId: { not: null },
    isPartner: false,
  };
}

async function listAtendimentos(
  where: Prisma.AppointmentWhereInput,
  orderBy: Prisma.AppointmentOrderByWithRelationInput
): Promise<PendenciaAtendimento[]> {
  const rows = await prisma.appointment.findMany({
    where,
    orderBy,
    include: { client: { select: { name: true } } },
  });
  return rows.map((a) => ({
    id: a.id,
    nome: a.client?.name ?? a.title,
    startTime: a.startTime,
    endTime: a.endTime,
    dateKey: dateKeyBR(a.startTime),
  }));
}

export async function listSemBaixa(j: Janela, now: Date = new Date()): Promise<PendenciaAtendimento[]> {
  return listAtendimentos(semBaixaWhere(j, now), { endTime: "asc" });
}

export async function listSemConfirmacao(j: Janela, now: Date = new Date()): Promise<PendenciaAtendimento[]> {
  return listAtendimentos(semConfirmacaoWhere(j, now), { startTime: "asc" });
}

export async function resumoCobrancas(): Promise<{ count: number; total: number; maisAntigas: CobrancaAberta[] }> {
  const where: Prisma.PaymentWhereInput = { status: { in: [...OPEN_PAYMENT_STATUSES] } };
  const [totais, rows] = await Promise.all([
    prisma.payment.aggregate({ where, _count: true, _sum: { amount: true } }),
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: MAX_COBRANCAS,
      include: { client: { select: { name: true } } },
    }),
  ]);
  return {
    count: totais._count,
    total: totais._sum.amount ?? 0,
    maisAntigas: rows.map((p) => ({
      id: p.id,
      nome: p.client?.name ?? "Sem cliente",
      amount: p.amount,
      createdAt: p.createdAt,
    })),
  };
}

/** Número do sininho: só pendências da agenda (cobranças não entram). */
export async function contarPendencias(now: Date = new Date()): Promise<number> {
  const { semBaixa, semConfirmacao } = janelasDaTela(now);
  const [a, b] = await Promise.all([
    prisma.appointment.count({ where: semBaixaWhere(semBaixa, now) }),
    prisma.appointment.count({ where: semConfirmacaoWhere(semConfirmacao, now) }),
  ]);
  return a + b;
}

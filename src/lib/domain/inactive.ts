import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasWhatsapp } from "@/lib/domain/constants";

/** Status que contam como visita para saber se o cliente está sumido. */
export const VISIT_STATUSES = ["SCHEDULED", "CONFIRMED", "DONE"] as const;

/** Data de corte: `days` dias antes de `now`. */
export function inactiveSince(days: number, now: Date = new Date()): Date {
  const since = new Date(now);
  since.setDate(since.getDate() - days);
  return since;
}

/** Cliente sem visita desde `since` (inclusive horário futuro marcado) e com ao menos um atendimento. */
export function sumidoWhere(since: Date): Prisma.ClientWhereInput {
  return {
    AND: [
      {
        appointments: {
          none: { startTime: { gte: since }, status: { in: [...VISIT_STATUSES] } },
        },
      },
      { appointments: { some: {} } },
    ],
  };
}

export type SumidoRow = {
  id: string;
  name: string;
  phone: string;
  lastVisit: Date;
  daysAway: number;
  reengagementSentAt: Date | null;
  hasWhatsapp: boolean;
};

const DAY_MS = 86400000;

/** Lista paginada de clientes sumidos, do mais tempo sumido para o menos. Quatro consultas, sem laço. */
export async function listSumidos(opts: {
  inactivityDays: number;
  q?: string;
  page: number;
  pageSize: number;
  now?: Date;
}): Promise<{
  total: number;
  page: number;
  totalPages: number;
  counts: { over30: number; recent: number };
  rows: SumidoRow[];
}> {
  const now = opts.now ?? new Date();
  const q = opts.q?.trim();
  const clients = await prisma.client.findMany({
    where: {
      ...sumidoWhere(inactiveSince(opts.inactivityDays, now)),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } : {}),
    },
    select: { id: true, name: true, phone: true },
  });

  const lastVisits = clients.length
    ? await prisma.appointment.groupBy({
        by: ["clientId"],
        where: { clientId: { in: clients.map((c) => c.id) }, status: { in: [...VISIT_STATUSES] } },
        _max: { startTime: true },
      })
    : [];
  const lastVisitById = new Map(lastVisits.map((g) => [g.clientId, g._max.startTime]));

  // Cliente cujos atendimentos são só cancelados/faltas não tem visita; fica fora da lista.
  const sorted = clients
    .flatMap((c) => {
      const lastVisit = lastVisitById.get(c.id);
      if (!lastVisit) return [];
      return [{ ...c, lastVisit, daysAway: Math.floor((now.getTime() - lastVisit.getTime()) / DAY_MS) }];
    })
    .sort((a, b) => a.lastVisit.getTime() - b.lastVisit.getTime());

  const total = sorted.length;
  const over30 = sorted.filter((c) => c.daysAway > 30).length;
  const totalPages = Math.max(1, Math.ceil(total / opts.pageSize));
  const page = Math.min(Math.max(1, opts.page), totalPages);
  const pageItems = sorted.slice((page - 1) * opts.pageSize, page * opts.pageSize);

  const logs = pageItems.length
    ? await prisma.whatsappLog.findMany({
        where: { type: "REENGAGEMENT", clientId: { in: pageItems.map((c) => c.id) } },
        orderBy: { sentAt: "desc" },
        select: { clientId: true, sentAt: true },
      })
    : [];
  const sentById = new Map<string, Date>();
  for (const l of logs) if (!sentById.has(l.clientId)) sentById.set(l.clientId, l.sentAt);

  return {
    total,
    page,
    totalPages,
    counts: { over30, recent: total - over30 },
    rows: pageItems.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      lastVisit: c.lastVisit,
      daysAway: c.daysAway,
      reengagementSentAt: sentById.get(c.id) ?? null,
      hasWhatsapp: hasWhatsapp(c.phone),
    })),
  };
}

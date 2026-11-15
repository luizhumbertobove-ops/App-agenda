import type { Prisma } from "@/generated/prisma/client";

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

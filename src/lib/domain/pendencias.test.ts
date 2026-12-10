import { beforeEach, describe, expect, it } from "vitest";
import {
  contarPendencias,
  inicioDaSemanaBR,
  inicioDoDiaBR,
  janelasDaTela,
  listSemBaixa,
  listSemConfirmacao,
  resumoCobrancas,
} from "./pendencias";
import { prisma } from "@/lib/prisma";
import { makeAppointment, makeClient, makePayment, resetDb } from "@/test/db";

// Quinta, 12h em Brasília.
const NOW = new Date("2026-12-10T15:00:00Z");
const HOUR = 3600000;
const DAY = 24 * HOUR;

type Status = "DONE" | "SCHEDULED" | "CONFIRMED" | "CANCELLED";

function endedAgo(days: number, status: Status, clientId: string) {
  const end = new Date(NOW.getTime() - days * DAY);
  return makeAppointment({ start: new Date(end.getTime() - HOUR), end, status, clientId });
}

function startingAt(iso: string, status: Status, clientId: string | null) {
  const start = new Date(iso);
  return makeAppointment({ start, end: new Date(start.getTime() + HOUR), status, clientId });
}

async function semBaixaIds() {
  const rows = await listSemBaixa(janelasDaTela(NOW).semBaixa, NOW);
  return rows.map((r) => r.id);
}

async function semConfirmacaoIds() {
  const rows = await listSemConfirmacao(janelasDaTela(NOW).semConfirmacao, NOW);
  return rows.map((r) => r.id);
}

beforeEach(async () => {
  await resetDb();
});

describe("pendências", () => {
  it("inicioDoDiaBR e inicioDaSemanaBR", () => {
    expect(inicioDoDiaBR(NOW)).toEqual(new Date("2026-12-10T03:00:00Z"));
    expect(inicioDaSemanaBR(NOW)).toEqual(new Date("2026-12-07T03:00:00Z"));
    expect(inicioDaSemanaBR(new Date("2026-12-07T02:00:00Z"))).toEqual(new Date("2026-11-30T03:00:00Z"));
  });

  it("sem baixa: janela de 30 dias", async () => {
    const c = await makeClient();
    const dentro = await endedAgo(29, "SCHEDULED", c.id);
    await endedAgo(31, "SCHEDULED", c.id);
    const confirmado = await endedAgo(1, "CONFIRMED", c.id);
    await endedAgo(1, "DONE", c.id);
    await endedAgo(1, "CANCELLED", c.id);

    expect(await semBaixaIds()).toEqual([dentro.id, confirmado.id]);
  });

  it("em andamento não é pendência", async () => {
    const c = await makeClient();
    await makeAppointment({
      start: new Date("2026-12-10T14:00:00Z"),
      end: new Date("2026-12-10T16:00:00Z"),
      status: "SCHEDULED",
      clientId: c.id,
    });

    expect(await semBaixaIds()).toEqual([]);
    expect(await semConfirmacaoIds()).toEqual([]);
  });

  it("sem confirmação: hoje mais tarde e amanhã", async () => {
    const c = await makeClient({ name: "Maria" });
    const hoje = await startingAt("2026-12-10T19:00:00Z", "SCHEDULED", c.id);
    const amanha = await startingAt("2026-12-11T12:00:00Z", "SCHEDULED", c.id);
    await startingAt("2026-12-12T12:00:00Z", "SCHEDULED", c.id);
    await startingAt("2026-12-11T14:00:00Z", "CONFIRMED", c.id);
    await startingAt("2026-12-11T16:00:00Z", "SCHEDULED", null);
    const parceria = await startingAt("2026-12-11T18:00:00Z", "SCHEDULED", c.id);
    await prisma.appointment.update({ where: { id: parceria.id }, data: { isPartner: true } });

    const rows = await listSemConfirmacao(janelasDaTela(NOW).semConfirmacao, NOW);
    expect(rows.map((r) => r.id)).toEqual([hoje.id, amanha.id]);
    expect(rows[0]).toEqual({
      id: hoje.id,
      nome: "Maria",
      startTime: hoje.startTime,
      endTime: hoje.endTime,
      dateKey: "2026-12-10",
    });
  });

  it("cobranças: total e as 10 mais antigas", async () => {
    // Inseridos do mais novo para o mais antigo, para a ordem não vir da inserção.
    await prisma.payment.createMany({
      data: Array.from({ length: 12 }, (_, i) => ({
        id: `cobranca-${i}`,
        amount: 10,
        createdAt: new Date(NOW.getTime() - (i + 1) * DAY),
      })),
    });
    await makePayment({ amount: 10, status: "PAID" });

    const r = await resumoCobrancas();
    expect(r.count).toBe(12);
    expect(r.total).toBe(120);
    expect(r.maisAntigas.length).toBe(10);
    expect(r.maisAntigas[0]).toEqual({
      id: "cobranca-11",
      nome: "Sem cliente",
      amount: 10,
      createdAt: new Date(NOW.getTime() - 12 * DAY),
    });
  });

  it("contarPendencias soma só agenda", async () => {
    const c = await makeClient();
    await endedAgo(1, "SCHEDULED", c.id);
    await startingAt("2026-12-11T12:00:00Z", "SCHEDULED", c.id);
    await makePayment({ amount: 10, clientId: c.id });
    await makePayment({ amount: 10, clientId: c.id });

    expect(await contarPendencias(NOW)).toBe(2);
  });
});

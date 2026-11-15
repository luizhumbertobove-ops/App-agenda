import { beforeEach, describe, expect, it, vi } from "vitest";
import { inactiveSince, listSumidos, sumidoWhere } from "./inactive";
import { NO_PHONE } from "./constants";
import { listReengagementTargets } from "@/lib/jobs/reengagement";
import { prisma } from "@/lib/prisma";
import { makeAppointment, makeClient, resetDb } from "@/test/db";

vi.mock("@/lib/evolution", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/evolution")>()),
  sendText: vi.fn(),
}));

const NOW = new Date("2026-11-15T12:00:00Z");
const DAY = 86400000;

function daysFrom(base: Date, days: number) {
  return new Date(base.getTime() + days * DAY);
}

function visit(base: Date, days: number, clientId: string, status?: "DONE" | "SCHEDULED" | "CONFIRMED" | "CANCELLED") {
  const start = daysFrom(base, days);
  return makeAppointment({ start, end: new Date(start.getTime() + 3600000), status, clientId });
}

async function sumidos() {
  const found = await prisma.client.findMany({ where: sumidoWhere(inactiveSince(15, NOW)) });
  return found.map((c) => c.id);
}

beforeEach(async () => {
  await resetDb();
});

describe("sumidoWhere", () => {
  it("atendimento DONE há 20 dias: sumido", async () => {
    const c = await makeClient();
    await visit(NOW, -20, c.id, "DONE");
    expect(await sumidos()).toContain(c.id);
  });

  it("atendimento DONE há 10 dias: não sumido", async () => {
    const c = await makeClient();
    await visit(NOW, -10, c.id, "DONE");
    expect(await sumidos()).not.toContain(c.id);
  });

  it("horário futuro marcado: não sumido", async () => {
    const c = await makeClient();
    await visit(NOW, -40, c.id, "DONE");
    await visit(NOW, 3, c.id, "SCHEDULED");
    expect(await sumidos()).not.toContain(c.id);
  });

  it("sem nenhum atendimento: não sumido", async () => {
    const c = await makeClient();
    expect(await sumidos()).not.toContain(c.id);
  });

  it("só cancelado recente: sumido", async () => {
    const c = await makeClient();
    await visit(NOW, -2, c.id, "CANCELLED");
    expect(await sumidos()).toContain(c.id);
  });
});

describe("listReengagementTargets", () => {
  it("usa a mesma regra", async () => {
    const data = { reengagementEnabled: true, reengagementInactivityDays: 15 };
    await prisma.settings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", ...data },
      update: data,
    });
    const real = new Date();
    const ok = await makeClient();
    const semTelefone = await makeClient({ phone: NO_PHONE });
    const cooldown = await makeClient();
    for (const c of [ok, semTelefone, cooldown]) await visit(real, -20, c.id, "DONE");
    await prisma.whatsappLog.create({
      data: { clientId: cooldown.id, type: "REENGAGEMENT", message: "oi", sentAt: daysFrom(real, -5) },
    });

    const ids = (await listReengagementTargets()).map((t) => t.clientId);
    expect(ids).toEqual([ok.id]);
  });
});

describe("listSumidos", () => {
  const base = { inactivityDays: 15, page: 1, pageSize: 20, now: NOW };

  it("ordena por mais tempo sumido e calcula dias", async () => {
    const recente = await makeClient({ name: "Recente" });
    const antigo = await makeClient({ name: "Antigo" });
    await visit(NOW, -20, recente.id, "DONE");
    await visit(NOW, -40, antigo.id, "DONE");

    const r = await listSumidos(base);
    expect(r.rows.map((x) => x.daysAway)).toEqual([40, 20]);
    expect(r.rows[0].id).toBe(antigo.id);
    expect(r.counts).toEqual({ over30: 1, recent: 1 });
  });

  it("lastVisit é o atendimento mais recente que conta como visita", async () => {
    const c = await makeClient();
    await visit(NOW, -50, c.id, "DONE");
    await visit(NOW, -25, c.id, "CONFIRMED");
    const r = await listSumidos(base);
    expect(r.rows[0].daysAway).toBe(25);
  });

  it("saudade enviada e manual contam", async () => {
    const enviado = await makeClient();
    const manual = await makeClient();
    const nenhum = await makeClient();
    const outro = await makeClient();
    for (const c of [enviado, manual, nenhum, outro]) await visit(NOW, -20, c.id, "DONE");
    const sentAt = daysFrom(NOW, -3);
    await prisma.whatsappLog.create({
      data: { clientId: enviado.id, type: "REENGAGEMENT", message: "oi", status: "sent", sentAt },
    });
    await prisma.whatsappLog.create({
      data: { clientId: manual.id, type: "REENGAGEMENT", message: "oi", status: "manual", sentAt },
    });
    await prisma.whatsappLog.create({
      data: { clientId: outro.id, type: "CONFIRMATION", message: "oi", sentAt },
    });

    const r = await listSumidos(base);
    const by = new Map(r.rows.map((x) => [x.id, x.reengagementSentAt]));
    expect(by.get(enviado.id)).toEqual(sentAt);
    expect(by.get(manual.id)).toEqual(sentAt);
    expect(by.get(nenhum.id)).toBeNull();
    expect(by.get(outro.id)).toBeNull();
  });

  it("sem WhatsApp aparece", async () => {
    const c = await makeClient({ phone: NO_PHONE });
    await visit(NOW, -20, c.id, "DONE");
    const r = await listSumidos(base);
    expect(r.rows.find((x) => x.id === c.id)?.hasWhatsapp).toBe(false);
  });

  it("busca filtra dentro dos sumidos", async () => {
    const maria = await makeClient({ name: "Maria" });
    const joao = await makeClient({ name: "João" });
    for (const c of [maria, joao]) await visit(NOW, -20, c.id, "DONE");
    const r = await listSumidos({ ...base, q: "mari" });
    expect(r.rows.map((x) => x.id)).toEqual([maria.id]);
    expect(r.total).toBe(1);
  });

  it("página além do total cai na última", async () => {
    for (const d of [-20, -30, -40]) {
      const c = await makeClient();
      await visit(NOW, d, c.id, "DONE");
    }
    const r = await listSumidos({ ...base, pageSize: 2, page: 9 });
    expect(r.page).toBe(2);
    expect(r.rows.length).toBe(1);
    expect(r.totalPages).toBe(2);
  });
});

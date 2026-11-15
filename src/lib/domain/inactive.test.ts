import { beforeEach, describe, expect, it, vi } from "vitest";
import { inactiveSince, sumidoWhere } from "./inactive";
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

function visit(base: Date, days: number, clientId: string, status?: "DONE" | "SCHEDULED" | "CANCELLED") {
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

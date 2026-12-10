import { beforeEach, describe, expect, it } from "vitest";
import { avisoDaSemana, avisoDoDia } from "./pendencias-push";
import { makeAppointment, makeClient, makePayment, resetDb } from "@/test/db";

// Quinta, 20h em Brasília.
const now = new Date("2026-12-10T23:00:00Z");
const HOUR = 3600000;

function atendimento(iso: string, clientId: string, status: "SCHEDULED" | "CONFIRMED" = "SCHEDULED") {
  const start = new Date(iso);
  return makeAppointment({ start, end: new Date(start.getTime() + HOUR), status, clientId });
}

beforeEach(async () => {
  await resetDb();
});

describe("avisos de pendências", () => {
  it("dia sem nada devolve null", async () => {
    expect(await avisoDoDia(now)).toBeNull();
    expect(await avisoDaSemana(now)).toBeNull();
  });

  it("dia com 1 sem baixa e 2 sem confirmação", async () => {
    const c = await makeClient();
    await atendimento("2026-12-10T14:00:00Z", c.id, "CONFIRMED");
    // Ontem não entra no aviso do dia.
    await atendimento("2026-12-09T14:00:00Z", c.id);
    await atendimento("2026-12-11T12:00:00Z", c.id);
    await atendimento("2026-12-11T15:00:00Z", c.id);
    // Depois de amanhã também não.
    await atendimento("2026-12-12T12:00:00Z", c.id);

    expect(await avisoDoDia(now)).toEqual({
      titulo: "Fechar o dia",
      corpo: "1 sem baixa · 2 sem confirmação",
      url: "/pendencias",
    });
  });

  it("dia só com confirmação omite a baixa", async () => {
    const c = await makeClient();
    await atendimento("2026-12-11T12:00:00Z", c.id);

    expect((await avisoDoDia(now))?.corpo).toBe("1 sem confirmação");
  });

  it("semana só com cobranças envia", async () => {
    const c = await makeClient();
    await makePayment({ amount: 10, status: "PENDING", clientId: c.id });

    expect(await avisoDaSemana(now)).toEqual({
      titulo: "Semana",
      corpo: "1 cobrança em aberto",
      url: "/pendencias",
    });
  });

  it("semana conta sem baixa desde segunda", async () => {
    const c = await makeClient();
    await atendimento("2026-12-07T12:00:00Z", c.id);
    await atendimento("2026-12-06T12:00:00Z", c.id);

    expect((await avisoDaSemana(now))?.corpo).toBe("1 sem baixa");
  });

  it("semana junta sem baixa e cobranças no plural", async () => {
    const c = await makeClient();
    await atendimento("2026-12-08T12:00:00Z", c.id);
    await makePayment({ amount: 10, status: "SENT", clientId: c.id });
    await makePayment({ amount: 10, status: "OVERDUE", clientId: c.id });

    expect((await avisoDaSemana(now))?.corpo).toBe("1 sem baixa · 2 cobranças em aberto");
  });
});

import { describe, it, expect } from "vitest";
import { appointmentCardClass, FALLBACK_STATUS_CARD } from "@/lib/status-labels";

describe("appointmentCardClass", () => {
  it("antes do atendimento a cor segue o status, com ou sem cobrança", () => {
    expect(appointmentCardClass("SCHEDULED", false)).toBe("border-status-scheduled bg-status-scheduled-soft");
    expect(appointmentCardClass("SCHEDULED", true)).toBe("border-status-scheduled bg-status-scheduled-soft");
    expect(appointmentCardClass("CONFIRMED", false)).toBe("border-status-confirmed bg-status-confirmed-soft");
    expect(appointmentCardClass("CONFIRMED", true)).toBe("border-status-confirmed bg-status-confirmed-soft");
  });

  it("atendido com cobrança em aberto é azul; sem nada a receber é verde", () => {
    expect(appointmentCardClass("DONE", true)).toBe("border-status-attended bg-status-attended-soft");
    expect(appointmentCardClass("DONE", false)).toBe("border-status-paid bg-status-paid-soft");
  });

  it("status sem cartão na grade usa o neutro", () => {
    expect(appointmentCardClass("CANCELLED", false)).toBe(FALLBACK_STATUS_CARD);
    expect(FALLBACK_STATUS_CARD).toBe("border-gray-200 bg-white");
  });
});

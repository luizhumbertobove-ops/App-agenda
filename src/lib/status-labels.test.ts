import { describe, it, expect } from "vitest";
import { APPOINTMENT_STATUS_CARD, FALLBACK_STATUS_CARD } from "@/lib/status-labels";

describe("APPOINTMENT_STATUS_CARD", () => {
  it("dá contorno e fundo próprios a cada status da grade", () => {
    expect(APPOINTMENT_STATUS_CARD.SCHEDULED).toBe("border-status-scheduled bg-status-scheduled-soft");
    expect(APPOINTMENT_STATUS_CARD.CONFIRMED).toBe("border-status-confirmed bg-status-confirmed-soft");
    expect(APPOINTMENT_STATUS_CARD.DONE).toBe("border-status-done bg-status-done-soft");
  });

  it("não tem visual para cancelado e oferece um neutro de reserva", () => {
    expect(APPOINTMENT_STATUS_CARD.CANCELLED).toBeUndefined();
    expect(FALLBACK_STATUS_CARD).toBe("border-gray-200 bg-white");
  });
});

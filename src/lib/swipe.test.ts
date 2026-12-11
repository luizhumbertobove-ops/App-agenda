import { describe, expect, it } from "vitest";
import { swipeOutcome } from "./swipe";

const width = 400;

describe("swipeOutcome", () => {
  it("arrasto curto e lento volta para o lugar", () => {
    expect(swipeOutcome({ offset: -60, velocity: -50, width })).toBe(0);
  });

  it("arrasto longo para a esquerda vai para o próximo", () => {
    expect(swipeOutcome({ offset: -150, velocity: 0, width })).toBe(1);
  });

  it("arrasto longo para a direita volta para o anterior", () => {
    expect(swipeOutcome({ offset: 150, velocity: 0, width })).toBe(-1);
  });

  it("peteleco rápido troca mesmo com pouco arrasto", () => {
    expect(swipeOutcome({ offset: -40, velocity: -900, width })).toBe(1);
    expect(swipeOutcome({ offset: 40, velocity: 900, width })).toBe(-1);
  });

  it("arrastar e jogar de volta desiste", () => {
    expect(swipeOutcome({ offset: -200, velocity: 1200, width })).toBe(0);
  });

  it("tremida do dedo não troca, por mais rápida que seja", () => {
    expect(swipeOutcome({ offset: -8, velocity: -3000, width })).toBe(0);
  });

  it("sem largura medida não troca", () => {
    expect(swipeOutcome({ offset: -300, velocity: -2000, width: 0 })).toBe(0);
  });
});

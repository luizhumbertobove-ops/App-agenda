import { beforeEach, describe, expect, it } from "vitest";
import { listarInscricoes, removerInscricao, salvarInscricao } from "./push-subscriptions";
import { resetDb } from "@/test/db";

const ENDPOINT = "https://push.example.com/aparelho-1";

describe("inscrições de push", () => {
  beforeEach(resetDb);

  it("salvar duas vezes o mesmo endpoint não duplica", async () => {
    await salvarInscricao({ endpoint: ENDPOINT, keys: { p256dh: "chave-1", auth: "auth-1" } });
    await salvarInscricao({ endpoint: ENDPOINT, keys: { p256dh: "chave-2", auth: "auth-2" } });

    expect(await listarInscricoes()).toEqual([
      { endpoint: ENDPOINT, keys: { p256dh: "chave-2", auth: "auth-2" } },
    ]);
  });

  it("remover apaga e remover de novo não falha", async () => {
    await salvarInscricao({ endpoint: ENDPOINT, keys: { p256dh: "chave-1", auth: "auth-1" } });

    await removerInscricao(ENDPOINT);

    expect(await listarInscricoes()).toEqual([]);
    await expect(removerInscricao(ENDPOINT)).resolves.toBeUndefined();
  });
});

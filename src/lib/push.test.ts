import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import webpush from "web-push";
import { enviarParaTodos, vapidConfigurado } from "./push";
import { listarInscricoes, salvarInscricao } from "@/lib/domain/push-subscriptions";
import { resetDb } from "@/test/db";

vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() },
}));

const send = vi.mocked(webpush.sendNotification);
const aviso = { titulo: "Fechar o dia", corpo: "1 sem baixa", url: "/pendencias" };
const sucesso = { statusCode: 201, body: "", headers: {} };

function falha(statusCode: number) {
  return Object.assign(new Error("falha no push"), { statusCode });
}

beforeEach(async () => {
  await resetDb();
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "publica");
  vi.stubEnv("VAPID_PRIVATE_KEY", "privada");
  vi.stubEnv("VAPID_SUBJECT", "mailto:teste@example.com");
  await salvarInscricao({ endpoint: "https://push.example/1", keys: { p256dh: "p1", auth: "a1" } });
  await salvarInscricao({ endpoint: "https://push.example/2", keys: { p256dh: "p2", auth: "a2" } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("envio de push", () => {
  it("410 apaga a inscrição e segue", async () => {
    send.mockRejectedValueOnce(falha(410)).mockResolvedValueOnce(sucesso);

    expect(await enviarParaTodos(aviso)).toEqual({ enviados: 1, removidos: 1 });
    expect((await listarInscricoes()).map((i) => i.endpoint)).toEqual(["https://push.example/2"]);
    expect(webpush.setVapidDetails).toHaveBeenCalledWith("mailto:teste@example.com", "publica", "privada");
    expect(send).toHaveBeenLastCalledWith(
      { endpoint: "https://push.example/2", keys: { p256dh: "p2", auth: "a2" } },
      JSON.stringify(aviso)
    );
  });

  it("500 mantém a inscrição", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    send.mockRejectedValueOnce(falha(500)).mockResolvedValueOnce(sucesso);

    expect(await enviarParaTodos(aviso)).toEqual({ enviados: 1, removidos: 0 });
    expect(await listarInscricoes()).toHaveLength(2);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("vapidConfigurado exige as três variáveis", () => {
    expect(vapidConfigurado()).toBe(true);
    vi.stubEnv("VAPID_SUBJECT", "");
    expect(vapidConfigurado()).toBe(false);
  });
});

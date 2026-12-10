import * as webpush from "web-push";
import { listarInscricoes, removerInscricao } from "@/lib/domain/push-subscriptions";

/** O public/sw.js lê exatamente estes campos. */
export type AvisoPush = { titulo: string; corpo: string; url: string };

export function vapidConfigurado(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT
  );
}

// Chamado só na hora do envio: importar este módulo sem as variáveis não pode quebrar.
function configurarVapid(): void {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
}

function statusDoErro(erro: unknown): number | undefined {
  if (typeof erro === "object" && erro !== null && "statusCode" in erro && typeof erro.statusCode === "number") {
    return erro.statusCode;
  }
  return undefined;
}

export async function enviarParaTodos(aviso: AvisoPush): Promise<{ enviados: number; removidos: number }> {
  configurarVapid();
  const payload = JSON.stringify(aviso);
  let enviados = 0;
  let removidos = 0;

  for (const { endpoint, keys } of await listarInscricoes()) {
    try {
      await webpush.sendNotification({ endpoint, keys }, payload);
      enviados++;
    } catch (erro) {
      const status = statusDoErro(erro);
      // 404/410: o aparelho cancelou a inscrição, ela não volta a funcionar.
      if (status === 404 || status === 410) {
        await removerInscricao(endpoint);
        removidos++;
      } else {
        // Só status e mensagem: o erro do web-push carrega o endpoint.
        console.error("Falha ao enviar push:", status, erro instanceof Error ? erro.message : "erro desconhecido");
      }
    }
  }

  return { enviados, removidos };
}

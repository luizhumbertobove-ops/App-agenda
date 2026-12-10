import { prisma } from "@/lib/prisma";

export type InscricaoPush = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Upsert por endpoint: ativar de novo no mesmo aparelho só atualiza as chaves. */
export async function salvarInscricao({ endpoint, keys }: InscricaoPush): Promise<void> {
  const chaves = { p256dh: keys.p256dh, auth: keys.auth };
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, ...chaves },
    update: chaves,
  });
}

export async function removerInscricao(endpoint: string): Promise<void> {
  await prisma.pushSubscription.deleteMany({ where: { endpoint } });
}

export async function listarInscricoes(): Promise<InscricaoPush[]> {
  const linhas = await prisma.pushSubscription.findMany({ orderBy: { createdAt: "asc" } });
  return linhas.map(({ endpoint, p256dh, auth }) => ({ endpoint, keys: { p256dh, auth } }));
}

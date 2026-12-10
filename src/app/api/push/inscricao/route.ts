import { removerInscricao, salvarInscricao } from "@/lib/domain/push-subscriptions";

export const dynamic = "force-dynamic";

function textoPreenchido(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

/** JSON inválido vira null, para cair no 400 em vez de 500. */
async function lerCorpo(req: Request) {
  return (await req.json().catch(() => null)) as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown } | null;
  } | null;
}

function corpoInvalido() {
  return Response.json({ error: "Inscrição inválida." }, { status: 400 });
}

export async function POST(req: Request) {
  const corpo = await lerCorpo(req);
  const endpoint = corpo?.endpoint;
  const p256dh = corpo?.keys?.p256dh;
  const auth = corpo?.keys?.auth;
  if (!textoPreenchido(endpoint) || !textoPreenchido(p256dh) || !textoPreenchido(auth)) {
    return corpoInvalido();
  }

  await salvarInscricao({ endpoint, keys: { p256dh, auth } });
  return new Response(null, { status: 204 });
}

export async function DELETE(req: Request) {
  const endpoint = (await lerCorpo(req))?.endpoint;
  if (!textoPreenchido(endpoint)) return corpoInvalido();

  await removerInscricao(endpoint);
  return new Response(null, { status: 204 });
}

// Envia um push por vez para cada aparelho inscrito.
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/auth";
import { avisoDaSemana, avisoDoDia } from "@/lib/domain/pendencias-push";
import { enviarParaTodos, vapidConfigurado } from "@/lib/push";

// Chamado via Vercel Cron (vercel.json): ?tipo=dia todo dia, ?tipo=semana no sábado
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tipo = new URL(request.url).searchParams.get("tipo");
  if (tipo !== "dia" && tipo !== "semana") {
    return NextResponse.json({ error: "tipo deve ser 'dia' ou 'semana'" }, { status: 400 });
  }

  if (!vapidConfigurado()) {
    return NextResponse.json({ ok: true, sent: 0, motivo: "sem-vapid" });
  }

  const aviso = tipo === "dia" ? await avisoDoDia() : await avisoDaSemana();
  if (!aviso) {
    return NextResponse.json({ ok: true, sent: 0 });
  }

  const { enviados, removidos } = await enviarParaTodos(aviso);
  return NextResponse.json({ ok: true, sent: enviados, removed: removidos });
}

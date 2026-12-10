import type { AvisoPush } from "@/lib/push";
import {
  inicioDaSemanaBR,
  inicioDoDiaBR,
  listSemBaixa,
  listSemConfirmacao,
  resumoCobrancas,
} from "./pendencias";

const DAY_MS = 24 * 60 * 60 * 1000;

// Junta as partes que têm contagem; sem nenhuma, não há aviso.
function montarAviso(titulo: string, partes: [number, string][]): AvisoPush | null {
  const corpo = partes
    .filter(([n]) => n > 0)
    .map(([n, texto]) => `${n} ${texto}`)
    .join(" · ");
  return corpo ? { titulo, corpo, url: "/pendencias" } : null;
}

/** Fim do dia: o que ficou sem baixa hoje e quem não confirmou amanhã. */
export async function avisoDoDia(now: Date = new Date()): Promise<AvisoPush | null> {
  const hoje = inicioDoDiaBR(now).getTime();
  const [semBaixa, semConfirmacao] = await Promise.all([
    listSemBaixa({ inicio: new Date(hoje), fim: now }, now),
    listSemConfirmacao({ inicio: new Date(hoje + DAY_MS), fim: new Date(hoje + 2 * DAY_MS) }, now),
  ]);
  return montarAviso("Fechar o dia", [
    [semBaixa.length, "sem baixa"],
    [semConfirmacao.length, "sem confirmação"],
  ]);
}

/** Sábado: o que ficou sem baixa desde segunda e as cobranças em aberto. */
export async function avisoDaSemana(now: Date = new Date()): Promise<AvisoPush | null> {
  const [semBaixa, { count }] = await Promise.all([
    listSemBaixa({ inicio: inicioDaSemanaBR(now), fim: now }, now),
    resumoCobrancas(),
  ]);
  return montarAviso("Semana", [
    [semBaixa.length, "sem baixa"],
    [count, count === 1 ? "cobrança em aberto" : "cobranças em aberto"],
  ]);
}

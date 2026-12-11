/** Direção da troca de período: 1 = próximo (dedo foi para a esquerda), -1 = anterior. */
export type SwipeDir = -1 | 1;

/** Quanto o movimento continua depois que o dedo solta, em segundos (projeção pela velocidade). */
const PROJECTION_S = 0.2;
/** Fração da largura que o ponto projetado precisa passar para trocar de período. */
const THRESHOLD = 0.3;
/** Arrasto mínimo: uma tremida do dedo num toque não troca o dia. */
const MIN_OFFSET_PX = 16;

/**
 * Decide, quando o dedo solta, se a agenda troca de período ou volta para o lugar.
 * Projeta onde o movimento pararia (deslocamento + velocidade): um arrasto longo e lento
 * troca, um peteleco curto e rápido também, e jogar de volta no fim desiste.
 * `offset` em px (negativo = para a esquerda), `velocity` em px/s, `width` = largura da área.
 */
export function swipeOutcome({
  offset,
  velocity,
  width,
}: {
  offset: number;
  velocity: number;
  width: number;
}): SwipeDir | 0 {
  if (width <= 0 || Math.abs(offset) < MIN_OFFSET_PX) return 0;
  const projected = offset + velocity * PROJECTION_S;
  // A projeção tem de ir para o mesmo lado do arrasto.
  if (Math.sign(projected) !== Math.sign(offset)) return 0;
  if (Math.abs(projected) < width * THRESHOLD) return 0;
  return projected < 0 ? 1 : -1;
}

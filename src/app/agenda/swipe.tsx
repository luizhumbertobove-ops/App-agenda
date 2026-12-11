"use client";

// Deslizar da agenda: o conteúdo segue o dedo, o dia (ou a semana) vizinho já vem desenhado
// ao lado e, ao soltar, desliza até o fim numa mola sem quique. As setas usam o mesmo movimento.
// Trocar de período não empilha no "voltar" do Android (router.replace).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  type MotionValue,
} from "motion/react";
import { swipeOutcome, type SwipeDir } from "@/lib/swipe";

/** Mola sem quique (design system: "nada quica"); herda a velocidade do dedo. */
const SLIDE = { type: "spring", visualDuration: 0.28, bounce: 0 } as const;

type Swipe = {
  x: MotionValue<number>;
  /** Período à mostra em relação ao que o servidor mandou: -1 anterior, 0 atual, 1 próximo. */
  shift: -1 | 0 | 1;
  /** A área que desliza informa como medir a própria largura; devolve a função que desfaz. */
  registerMeasure: (measure: () => number) => () => void;
  isBusy: () => boolean;
  go: (dir: SwipeDir) => void;
  release: (velocity: number) => void;
};

const SwipeContext = createContext<Swipe | null>(null);

export function AgendaSwipe({
  periodKey,
  prevHref,
  nextHref,
  children,
}: {
  /** Muda a cada período (ex.: "day:2026-12-11"); é o sinal de que o servidor entregou o novo. */
  periodKey: string;
  prevHref: string;
  nextHref: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const busy = useRef(false);
  const measureWidth = useRef<() => number>(() => 0);
  const registerMeasure = useCallback((measure: () => number) => {
    measureWidth.current = measure;
    return () => {
      if (measureWidth.current === measure) measureWidth.current = () => 0;
    };
  }, []);
  const isBusy = useCallback(() => busy.current, []);
  const [shift, setShift] = useState<-1 | 0 | 1>(0);
  const [shownKey, setShownKey] = useState(periodKey);

  // Chegou o período novo: o vizinho que estava à mostra virou o atual.
  if (shownKey !== periodKey) {
    setShownKey(periodKey);
    setShift(0);
  }

  useLayoutEffect(() => {
    // Antes de pintar, o trilho volta ao centro (o centro agora tem o que estava ao lado).
    x.jump(0);
    busy.current = false;
  }, [periodKey, x]);

  const go = useCallback(
    (dir: SwipeDir) => {
      if (busy.current) return;
      busy.current = true;
      setShift(dir);
      const width = measureWidth.current() || window.innerWidth;
      const navigate = () => router.replace(dir === 1 ? nextHref : prevHref, { scroll: false });
      if (reduce) {
        x.jump(-dir * width);
        navigate();
      } else {
        animate(x, -dir * width, { ...SLIDE, onComplete: navigate });
      }
    },
    [nextHref, prevHref, reduce, router, x]
  );

  const release = useCallback(
    (velocity: number) => {
      const dir = swipeOutcome({ offset: x.get(), velocity, width: measureWidth.current() });
      if (dir === 0) animate(x, 0, SLIDE);
      else go(dir);
    },
    [go, x]
  );

  const value = useMemo<Swipe>(
    () => ({ x, shift, registerMeasure, isBusy, go, release }),
    [x, shift, registerMeasure, isBusy, go, release]
  );

  return <SwipeContext.Provider value={value}>{children}</SwipeContext.Provider>;
}

/**
 * Área que desliza. `children` é o período atual; `prev` e `next` ficam um de cada lado,
 * fora da tela, escondidos do leitor de tela e do teclado. Só o toque arrasta (o mouse não).
 */
export function SwipeTrack({ prev, next, children }: { prev: ReactNode; next: ReactNode; children: ReactNode }) {
  const swipe = useContext(SwipeContext);
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  // Depois de um arrasto, o toque que termina nele não pode virar clique num cartão.
  const dragged = useRef(false);
  const registerMeasure = swipe?.registerMeasure;
  const shift = swipe?.shift ?? 0;

  useEffect(() => registerMeasure?.(() => frameRef.current?.offsetWidth ?? 0), [registerMeasure]);

  useLayoutEffect(() => {
    // Período novo no lugar: o trilho fica sem deslocamento já neste quadro, sem esperar a animação.
    if (shift === 0 && trackRef.current) trackRef.current.style.transform = "none";
  }, [shift]);

  if (!swipe) return <>{children}</>;

  return (
    <div
      ref={frameRef}
      // Em repouso só o eixo horizontal é cortado, para menus que abrem para baixo não sumirem.
      // Durante o movimento o vizinho mais comprido também é cortado na altura do atual.
      // No celular a área vai até perto da barra: num dia vazio dá para deslizar no espaço em branco.
      className={`relative touch-pan-y touch-pinch-zoom max-md:min-h-[55dvh] ${
        dragging || swipe.shift !== 0 ? "overflow-clip" : "overflow-x-clip"
      }`}
      onPointerDown={(e) => {
        dragged.current = false;
        if (e.pointerType !== "touch" || swipe.isBusy()) return;
        controls.start(e);
      }}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <motion.div
        ref={trackRef}
        drag="x"
        dragControls={controls}
        dragListener={false}
        dragMomentum={false}
        style={{ x: swipe.x }}
        onDragStart={() => {
          dragged.current = true;
          setDragging(true);
        }}
        onDragEnd={(_, info) => {
          setDragging(false);
          swipe.release(info.velocity.x);
        }}
        className="relative"
      >
        <div aria-hidden inert className="absolute right-full top-0 w-full">
          {prev}
        </div>
        {children}
        <div aria-hidden inert className="absolute left-full top-0 w-full">
          {next}
        </div>
      </motion.div>
    </div>
  );
}

/** Texto que já mostra o período de destino enquanto a agenda desliza ([anterior, atual, próximo]). */
export function SwipeText({ values }: { values: readonly [string, string, string] }) {
  const swipe = useContext(SwipeContext);
  return <>{values[(swipe?.shift ?? 0) + 1]}</>;
}

/** Seta ‹ › com o mesmo deslizar do dedo. Ctrl/Cmd+clique continua abrindo em outra aba. */
export function SwipeLink({
  step,
  onClick,
  ...props
}: { step: SwipeDir } & Omit<ComponentProps<typeof Link>, "dir">) {
  const swipe = useContext(SwipeContext);
  return (
    <Link
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (!swipe || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
          return;
        }
        e.preventDefault();
        swipe.go(step);
      }}
    />
  );
}

/** Faixa de dias da visão de dia; o destaque já pula para o dia de destino durante o deslizar. */
export function DayStrip({
  days,
  current,
  prevKey,
  nextKey,
}: {
  days: { key: string; weekday: string; day: string }[];
  current: string;
  prevKey: string;
  nextKey: string;
}) {
  const swipe = useContext(SwipeContext);
  const shift = swipe?.shift ?? 0;
  const shown = shift === 1 ? nextKey : shift === -1 ? prevKey : current;

  return (
    <nav
      aria-label="Dias da semana"
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
    >
      {days.map(({ key, weekday, day }) => {
        const on = key === shown;
        return (
          <Link
            key={key}
            href={`/agenda?date=${key}`}
            aria-current={on ? "date" : undefined}
            className={`flex h-14 flex-col items-center justify-center rounded-xl border transition-colors ${
              on ? "border-violet-600 bg-violet-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            <span className={`text-xs capitalize ${on ? "text-white/80" : "text-gray-500"}`}>{weekday}</span>
            <span className="text-lg font-medium leading-none tabular-nums">{day}</span>
          </Link>
        );
      })}
    </nav>
  );
}

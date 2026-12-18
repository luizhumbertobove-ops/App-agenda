export const dynamic = "force-dynamic";

import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { format, startOfWeek, addWeeks, addDays, subDays, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { nowBR, formatTimeBR, formatLongDateBR } from "@/lib/date";
import { getWorkSchedule } from "@/lib/settings";
import { hoursForDate, toMinutes, type WorkSchedule } from "@/lib/work-schedule";
import { NewAppointmentModal } from "@/components/new-appointment-modal";
import { AppointmentActions } from "@/components/appointment-actions";
import { WeekAppointmentCard } from "@/components/week-appointment-card";
import { BlockedSlotChip } from "@/components/blocked-slot-chip";
import { BlockSlotModal } from "@/components/block-slot-modal";
import { StatusBadge } from "@/components/status-badge";
import { APPOINTMENT_STATUS, APPOINTMENT_STATUS_CARD, FALLBACK_STATUS_CARD } from "@/lib/status-labels";
import { pageShell } from "@/components/page-shell";
import { mergePlans } from "@/lib/plan-access";
import { OPEN_PAYMENT_STATUSES } from "@/lib/domain/constants";
import { AgendaSwipe, DayStrip, SwipeLink, SwipeText, SwipeTrack } from "./swipe";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Meia-noite (horário de Brasília) de um "YYYY-MM-DD", em milissegundos. */
function dayStartMs(dateStr: string): number {
  return Date.parse(`${dateStr}T00:00:00-03:00`);
}

/** Linhas de hora cobertas pela jornada do dia (8h–18h → 8, 9, ..., 17). Folga = nenhuma. */
function workHourRows(schedule: WorkSchedule, dateStr: string): number[] {
  const hours = hoursForDate(schedule, dateStr);
  if (!hours) return [];
  const first = Math.floor(toMinutes(hours.start) / 60);
  const last = Math.ceil(toMinutes(hours.end) / 60) - 1;
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/** A hora (0–23, Brasília) está dentro da jornada do dia? Vale também para jornadas quebradas em :30. */
function isWorkHour(schedule: WorkSchedule, dateStr: string, hour: number): boolean {
  const hours = hoursForDate(schedule, dateStr);
  if (!hours) return false;
  return hour * 60 + 60 > toMinutes(hours.start) && hour * 60 < toMinutes(hours.end);
}

type Range = { startTime: Date; endTime: Date };

/** Agrupa por hora do dia: atendimentos pela hora de início; bloqueios em todas as horas que cobrem. */
function bucketByHour<A extends Range, B extends Range>(dateStr: string, appts: A[], blocked: B[]) {
  const base = dayStartMs(dateStr);
  const apptsByHour: Record<number, A[]> = {};
  // Horas seguintes de uma sessão longa (9h–11h ocupa também a linha das 10h).
  const contByHour: Record<number, A[]> = {};
  const blockedByHour: Record<number, B[]> = {};
  for (const appt of appts) {
    const t = appt.startTime.getTime();
    if (t < base || t >= base + 24 * HOUR_MS) continue;
    const h = Math.floor((t - base) / HOUR_MS);
    (apptsByHour[h] ??= []).push(appt);
    const end = Math.min(appt.endTime.getTime(), base + 24 * HOUR_MS);
    for (let k = h + 1; k * HOUR_MS + base < end; k++) (contByHour[k] ??= []).push(appt);
  }
  for (const slot of blocked) {
    const from = Math.max(slot.startTime.getTime(), base);
    const to = Math.min(slot.endTime.getTime(), base + 24 * HOUR_MS);
    if (from >= to) continue;
    for (let h = Math.floor((from - base) / HOUR_MS); h * HOUR_MS + base < to; h++) {
      (blockedByHour[h] ??= []).push(slot);
    }
  }
  return { apptsByHour, contByHour, blockedByHour };
}

const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; view?: string; date?: string; novo?: string }>;
}) {
  const { week, view: viewParam, date: dateParam, novo } = await searchParams;
  const today = nowBR();
  // Server component dinâmico (render por requisição): ler o relógio aqui é intencional,
  // é o ponto de partida do relógio do AppointmentActions no navegador.
  // eslint-disable-next-line react-hooks/purity
  const renderedAt = Date.now();
  // A agenda abre na semana; o dia só quando pedido (?view=day) ou num link de dia (?date= sem view=week).
  const view = viewParam === "day" || (dateParam && viewParam !== "week") ? "day" : "week";

  const currentDate = dateParam ? parseISO(dateParam) : today;
  const prevDate = format(subDays(currentDate, 1), "yyyy-MM-dd");
  const nextDate = format(addDays(currentDate, 1), "yyyy-MM-dd");
  const todayStr = format(today, "yyyy-MM-dd");
  const currentDateStr = format(currentDate, "yyyy-MM-dd");
  const isToday = currentDateStr === todayStr;

  const baseDate = week ? parseISO(week) : today;
  const weekStart = startOfWeek(baseDate, { weekStartsOn: 1 });
  const weekStartStr = format(weekStart, "yyyy-MM-dd");
  const prevWeek = format(addWeeks(weekStart, -1), "yyyy-MM-dd");
  const nextWeek = format(addWeeks(weekStart, 1), "yyyy-MM-dd");

  // Limites em horário de Brasília (um atendimento às 22h não pode cair no dia seguinte).
  const periodDays = view === "week" ? 7 : 1;
  const rangeStart = new Date(dayStartMs(view === "week" ? weekStartStr : currentDateStr));
  const rangeEnd = new Date(rangeStart.getTime() + periodDays * DAY_MS);
  // O período de antes e o de depois também vêm: ficam desenhados ao lado e aparecem
  // enquanto o dedo arrasta a agenda no celular.
  const fetchStart = new Date(rangeStart.getTime() - periodDays * DAY_MS);
  const fetchEnd = new Date(rangeEnd.getTime() + periodDays * DAY_MS);

  const [appointments, blockedSlots, services, schedule, upcoming] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        startTime: { gte: fetchStart, lt: fetchEnd },
        status: { not: "CANCELLED" },
      },
      include: {
        client: {
          include: {
            planSubscriptions: { where: { active: true }, include: { plan: true } },
            planMemberships: {
              where: { subscription: { active: true } },
              include: { subscription: { include: { plan: true } } },
            },
          },
        },
        payments: {
          where: { status: { in: [...OPEN_PAYMENT_STATUSES] } },
          select: { amount: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { startTime: "asc" },
    }),
    // Só os bloqueios que tocam os períodos carregados (+1 semana, para o "Já bloqueado" do formulário).
    prisma.blockedSlot.findMany({
      where: {
        startTime: { lt: new Date(rangeEnd.getTime() + 7 * DAY_MS) },
        endTime: { gt: fetchStart },
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.service.findMany({ select: { name: true, price: true } }),
    getWorkSchedule(),
    // Painel "Próximos dias" da visão de dia no PC.
    view === "day"
      ? prisma.appointment.findMany({
          where: { startTime: { gte: rangeEnd }, status: { not: "CANCELLED" } },
          select: { id: true, startTime: true, title: true, serviceType: true, client: { select: { name: true } } },
          orderBy: { startTime: "asc" },
          take: 8,
        })
      : Promise.resolve([]),
  ]);

  // Valor sugerido ao concluir: a cobrança em aberto do atendimento ou o preço do serviço.
  const priceByService = new Map(services.map((s) => [s.name, s.price]));
  // Sessão de 2 h ou 3 h sugere o preço multiplicado pelas horas.
  const suggestedAmount = (appt: (typeof appointments)[number]) => {
    if (appt.payments[0]) return appt.payments[0].amount;
    const price = priceByService.get(appt.serviceType);
    if (price == null) return null;
    const horas = Math.max(1, Math.ceil((appt.endTime.getTime() - appt.startTime.getTime()) / HOUR_MS));
    // Parceria: a parte do Beto costuma ser a metade.
    return (price * horas) / (appt.isPartner ? 2 : 1);
  };
  // Sessões que sobram nos pacotes ativos do cliente (inclusive os familiares).
  const planRemaining = (appt: (typeof appointments)[number]) =>
    mergePlans(appt.client?.planSubscriptions ?? [], appt.client?.planMemberships ?? []).reduce(
      (n, s) => n + Math.max(0, s.plan.sessions - s.sessionsUsed),
      0
    );

  const jornadaLink = (
    <Link
      href="/agenda/jornada"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900"
    >
      <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
      Jornada
    </Link>
  );

  if (view === "day") {
    const blockedSlotsForModal = blockedSlots.map((s) => ({
      ...s,
      startTime: s.startTime.toISOString(),
      endTime: s.endTime.toISOString(),
    }));

    const dayTools = (
      <>
        <BlockSlotModal currentDate={currentDateStr} blockedSlots={blockedSlotsForModal} />
        {jornadaLink}
      </>
    );

    // Próximos atendimentos agrupados por dia (data em horário de Brasília).
    const upcomingByDay: { key: string; label: string; items: (typeof upcoming)[number][] }[] = [];
    for (const a of upcoming) {
      const key = new Date(a.startTime.getTime() - 3 * HOUR_MS).toISOString().slice(0, 10);
      const last = upcomingByDay[upcomingByDay.length - 1];
      if (last?.key === key) last.items.push(a);
      else upcomingByDay.push({ key, label: formatLongDateBR(a.startTime), items: [a] });
    }

    // Faixa de dias: os dias de trabalho da semana (e o dia aberto, se for folga).
    const dayWeekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(dayWeekStart, i)).filter((d) => {
      const key = format(d, "yyyy-MM-dd");
      return key === currentDateStr || workHourRows(schedule, key).length > 0;
    });

    const dayTitle = (dateStr: string) =>
      `${format(parseISO(dateStr), "EEEE, d 'de' MMMM", { locale: ptBR })}${dateStr === todayStr ? " · hoje" : ""}`;
    const monthTitle = (dateStr: string) => format(parseISO(dateStr), "MMMM yyyy", { locale: ptBR });

    // Linha do tempo de um dia: as horas da jornada, mais qualquer hora fora dela com atendimento ou bloqueio.
    const dayTimeline = (dateStr: string) => {
      const { apptsByHour, contByHour, blockedByHour } = bucketByHour(dateStr, appointments, blockedSlots);
      const workRows = workHourRows(schedule, dateStr);
      const hourList = Array.from(
        new Set([
          ...workRows,
          ...Object.keys(apptsByHour).map(Number),
          ...Object.keys(blockedByHour).map(Number),
        ])
      ).sort((a, b) => a - b);

      return (
        // No celular a linha do tempo vai de ponta a ponta, para o dia vizinho entrar pela borda da tela.
        <div className="flex flex-col gap-6 px-5 md:px-0">
          {workRows.length === 0 && (
            <p className="rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-600">
              Dia de folga na sua jornada. Você ainda pode encaixar alguém pelo botão de novo
              agendamento.
            </p>
          )}

          <ol className="flex flex-col">
            {hourList.map((hour) => {
              const hourAppts = apptsByHour[hour] ?? [];
              const hourBlocked = blockedByHour[hour] ?? [];
              const hourCont = contByHour[hour] ?? [];
              const isEmpty = hourAppts.length === 0 && hourBlocked.length === 0 && hourCont.length === 0;

              return (
                <li key={hour} className="flex gap-3">
                  <span className="w-12 shrink-0 pt-3 text-sm tabular-nums text-gray-500">
                    {hh(hour)}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 pb-3">
                    {hourBlocked.map((slot) => (
                      <BlockedSlotChip
                        key={slot.id}
                        variant="day"
                        id={slot.id}
                        startTime={slot.startTime.toISOString()}
                        endTime={slot.endTime.toISOString()}
                        reason={slot.reason}
                      />
                    ))}

                    {hourCont.map((appt) => (
                      <div
                        key={appt.id}
                        className="flex min-h-12 items-center rounded-xl bg-violet-50 px-3 text-sm text-violet-700"
                      >
                        {appt.client?.name ?? appt.title.split(" - ")[0].trim()} · continua até{" "}
                        {formatTimeBR(appt.endTime)}
                      </div>
                    ))}

                    {isEmpty && (
                      <Link
                        href={`/agenda?date=${dateStr}&novo=${hh(hour)}`}
                        scroll={false}
                        aria-label={`Agendar às ${hh(hour)}`}
                        className="flex min-h-12 items-center rounded-xl border border-dashed border-gray-300 px-3 text-sm text-gray-400 transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                      >
                        Livre
                      </Link>
                    )}

                    {hourAppts.map((appt) => (
                      <article
                        key={appt.id}
                        className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            {appt.client ? (
                              <Link
                                href={`/clientes/${appt.client.id}`}
                                className="block truncate text-sm font-medium text-gray-900 hover:underline"
                              >
                                {appt.client.name}
                              </Link>
                            ) : (
                              <p className="truncate text-sm font-medium text-gray-900">
                                {appt.title}
                              </p>
                            )}
                            <p className="text-xs text-gray-500">
                              {formatTimeBR(appt.startTime)}–{formatTimeBR(appt.endTime)}
                              {appt.serviceType ? ` · ${appt.serviceType}` : ""}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {appt.isPartner && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                                Parceria
                              </span>
                            )}
                            <StatusBadge status={appt.status} map={APPOINTMENT_STATUS} />
                          </div>
                        </div>
                        <div className="mt-3">
                          <AppointmentActions
                            appointmentId={appt.id}
                            status={
                              appt.status as "SCHEDULED" | "CONFIRMED" | "DONE" | "CANCELLED"
                            }
                            startTime={appt.startTime.toISOString()}
                            endTime={appt.endTime.toISOString()}
                            serverNow={renderedAt}
                            defaultAmount={suggestedAmount(appt)}
                            clientId={appt.clientId}
                            clientName={appt.client?.name ?? appt.title.split(" - ")[0].trim()}
                            serviceType={appt.serviceType}
                            notes={appt.notes}
                            planRemaining={planRemaining(appt)}
                            isPartner={appt.isPartner}
                          />
                        </div>
                      </article>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      );
    };

    return (
      <div className={pageShell()}>
        <AgendaSwipe
          periodKey={`day:${currentDateStr}`}
          prevHref={`/agenda?date=${prevDate}`}
          nextHref={`/agenda?date=${nextDate}`}
        >
          <div className="flex flex-col gap-6">
            <AgendaHeader
              view="day"
              eyebrow={<SwipeText values={[monthTitle(prevDate), monthTitle(currentDateStr), monthTitle(nextDate)]} />}
              subtitle={<SwipeText values={[dayTitle(prevDate), dayTitle(currentDateStr), dayTitle(nextDate)]} />}
              showToday={!isToday}
              todayHref="/agenda?view=day"
              prevHref={`/agenda?date=${prevDate}`}
              nextHref={`/agenda?date=${nextDate}`}
              preset={
                novo && /^\d{2}:\d{2}$/.test(novo) ? { date: currentDateStr, time: novo } : undefined
              }
            />

            {/* No PC, a linha do tempo fica ao lado dos próximos dias; no celular, só a linha do tempo. */}
            <div className="flex flex-col gap-6 @4xl:grid @4xl:grid-cols-[minmax(0,1fr)_18rem] @4xl:items-start @4xl:gap-10">
              <div className="flex min-w-0 flex-col gap-6">
                <DayStrip
                  days={weekDays.map((d) => ({
                    key: format(d, "yyyy-MM-dd"),
                    weekday: format(d, "EEE", { locale: ptBR }),
                    day: format(d, "d"),
                  }))}
                  current={currentDateStr}
                  prevKey={prevDate}
                  nextKey={nextDate}
                />

                {/* Deslizar para o lado troca de dia; o dia de antes e o de depois já estão desenhados. */}
                <div className="-mx-5 md:mx-0">
                  <SwipeTrack prev={dayTimeline(prevDate)} next={dayTimeline(nextDate)}>
                    {dayTimeline(currentDateStr)}
                  </SwipeTrack>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4 @4xl:hidden">
                  {dayTools}
                </div>
              </div>

              <aside aria-label="Próximos dias" className="hidden flex-col gap-6 @4xl:sticky @4xl:top-8 @4xl:flex">
                <section>
                  <h2 className="text-[17px] font-semibold text-gray-900">Próximos dias</h2>
                  {upcomingByDay.length === 0 ? (
                    <p className="mt-3 text-sm text-gray-500">Nada marcado depois deste dia.</p>
                  ) : (
                    <div className="mt-3 flex flex-col gap-4">
                      {upcomingByDay.map(({ key, label, items }) => (
                        <div key={key}>
                          <Link
                            href={`/agenda?date=${key}`}
                            className="block w-fit text-xs font-medium text-gray-500 first-letter:uppercase hover:text-violet-700"
                          >
                            {label}
                          </Link>
                          <ul className="mt-1.5 overflow-hidden rounded-xl border border-gray-200 bg-white">
                            {items.map((a) => (
                              <li key={a.id} className="border-b border-gray-200 last:border-b-0">
                                <Link
                                  href={`/agenda?date=${key}`}
                                  className="flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-gray-50"
                                >
                                  <span className="w-11 shrink-0 text-sm font-semibold tabular-nums text-gray-900">
                                    {formatTimeBR(a.startTime)}
                                  </span>
                                  <span className="flex min-w-0 flex-col">
                                    <span className="truncate text-sm text-gray-900">
                                      {a.client?.name ?? a.title.split(" - ")[0].trim()}
                                    </span>
                                    {a.serviceType && (
                                      <span className="truncate text-xs text-gray-500">{a.serviceType}</span>
                                    )}
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <div className="flex flex-col items-start gap-2 border-t border-gray-200 pt-4">{dayTools}</div>
              </aside>
            </div>
          </div>
        </AgendaSwipe>
      </div>
    );
  }

  // ── Visão semanal: grade de hora em hora ──
  const weekDaysOf = (startKey: string) =>
    Array.from({ length: 7 }, (_, i) => format(addDays(parseISO(startKey), i), "yyyy-MM-dd"));
  const days = weekDaysOf(weekStartStr);
  const weekTitle = (startKey: string) => {
    const start = parseISO(startKey);
    return `${format(start, "dd/MM")} a ${format(addDays(start, 6), "dd/MM/yyyy")}`;
  };
  const monthTitle = (d: Date) => format(d, "MMMM yyyy", { locale: ptBR });

  // Grade de uma semana: as horas da jornada de qualquer dia, mais as horas com atendimento ou bloqueio.
  const weekGrid = (startKey: string) => {
    const gridDays = weekDaysOf(startKey);
    const buckets = Object.fromEntries(
      gridDays.map((key) => [key, bucketByHour(key, appointments, blockedSlots)])
    );
    const hourList = Array.from(
      new Set(
        gridDays.flatMap((key) => [
          ...workHourRows(schedule, key),
          ...Object.keys(buckets[key].apptsByHour).map(Number),
          ...Object.keys(buckets[key].blockedByHour).map(Number),
        ])
      )
    ).sort((a, b) => a - b);

    return (
      <div
        role="grid"
        aria-label="Semana de hora em hora"
        className="grid grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] overflow-hidden border-y border-gray-200 bg-white md:grid-cols-[3rem_repeat(7,minmax(0,1fr))] md:rounded-xl md:border"
      >
        {/* Cabeçalho: dias */}
        <div className="sticky left-0 z-10 border-b border-gray-200 bg-white" />
        {gridDays.map((key) => {
          const d = parseISO(key);
          const isDayToday = key === todayStr;
          const off = workHourRows(schedule, key).length === 0;
          return (
            <Link
              key={key}
              href={`/agenda?date=${key}`}
              aria-label={off ? `${format(d, "EEEE, d", { locale: ptBR })} (folga)` : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 border-b border-l border-gray-200 py-2 text-center hover:bg-gray-50 ${
                isDayToday ? "bg-amber-50" : off ? "bg-gray-50 opacity-60" : ""
              }`}
            >
              <span
                className={`text-[11px] capitalize md:text-xs ${isDayToday ? "text-violet-700" : "text-gray-500"}`}
              >
                {/* No celular só as 3 primeiras letras ("seg"), para caber a semana inteira. */}
                <span className="md:hidden">{format(d, "EEE", { locale: ptBR }).slice(0, 3)}</span>
                <span className="hidden md:inline">{format(d, "EEE", { locale: ptBR })}</span>
              </span>
              <span
                className={`text-base font-medium leading-none tabular-nums md:text-lg ${
                  isDayToday ? "text-violet-700" : "text-gray-900"
                }`}
              >
                {format(d, "d")}
              </span>
            </Link>
          );
        })}

        {/* Linhas de hora */}
        {hourList.map((hour) => (
          <div key={hour} role="row" className="contents">
            <div className="border-t border-gray-100 bg-white pr-1 pt-2 text-right text-[10px] tabular-nums text-gray-500 md:pr-2 md:text-xs">
              <span className="md:hidden">{hour}h</span>
              <span className="hidden md:inline">{hh(hour)}</span>
            </div>
            {gridDays.map((key) => {
              const appts = buckets[key].apptsByHour[hour] ?? [];
              const blocked = buckets[key].blockedByHour[hour] ?? [];
              const cont = buckets[key].contByHour[hour] ?? [];
              const working = isWorkHour(schedule, key, hour);
              return (
                <div
                  key={key}
                  role="gridcell"
                  className={`flex min-h-14 min-w-0 flex-col gap-1 border-l border-t border-gray-100 p-0.5 md:p-1 ${
                    working ? "" : "bg-gray-50"
                  }`}
                >
                  {blocked.map((slot) => (
                    <BlockedSlotChip
                      key={slot.id}
                      variant="week"
                      id={slot.id}
                      startTime={slot.startTime.toISOString()}
                      endTime={slot.endTime.toISOString()}
                      reason={slot.reason}
                    />
                  ))}
                  {appts.map((appt) => (
                    <WeekAppointmentCard
                      key={appt.id}
                      appointmentId={appt.id}
                      status={appt.status as "SCHEDULED" | "CONFIRMED" | "DONE" | "CANCELLED"}
                      startTime={appt.startTime.toISOString()}
                      endTime={appt.endTime.toISOString()}
                      serverNow={renderedAt}
                      defaultAmount={suggestedAmount(appt)}
                      clientId={appt.clientId}
                      clientName={appt.client?.name ?? appt.title.split(" - ")[0].trim()}
                      serviceType={appt.serviceType}
                      notes={appt.notes}
                      planRemaining={planRemaining(appt)}
                      isPartner={appt.isPartner}
                    />
                  ))}
                  {cont.map((appt) => (
                    <div
                      key={appt.id}
                      className={`flex min-h-11 min-w-0 flex-1 items-center truncate rounded-lg border px-1 text-[10px] text-gray-600 md:px-2 md:text-xs ${
                        APPOINTMENT_STATUS_CARD[appt.status] ?? FALLBACK_STATUS_CARD
                      }`}
                    >
                      {appt.client?.name ?? appt.title.split(" - ")[0].trim()}
                    </div>
                  ))}
                  {working && appts.length === 0 && blocked.length === 0 && cont.length === 0 && (
                    <Link
                      href={`/agenda?view=week&week=${startKey}&date=${key}&novo=${hh(hour)}`}
                      scroll={false}
                      aria-label={`Agendar em ${format(parseISO(key), "d/MM")} às ${hh(hour)}`}
                      className="flex min-h-11 flex-1 items-center justify-center rounded-lg text-xs text-gray-300 transition-colors hover:bg-violet-50 hover:text-violet-700 active:bg-violet-50"
                    >
                      {/* No celular a célula vazia fica limpa (continua tocável para agendar). */}
                      <span className="hidden md:inline">Livre</span>
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  const currentWeekKey = format(startOfWeek(today, { weekStartsOn: 1 }), "yyyy-MM-dd");
  const isCurrentWeek = weekStartStr === currentWeekKey;

  return (
    <div className={pageShell()}>
      <AgendaSwipe
        periodKey={`week:${weekStartStr}`}
        prevHref={`/agenda?view=week&week=${prevWeek}`}
        nextHref={`/agenda?view=week&week=${nextWeek}`}
      >
        <div className="flex flex-col gap-6">
          <AgendaHeader
            view="week"
            eyebrow={
              <SwipeText
                values={[monthTitle(parseISO(prevWeek)), monthTitle(baseDate), monthTitle(parseISO(nextWeek))]}
              />
            }
            subtitle={<SwipeText values={[weekTitle(prevWeek), weekTitle(weekStartStr), weekTitle(nextWeek)]} />}
            showToday={!isCurrentWeek}
            todayHref="/agenda?view=week"
            prevHref={`/agenda?view=week&week=${prevWeek}`}
            nextHref={`/agenda?view=week&week=${nextWeek}`}
            preset={
              novo && /^\d{2}:\d{2}$/.test(novo) && dateParam
                ? { date: dateParam, time: novo, returnTo: `/agenda?view=week&week=${weekStartStr}` }
                : undefined
            }
          />

          {/* Os 7 dias cabem na tela também no celular (colunas estreitas, cartões compactos). */}
          {/* No celular a grade vai de ponta a ponta: cada dia ganha largura para o nome. */}
          {/* Deslizar para o lado troca de semana; a de antes e a de depois já estão desenhadas. */}
          <div className="-mx-5 md:mx-0">
            <SwipeTrack prev={weekGrid(prevWeek)} next={weekGrid(nextWeek)}>
              {weekGrid(weekStartStr)}
            </SwipeTrack>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500" aria-label="Legenda">
            <span className="flex items-center gap-1.5">
              <span className={`h-3 w-4 rounded-sm border ${APPOINTMENT_STATUS_CARD.SCHEDULED}`} aria-hidden /> Agendado
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`h-3 w-4 rounded-sm border ${APPOINTMENT_STATUS_CARD.CONFIRMED}`} aria-hidden /> Confirmado
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`h-3 w-4 rounded-sm border ${APPOINTMENT_STATUS_CARD.DONE}`} aria-hidden /> Concluído
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4">
            <BlockSlotModal
              currentDate={days.includes(todayStr) ? todayStr : weekStartStr}
              blockedSlots={blockedSlots.map((s) => ({
                ...s,
                startTime: s.startTime.toISOString(),
                endTime: s.endTime.toISOString(),
              }))}
            />
            {jornadaLink}
          </div>
        </div>
      </AgendaSwipe>
    </div>
  );
}

function AgendaHeader({
  view,
  eyebrow,
  subtitle,
  showToday,
  todayHref,
  prevHref,
  nextHref,
  preset,
}: {
  view: "day" | "week";
  /** Mês em cima do título; acompanha o deslizar. */
  eyebrow: ReactNode;
  subtitle: ReactNode;
  showToday: boolean;
  todayHref: string;
  prevHref: string;
  nextHref: string;
  preset?: { date: string; time: string; returnTo?: string };
}) {
  const tab = (active: boolean) =>
    `inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium transition-colors ${
      active ? "bg-violet-600 text-white" : "text-gray-600 hover:text-gray-900"
    }`;
  const navBtn =
    "inline-flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 hover:bg-gray-50";

  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-amber-700">{eyebrow}</p>
          <h1 className="font-display text-3xl text-gray-900">Agenda</h1>
          <p className="mt-1 text-sm capitalize text-gray-500">{subtitle}</p>
        </div>
        <NewAppointmentModal
          key={preset ? `${preset.date}-${preset.time}` : "novo"}
          preset={preset}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav
          aria-label="Visão da agenda"
          className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white p-1"
        >
          <Link
            href="/agenda?view=day"
            aria-current={view === "day" ? "page" : undefined}
            className={tab(view === "day")}
          >
            Dia
          </Link>
          <Link
            href="/agenda?view=week"
            aria-current={view === "week" ? "page" : undefined}
            className={tab(view === "week")}
          >
            Semana
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          {showToday && (
            <Link
              href={todayHref}
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-violet-700 hover:bg-gray-100"
            >
              Hoje
            </Link>
          )}
          <SwipeLink
            step={-1}
            href={prevHref}
            aria-label={view === "day" ? "Dia anterior" : "Semana anterior"}
            className={navBtn}
          >
            <ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          </SwipeLink>
          <SwipeLink
            step={1}
            href={nextHref}
            aria-label={view === "day" ? "Próximo dia" : "Próxima semana"}
            className={navBtn}
          >
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </SwipeLink>
        </div>
      </div>
    </header>
  );
}

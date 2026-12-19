"use client";

import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Modal } from "@/components/modal";
import { StatusBadge } from "@/components/status-badge";
import { AppointmentActions } from "@/components/appointment-actions";
import { APPOINTMENT_STATUS, appointmentCardClass } from "@/lib/status-labels";
import { formatTimeBR, formatLongDateBR } from "@/lib/date";

type Status = "SCHEDULED" | "CONFIRMED" | "DONE" | "CANCELLED";

/**
 * Cartão compacto da grade semanal. Tocar abre uma folha com os dados do atendimento
 * e as mesmas ações da visão Dia (confirmar, concluir, faltou, editar, cancelar, reabrir).
 */
export function WeekAppointmentCard({
  appointmentId,
  status,
  startTime,
  endTime,
  serverNow,
  defaultAmount,
  clientId,
  clientName,
  serviceType,
  notes,
  planRemaining = 0,
  isPartner = false,
  hasOpenPayment = false,
}: {
  appointmentId: string;
  status: Status;
  startTime: string;
  endTime: string;
  serverNow: number;
  defaultAmount: number | null;
  clientId: string | null;
  clientName: string;
  serviceType: string;
  notes: string | null;
  planRemaining?: number;
  isPartner?: boolean;
  /** Cobrança pendente, enviada ou vencida: atendido fica azul até receber. */
  hasOpenPayment?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const onTheHour = formatTimeBR(new Date(startTime)).endsWith(":00");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex min-h-11 w-full min-w-0 flex-col justify-center rounded-md border px-[3px] py-1 text-left hover:brightness-[0.97] md:rounded-lg md:px-2 ${
          appointmentCardClass(status, hasOpenPayment)
        }`}
      >
        {/* O status é o contorno e o fundo do cartão (cor igual no celular e no PC).
            No celular a hora só aparece se não for cheia (a linha da grade já diz a hora). */}
        <span
          className={`items-center gap-1 text-[9px] tabular-nums text-gray-600 md:flex md:text-[11px] ${
            onTheHour ? "hidden" : "flex"
          }`}
        >
          {formatTimeBR(new Date(startTime))}
        </span>
        <span className="flex min-w-0 items-start gap-1">
          <span className="line-clamp-2 break-words hyphens-auto text-[10px] font-medium leading-tight text-gray-900 md:line-clamp-1 md:text-xs">
            {clientName}
          </span>
        </span>
        <span className="sr-only">
          {formatTimeBR(new Date(startTime))} · {APPOINTMENT_STATUS[status]?.label}
        </span>
        {isPartner && <span className="truncate text-[9px] font-medium text-amber-700 md:text-[10px]">Parceria</span>}
      </button>

      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="space-y-4 px-6 pt-4 pb-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs capitalize text-gray-500">{formatLongDateBR(new Date(startTime))}</p>
                <h3 className="font-display text-2xl text-gray-900">
                  {formatTimeBR(new Date(startTime))}–{formatTimeBR(new Date(endTime))}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar"
                className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4">
              <div className="min-w-0">
                {clientId ? (
                  <Link
                    href={`/clientes/${clientId}`}
                    className="block truncate text-[15px] font-medium text-gray-900 hover:underline"
                  >
                    {clientName}
                  </Link>
                ) : (
                  <p className="truncate text-[15px] font-medium text-gray-900">{clientName}</p>
                )}
                <p className="text-sm text-gray-500">{serviceType}</p>
                {notes && <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{notes}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <StatusBadge status={status} map={APPOINTMENT_STATUS} />
                {isPartner && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                    Parceria
                  </span>
                )}
              </div>
            </div>

            <AppointmentActions
              appointmentId={appointmentId}
              status={status}
              startTime={startTime}
              endTime={endTime}
              serverNow={serverNow}
              defaultAmount={defaultAmount}
              clientId={clientId}
              clientName={clientName}
              serviceType={serviceType}
              notes={notes}
              planRemaining={planRemaining}
              isPartner={isPartner}
              menuUp
            />
          </div>
        </Modal>
      )}
    </>
  );
}

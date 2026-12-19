type StatusInfo = { label: string; className: string };

export const APPOINTMENT_STATUS: Record<string, StatusInfo> = {
  SCHEDULED: { label: "Agendado", className: "bg-blue-100 text-blue-700" },
  CONFIRMED: { label: "Confirmado", className: "bg-green-100 text-green-700" },
  DONE: { label: "Concluído", className: "bg-amber-50 text-amber-700" },
  CANCELLED: { label: "Cancelado", className: "bg-red-100 text-red-600" },
};

export const PAYMENT_STATUS: Record<string, StatusInfo> = {
  PENDING: { label: "Pendente", className: "bg-amber-100 text-amber-700" },
  SENT: { label: "Enviado", className: "bg-blue-100 text-blue-700" },
  PAID: { label: "Pago", className: "bg-green-100 text-green-700" },
  OVERDUE: { label: "Vencido", className: "bg-red-100 text-red-600" },
  CANCELLED: { label: "Cancelada", className: "bg-gray-100 text-gray-500" },
};

export const MESSAGE_TYPE: Record<string, StatusInfo> = {
  CONFIRMATION: { label: "Confirmação", className: "bg-blue-100 text-blue-700" },
  PAYMENT_LINK: { label: "Pagamento", className: "bg-amber-100 text-amber-700" },
  REENGAGEMENT: { label: "Reengajamento", className: "bg-purple-100 text-purple-700" },
  NO_SHOW: { label: "Não compareceu", className: "bg-orange-100 text-orange-700" },
};

export const FALLBACK_STATUS: StatusInfo = { label: "", className: "bg-gray-100 text-gray-600" };

/** Contorno e fundo pastel do cartão na grade semanal (legenda na mesma ordem). */
export const APPOINTMENT_CARD = {
  scheduled: { label: "Agendado", className: "border-status-scheduled bg-status-scheduled-soft" },
  confirmed: { label: "Confirmado", className: "border-status-confirmed bg-status-confirmed-soft" },
  attended: { label: "Atendido", className: "border-status-attended bg-status-attended-soft" },
  paid: { label: "Pago", className: "border-status-paid bg-status-paid-soft" },
} as const;

export const FALLBACK_STATUS_CARD = "border-gray-200 bg-white";

/**
 * Cor do cartão: antes do atendimento segue o status (mesmo com pacote ou Pix pago adiantado);
 * depois, azul enquanto houver cobrança em aberto e verde quando não há nada a receber.
 */
export function appointmentCardClass(status: string, hasOpenPayment: boolean): string {
  if (status === "SCHEDULED") return APPOINTMENT_CARD.scheduled.className;
  if (status === "CONFIRMED") return APPOINTMENT_CARD.confirmed.className;
  if (status === "DONE") return (hasOpenPayment ? APPOINTMENT_CARD.attended : APPOINTMENT_CARD.paid).className;
  return FALLBACK_STATUS_CARD;
}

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

/** Contorno e fundo pastel do cartão na grade semanal, por status (cancelado não aparece na grade). */
export const APPOINTMENT_STATUS_CARD: Record<string, string> = {
  SCHEDULED: "border-status-scheduled bg-status-scheduled-soft",
  CONFIRMED: "border-status-confirmed bg-status-confirmed-soft",
  DONE: "border-status-done bg-status-done-soft",
};

export const FALLBACK_STATUS_CARD = "border-gray-200 bg-white";

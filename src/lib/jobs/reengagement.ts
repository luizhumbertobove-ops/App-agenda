import { prisma } from "@/lib/prisma";
import { isWhatsappOnline, buildReengagementMessage } from "@/lib/evolution";
import { getSettings } from "@/lib/settings";
import type { MessageTarget } from "@/lib/jobs/confirmations";
import { hasWhatsapp, NO_PHONE } from "@/lib/domain/constants";
import { sendAndLog } from "@/lib/domain/messaging";
import { inactiveSince, sumidoWhere } from "@/lib/domain/inactive";

/** Clientes sem atendimento há mais de N dias e fora do intervalo entre lembretes. */
export async function listReengagementTargets(): Promise<MessageTarget[]> {
  const settings = await getSettings();
  // Reengajamento desativado em Mensagens: ninguém recebe.
  if (!settings.reengagementEnabled) return [];
  const inactivityDays = settings.reengagementInactivityDays;
  const cooldownDays = settings.reengagementCooldownDays;

  // Clientes cujo último atendimento foi há mais de `inactivityDays`
  const clients = await prisma.client.findMany({
    where: { phone: { not: NO_PHONE }, ...sumidoWhere(inactiveSince(inactivityDays)) },
    include: {
      whatsappLogs: {
        where: { type: "REENGAGEMENT" },
        orderBy: { sentAt: "desc" },
        take: 1,
      },
    },
    orderBy: { name: "asc" },
  });

  return clients
    .filter((client) => {
      // Não envia de novo se já enviou dentro do período de cooldown
      const lastMsg = client.whatsappLogs[0];
      return !lastMsg || (Date.now() - lastMsg.sentAt.getTime()) / 86400000 >= cooldownDays;
    })
    .filter((client) => hasWhatsapp(client.phone))
    .map((client) => ({
      clientId: client.id,
      clientName: client.name,
      phone: client.phone,
      message: buildReengagementMessage(client.name, settings.reengagementTemplate),
    }));
}

export async function runReengagementSends() {
  if (!(await getSettings()).reengagementEnabled) return { sent: 0, disabled: true };
  // Servidor fora do ar: não tenta (cada tentativa esperaria o limite de 15s).
  if (!(await isWhatsappOnline())) return { sent: 0, offline: true };
  let sent = 0;
  for (const t of await listReengagementTargets()) {
    try {
      await sendAndLog(t.phone, { clientId: t.clientId, type: "REENGAGEMENT", message: t.message });
      sent++;
    } catch {
      // Continua
    }
  }
  return { sent };
}

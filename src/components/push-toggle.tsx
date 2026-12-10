"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/button";

const CHAVE_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

type Estado = "carregando" | "indisponivel" | "bloqueado" | "inativo" | "ativo";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function inscricaoAtual(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function descobrirEstado(): Promise<Estado> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !CHAVE_PUBLICA) return "indisponivel";
  if (Notification.permission === "denied") return "bloqueado";
  return (await inscricaoAtual()) ? "ativo" : "inativo";
}

function chamarInscricao(method: "POST" | "DELETE", corpo: unknown) {
  return fetch("/api/push/inscricao", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

/** Devolve o estado em que o cartão fica; lança se não der para ativar. */
async function ativarAvisos(chavePublica: string): Promise<Estado> {
  await navigator.serviceWorker.register("/sw.js");
  const permissao = await Notification.requestPermission();
  if (permissao === "denied") return "bloqueado";
  if (permissao !== "granted") return "inativo";

  // subscribe() exige o service worker já ativo.
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(chavePublica),
  });
  try {
    const resposta = await chamarInscricao("POST", subscription);
    if (!resposta.ok) throw new Error(`Inscrição recusada: ${resposta.status}`);
  } catch (erro) {
    // O celular não pode ficar inscrito sem o servidor saber.
    await subscription.unsubscribe();
    throw erro;
  }
  return "ativo";
}

async function desativarAvisos(): Promise<void> {
  const subscription = await inscricaoAtual();
  if (!subscription) return;

  const { endpoint } = subscription;
  await subscription.unsubscribe();
  // Se falhar, o envio apaga a inscrição morta quando receber 410.
  await chamarInscricao("DELETE", { endpoint }).catch(() => {});
}

export function PushToggle() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [ocupado, setOcupado] = useState(false);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    descobrirEstado()
      .then(setEstado)
      .catch(() => setEstado("indisponivel"));
  }, []);

  async function ativar() {
    if (!CHAVE_PUBLICA) return;
    setOcupado(true);
    setFalhou(false);
    try {
      setEstado(await ativarAvisos(CHAVE_PUBLICA));
    } catch {
      setFalhou(true);
    } finally {
      setOcupado(false);
    }
  }

  async function desativar() {
    setOcupado(true);
    try {
      await desativarAvisos();
      setEstado("inativo");
    } catch {
      // O navegador não cancelou a inscrição: segue ativo e dá para tocar de novo.
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-[17px] font-semibold text-gray-900">Avisos no celular</h2>
      <p className="text-sm text-gray-500">Às 20h, se ficou algo do dia, e sábado às 9h, o resumo da semana.</p>

      <div aria-live="polite">
        {estado === "indisponivel" && <p className="mt-3 text-sm text-gray-900">Avisos indisponíveis.</p>}
        {estado === "bloqueado" && (
          <p className="mt-3 text-sm text-gray-900">Os avisos estão bloqueados nas configurações do navegador.</p>
        )}
        {estado === "inativo" && (
          <>
            {falhou && <p className="mt-3 text-sm text-red-700">Não deu para ativar agora. Tente de novo.</p>}
            <Button className="mt-3" onClick={ativar} disabled={ocupado}>
              Ativar avisos
            </Button>
          </>
        )}
        {estado === "ativo" && (
          <>
            <p className="mt-3 text-sm text-gray-900">Avisos ativos neste celular.</p>
            <Button variant="secondary" className="mt-3" onClick={desativar} disabled={ocupado}>
              Desativar
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

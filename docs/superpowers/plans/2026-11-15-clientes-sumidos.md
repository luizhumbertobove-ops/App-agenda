# Clientes sumidos (P2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Filtro "Sumidos" na tela de Clientes, com a mesma régua da automação de saudade, mostrando última visita e se a saudade já foi enviada.

**Architecture:** A regra de "sumido" sai de `src/lib/jobs/reengagement.ts` para `src/lib/domain/inactive.ts`, usada pela automação e pela lista nova `listSumidos`. A tela `src/app/clientes/page.tsx` ganha `?filtro=sumidos`, que troca a consulta e o agrupamento (faixas em vez de letras).

**Tech Stack:** Next.js (App Router, versão com mudanças — ler `node_modules/next/dist/docs/` antes de mexer na página), Prisma 7 + Postgres, Vitest com banco em Docker, Tailwind.

**Spec:** `docs/superpowers/specs/2026-11-15-clientes-sumidos-design.md`

Verificação: (if not exist node_modules npm ci) && npm run test:db && npx vitest run && npx tsc --noEmit && npx eslint src

## Global Constraints

- Sem migration e sem mudar `prisma/schema.prisma`.
- Não envia mensagem nem cria botão de envio.
- A automação de saudade mantém exatamente o comportamento de hoje (quem recebe, intervalo, filtro de telefone).
- Status que contam como visita: `SCHEDULED`, `CONFIRMED`, `DONE` (iguais à automação de hoje).
- Régua: `Settings.reengagementInactivityDays` (padrão 15). Faixa alta fixa em 30 dias.
- Paginação da lista: 60 por página (`PAGE_SIZE` da tela), `?filtro=sumidos&page=N`; a busca `q` filtra dentro dos sumidos.
- Textos e cores seguem `design-system/` (skill `design-system`); textos exatos estão na Tarefa 3.
- Testes: `import { ... } from "vitest"`, banco via `@/test/db` (`resetDb`, `makeClient`, `makeAppointment`), `beforeEach(resetDb)`. Rodar sempre de um caminho com `C:` maiúsculo (o vitest quebra com `c:` minúsculo no Windows) e com o Docker ligado (`npm run test:db`).

## Review Focus

- Cliente com horário marcado no futuro não aparece como sumido, mesmo com a última visita antiga.
- Cliente sem WhatsApp (telefone `NO_PHONE` ou inválido) aparece na lista com "sem WhatsApp", mas continua fora da automação.
- Saudade registrada à mão (log `REENGAGEMENT` com status `manual`) conta como enviada.
- `page` maior que o total de páginas cai na última página, não em lista vazia.
- Se `reengagementInactivityDays` ≥ 30, uma faixa só ("há mais de N dias").

---

### Task 1: Regra de "sumido" num lugar só

**Files:**
- Create: `src/lib/domain/inactive.ts`
- Modify: `src/lib/jobs/reengagement.ts` (bloco `where` de `listReengagementTargets`)
- Test: `src/lib/domain/inactive.test.ts`

**Interfaces:**
- Produces:
  - `export const VISIT_STATUSES = ["SCHEDULED", "CONFIRMED", "DONE"] as const`
  - `export function inactiveSince(days: number, now?: Date): Date` — `now` menos `days` dias.
  - `export function sumidoWhere(since: Date): Prisma.ClientWhereInput` — sem atendimento com `startTime >= since` e status em `VISIT_STATUSES`, e com pelo menos um atendimento.

- [ ] **Step 1: Testes que falham** em `inactive.test.ts` (consultando `prisma.client.findMany({ where: sumidoWhere(since) })`, com `now = 2026-11-15T12:00:00Z`, `since = inactiveSince(15, now)`):
  - `"atendimento DONE há 20 dias: sumido"` → contém o cliente.
  - `"atendimento DONE há 10 dias: não sumido"` → não contém.
  - `"horário futuro marcado: não sumido"` (DONE há 40 dias + SCHEDULED daqui a 3 dias) → não contém.
  - `"sem nenhum atendimento: não sumido"` → não contém.
  - `"só cancelado recente: sumido"` (CANCELLED há 2 dias) → contém (comportamento de hoje, mantido).
  - `"listReengagementTargets usa a mesma regra"`: com `reengagementEnabled` ligado (upsert em `prisma.settings` id `"singleton"`), cliente DONE há 20 dias com telefone válido aparece; um com `NO_PHONE` não aparece; um com log `REENGAGEMENT` de 5 dias atrás não aparece.
- [ ] **Step 2:** `npx vitest run src/lib/domain/inactive.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Criar `inactive.ts` e trocar o `where` de `listReengagementTargets` por `{ phone: { not: NO_PHONE }, ...sumidoWhere(inactiveSince(inactivityDays)) }` (combinar sem perder o `phone`). O resto da função fica igual.
- [ ] **Step 4:** `npx vitest run` → PASS (todos, inclusive `messaging.test.ts`).
- [ ] **Step 5:** Commit `refactor(clientes): regra de cliente sumido num lugar só`.

Critério de pronto: `inactive.ts` existe com as três exportações; `reengagement.ts` não tem mais o `where` próprio de inatividade; os 6 testes passam.

### Task 2: Consulta da lista de sumidos

**Files:**
- Modify: `src/lib/domain/inactive.ts`
- Test: `src/lib/domain/inactive.test.ts`

**Interfaces:**
- Consumes: `sumidoWhere`, `inactiveSince`, `VISIT_STATUSES` (Task 1); `hasWhatsapp` de `@/lib/domain/constants`.
- Produces:
  ```ts
  export type SumidoRow = {
    id: string; name: string; phone: string;
    lastVisit: Date; daysAway: number;        // dias inteiros (floor) entre lastVisit e now
    reengagementSentAt: Date | null;         // último WhatsappLog REENGAGEMENT, qualquer status
    hasWhatsapp: boolean;
  };
  export async function listSumidos(opts: {
    inactivityDays: number; q?: string; page: number; pageSize: number; now?: Date;
  }): Promise<{ total: number; page: number; totalPages: number;
               counts: { over30: number; recent: number }; rows: SumidoRow[] }>;
  ```
  `counts.over30` = `daysAway > 30`; `counts.recent` = o resto. `rows` ordenado por `lastVisit` crescente (mais tempo sumido primeiro), já cortado na página. `page` é limitado a `[1, totalPages]`; `totalPages` ≥ 1.

- [ ] **Step 1: Testes que falham** (mesmo `now`):
  - `"ordena por mais tempo sumido e calcula dias"`: clientes com DONE há 40 e há 20 dias → `rows[0].daysAway === 40`, `rows[1].daysAway === 20`, `counts` `{ over30: 1, recent: 1 }`.
  - `"lastVisit é o atendimento mais recente que conta como visita"`: DONE há 50 e CONFIRMED há 25 → `daysAway === 25`.
  - `"saudade enviada e manual contam"`: um cliente com log `REENGAGEMENT` status `sent`, outro com status `manual`, outro sem log → `reengagementSentAt` preenchido nos dois primeiros, `null` no terceiro; log de outro tipo (`CONFIRMATION`) não conta.
  - `"sem WhatsApp aparece"`: cliente com `NO_PHONE` → está em `rows` com `hasWhatsapp === false`.
  - `"busca filtra dentro dos sumidos"`: `q: "mari"` acha "Maria" (sem diferenciar maiúscula) e não "João".
  - `"página além do total cai na última"`: 3 sumidos, `pageSize: 2`, `page: 9` → `page === 2`, `rows.length === 1`, `totalPages === 2`.
- [ ] **Step 2:** `npx vitest run src/lib/domain/inactive.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `listSumidos` em quatro consultas, sem N+1: (1) `client.findMany` com `sumidoWhere` + filtro `q` (nome `insensitive` ou telefone `contains`), `select` id/name/phone; (2) `appointment.groupBy({ by: ["clientId"], where: { clientId: { in: ids }, status: { in: VISIT_STATUSES } }, _max: { startTime: true } })`; (3) ordenar e cortar a página em memória; (4) `whatsappLog.findMany` `type: "REENGAGEMENT"`, `clientId in` ids da página, `orderBy sentAt desc`, e pegar o primeiro de cada cliente.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat(clientes): consulta de clientes sumidos`.

Critério de pronto: os 6 testes da Task 2 passam junto com os da Task 1; nenhuma consulta dentro de laço.

### Task 3: Filtro "Sumidos" na tela de Clientes

<!-- parar -->

**Files:**
- Modify: `src/app/clientes/page.tsx`
- Create: `src/components/client-filter-tabs.tsx` (server component, só links)

**Interfaces:**
- Consumes: `listSumidos`, `SumidoRow` (Task 2); `getSettings` de `@/lib/settings`; `sumidoWhere`/`inactiveSince` para a contagem do botão (`prisma.client.count`).
- Produces: `ClientFilterTabs({ filtro: "todos" | "sumidos"; sumidosCount: number; q?: string })`.

- [ ] **Step 1:** Ler a skill `design-system` e `node_modules/next/dist/docs/` sobre `searchParams` em página.
- [ ] **Step 2:** `searchParams` passa a aceitar `filtro?: string`. `filtro === "sumidos"` usa `listSumidos({ inactivityDays: settings.reengagementInactivityDays, q, page, pageSize: PAGE_SIZE })`; qualquer outro valor mantém a tela de hoje sem mudança.
- [ ] **Step 3:** `ClientFilterTabs` abaixo da busca: dois links em pílula, "Todos" (`/clientes`, mantendo `q`) e "Sumidos · {N}" (`/clientes?filtro=sumidos`, mantendo `q`), com `aria-current="page"` no ativo e `min-h-11`. A busca (`ClientSearch`) já preserva os outros parâmetros e zera `page`.
- [ ] **Step 4:** No modo sumidos, trocar os grupos por letra por faixas, com o mesmo estilo de cabeçalho (`sticky ... text-xs font-semibold text-gray-500`):
  - `"Há mais de 30 dias · {counts.over30}"` e `"De {N} a 30 dias · {counts.recent}"`; se N ≥ 30, uma só: `"Há mais de {N} dias · {total}"`. Faixa sem ninguém na página não aparece.
  - Linha igual à de hoje (iniciais, nome, link para a ficha), com a segunda linha `"última visita {dd/mm} · há {daysAway} dias"` e uma terceira: `"saudade enviada em {dd/mm}"`, `"saudade ainda não enviada"` ou `"sem WhatsApp"` (quando `hasWhatsapp` é falso, esse texto vence).
  - Eyebrow: `"{total} sumido(s)"` (com `q`: `"{total} sumido(s) para \"{q}\""`).
  - Aviso de uma linha acima da lista quando `settings.reengagementEnabled` é falso: `"A saudade automática está desligada em Mensagens."`
  - Vazio: título `"Ninguém sumido."`, subtítulo `"Todo mundo veio nos últimos {N} dias."` (com `q`: o vazio de busca de hoje).
  - Paginação com os links preservando `filtro=sumidos` (e o `q`, que hoje desliga a paginação; no modo sumidos a paginação vale também com `q`).
- [ ] **Step 5:** `npx tsc --noEmit && npx eslint src && npx vitest run` → PASS. Subir `npm run dev` e abrir `/clientes?filtro=sumidos` no celular (375px) e no PC: faixas, textos e alternador conferem com a spec.
- [ ] **Step 6:** Commit `feat(clientes): filtro de clientes sumidos`.

Critério de pronto: `/clientes` sem `filtro` fica idêntica à de hoje; `/clientes?filtro=sumidos` mostra faixas, última visita e situação da saudade com os textos acima; alternador com contagem; sem erro de tipo ou lint. Parada para o usuário olhar a tela antes do merge.

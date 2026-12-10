# Avisos de pendências por push (P4b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Push no Android às 20h (sem baixa de hoje + sem confirmação de amanhã) e no sábado às 9h (sem baixa da semana + cobranças em aberto), com ativação na tela `/pendencias`.

**Architecture:** Tabela `PushSubscription` guarda os aparelhos. `src/lib/push.ts` envia com `web-push` e apaga inscrição morta. Um cron `/api/cron/pendencias?tipo=dia|semana` monta o texto com as regras de `src/lib/domain/pendencias.ts` (P4a) e só envia se houver pendência. O service worker `public/sw.js` mostra o aviso e abre `/pendencias` no toque.

**Tech Stack:** Next.js App Router (guia `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`), `web-push`, Prisma 7 + Postgres, Vitest com banco em Docker.

**Spec:** `docs/superpowers/specs/2026-12-10-pendencias-sininho-design.md`

**Depende de:** P4a integrado no main (`src/lib/domain/pendencias.ts` e tela `/pendencias`).

Verificação: (if not exist node_modules npm ci) && npm run test:db && npx vitest run && npx tsc --noEmit && npx eslint src

## Global Constraints

- Migration só aditiva, em SQL manual `prisma/migrations/manual_push_subscription.sql` (padrão do projeto). O usuário roda no Supabase quando o pipeline perguntar.
- Variáveis: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Sem elas: o cartão mostra `"Avisos indisponíveis."` e o cron devolve `{ ok: true, sent: 0, motivo: "sem-vapid" }`, sem erro.
- Push só sai quando há pendência; nunca "nada para hoje".
- Crons em UTC: `0 23 * * *` (20h Brasília) e `0 12 * * 6` (sábado 9h). Rotas protegidas por `isCronRequest` e listadas em `PUBLIC_PATHS` de `src/proxy.ts` (como `/api/cron/confirmations`).
- Textos seguem `design-system/` (skill `design-system`); textos exatos nas tarefas.
- Testes: `vitest`, `@/test/db`, `beforeEach(resetDb)`; `web-push` sempre mockado (`vi.mock("web-push")`). `resetDb` precisa limpar a tabela nova.

## Review Focus

- Inscrição respondida com 404 ou 410 é apagada; outro erro (500) mantém a inscrição e não derruba o envio para os outros aparelhos.
- Ativar duas vezes no mesmo aparelho não duplica (upsert por `endpoint`).
- Sábado sem sem-baixa mas com cobranças em aberto envia (o resumo tem as duas partes).
- `tipo` inválido no cron → 400.
- `sw.js` acessível sem login (o `proxy.ts` não pode redirecionar para `/login`).

---

### Task 1: Tabela de aparelhos e rotas de inscrição

**Files:**
- Modify: `prisma/schema.prisma`, `src/generated/prisma/**` (regerar com `npx prisma generate`)
- Create: `prisma/migrations/manual_push_subscription.sql`
- Create: `src/lib/domain/push-subscriptions.ts`, `src/lib/domain/push-subscriptions.test.ts`
- Create: `src/app/api/push/inscricao/route.ts`
- Modify: `src/test/db.ts` (`resetDb` limpa `PushSubscription`)

**Interfaces:**
- Produces:
  - Model `PushSubscription { id String @id @default(cuid()); endpoint String @unique; p256dh String; auth String; createdAt DateTime @default(now()) }`.
  - `export type InscricaoPush = { endpoint: string; keys: { p256dh: string; auth: string } }`
  - `export async function salvarInscricao(i: InscricaoPush): Promise<void>` — upsert por `endpoint`.
  - `export async function removerInscricao(endpoint: string): Promise<void>` — não falha se não existir.
  - `export async function listarInscricoes(): Promise<InscricaoPush[]>`
  - `POST /api/push/inscricao` (corpo `InscricaoPush`) → 204; corpo sem `endpoint`, `keys.p256dh` ou `keys.auth` (strings não vazias) → 400. `DELETE /api/push/inscricao` (corpo `{ endpoint }`) → 204. Autenticadas pelo `proxy.ts`.

- [ ] **Step 1: Testes que falham** em `push-subscriptions.test.ts`:
  - `"salvar duas vezes o mesmo endpoint não duplica"` → `listarInscricoes().length === 1`, com as chaves da segunda chamada.
  - `"remover apaga e remover de novo não falha"`.
- [ ] **Step 2:** `npx vitest run src/lib/domain/push-subscriptions.test.ts` → FAIL.
- [ ] **Step 3:** Model no schema; SQL aditivo (`CREATE TABLE "PushSubscription" (...)` + índice único em `"endpoint"`, sem DROP/ALTER de nada existente), conferindo os nomes de coluna com `npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`; `npx prisma generate`; funções; rota.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat(push): tabela e inscrição de aparelhos`.

Critério de pronto: SQL só cria a tabela e o índice; os 2 testes passam; a rota valida o corpo. Esta tarefa tem migration: o pipeline vai perguntar se a aplicação é manual — rodar o SQL no Supabase antes de responder.

### Task 2: Envio e cron de pendências

**Files:**
- Create: `src/lib/push.ts`, `src/lib/push.test.ts`
- Create: `src/lib/domain/pendencias-push.ts`, `src/lib/domain/pendencias-push.test.ts`
- Create: `src/app/api/cron/pendencias/route.ts`
- Modify: `vercel.json`, `src/proxy.ts` (`PUBLIC_PATHS` ganha `/api/cron/pendencias`), `package.json` (`web-push` e `@types/web-push`)

**Interfaces:**
- Consumes: `listarInscricoes`, `removerInscricao` (Task 1); `listSemBaixa`, `listSemConfirmacao`, `resumoCobrancas`, `inicioDoDiaBR`, `inicioDaSemanaBR` (P4a).
- Produces:
  - `export type AvisoPush = { titulo: string; corpo: string; url: string }`
  - `export function vapidConfigurado(): boolean`
  - `export async function enviarParaTodos(aviso: AvisoPush): Promise<{ enviados: number; removidos: number }>` — 404/410 → `removerInscricao`; outro erro → segue para o próximo.
  - `export async function avisoDoDia(now?: Date): Promise<AvisoPush | null>` — sem baixa de `[inicioDoDiaBR(now), now]` + sem confirmação de `[inicioDoDiaBR(now)+1 dia, inicioDoDiaBR(now)+2 dias)`; `null` se ambos zero. Título `"Fechar o dia"`, corpo `"{a} sem baixa · {b} sem confirmação"` (omitir a parte que for zero), url `/pendencias`.
  - `export async function avisoDaSemana(now?: Date): Promise<AvisoPush | null>` — sem baixa de `[inicioDaSemanaBR(now), now]` + `resumoCobrancas().count`; `null` se ambos zero. Título `"Semana"`, corpo `"{a} sem baixa · {c} cobranças em aberto"` (omitir a parte zero; singular quando 1: `"1 cobrança em aberto"`), url `/pendencias`.
  - `GET /api/cron/pendencias?tipo=dia|semana` → `{ ok: true, sent, removed }`; sem `isCronRequest` → 401; `tipo` inválido → 400; sem VAPID → `{ ok: true, sent: 0, motivo: "sem-vapid" }`; aviso `null` → `{ ok: true, sent: 0 }`.

- [ ] **Step 1: Testes que falham:**
  - `pendencias-push.test.ts` (`now` = quinta `2026-12-10T23:00:00Z`): `"dia sem nada devolve null"`; `"dia com 1 sem baixa e 2 sem confirmação"` → corpo `"1 sem baixa · 2 sem confirmação"`; `"dia só com confirmação omite a baixa"` → `"1 sem confirmação"`; `"semana só com cobranças envia"` → `"1 cobrança em aberto"`; `"semana conta sem baixa desde segunda"` (um de segunda conta, um do domingo anterior não).
  - `push.test.ts` (com `vi.mock("web-push")` e duas inscrições): `"410 apaga a inscrição e segue"` → `{ enviados: 1, removidos: 1 }`; `"500 mantém a inscrição"` → `listarInscricoes().length === 2`.
- [ ] **Step 2:** `npx vitest run src/lib/push.test.ts src/lib/domain/pendencias-push.test.ts` → FAIL.
- [ ] **Step 3:** Instalar `web-push` e `@types/web-push`; implementar; crons no `vercel.json`: `{ "path": "/api/cron/pendencias?tipo=dia", "schedule": "0 23 * * *" }` e `{ "path": "/api/cron/pendencias?tipo=semana", "schedule": "0 12 * * 6" }`.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat(push): avisos de pendências do dia e da semana`.

Critério de pronto: os 7 testes passam; `vercel.json` tem os dois crons; `/api/cron/pendencias` está em `PUBLIC_PATHS` e a rota recusa sem o segredo.

### Task 3: Service worker e ativação na tela

<!-- parar -->

**Files:**
- Create: `public/sw.js`
- Create: `src/components/push-toggle.tsx` (client)
- Modify: `src/app/pendencias/page.tsx` (cartão no fim da tela), `src/proxy.ts` (matcher deixa passar `sw.js`)

**Interfaces:**
- Consumes: `POST`/`DELETE /api/push/inscricao` (Task 1); `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.

- [ ] **Step 1:** Ler o guia `progressive-web-apps.md` e a skill `design-system`.
- [ ] **Step 2:** `sw.js`: no evento `push`, `showNotification(titulo, { body: corpo, icon: "/icon-192.png", data: { url } })`; no `notificationclick`, fecha e abre/foca `data.url`.
- [ ] **Step 3:** `proxy.ts`: o matcher passa a excluir `sw.js` (junto de `manifest.json`), para o arquivo abrir sem login.
- [ ] **Step 4:** `PushToggle`, num cartão `"Avisos no celular"`, com subtítulo `"Às 20h, se ficou algo do dia, e sábado às 9h, o resumo da semana."`:
  - sem suporte (`!("serviceWorker" in navigator) || !("PushManager" in window)`) ou sem a chave pública → `"Avisos indisponíveis."`;
  - permissão negada → `"Os avisos estão bloqueados nas configurações do navegador."`;
  - desativado → botão `"Ativar avisos"` (registra `/sw.js`, pede permissão, `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, `POST`);
  - ativo → texto `"Avisos ativos neste celular."` e botão `"Desativar"` (`unsubscribe` + `DELETE`).
  - Erro de rede → `"Não deu para ativar agora. Tente de novo."`.
- [ ] **Step 5:** `npx tsc --noEmit && npx eslint src && npx vitest run` → PASS; `npm run dev`, abrir `/pendencias` e conferir o cartão nos estados sem chave e desativado; `/sw.js` abre sem login.
- [ ] **Step 6:** Commit `feat(push): ativar avisos no celular`.

Critério de pronto: `/sw.js` responde 200 sem login; o cartão mostra os estados acima; sem erro de tipo ou lint. **Parada:** antes de aprovar o merge, o usuário gera as chaves (`npx web-push generate-vapid-keys`) e cadastra as três variáveis na Vercel; depois do deploy, ativa no Android e espera o aviso das 20h (ou chama o cron com o `CRON_SECRET`).

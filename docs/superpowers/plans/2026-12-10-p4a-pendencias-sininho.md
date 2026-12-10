# Pendências com sininho (P4a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tela `/pendencias` com sem baixa, sem confirmação e cobranças em aberto, e um contador (sem baixa + sem confirmação) na barra lateral e no ícone de Início do celular.

**Architecture:** Regras em `src/lib/domain/pendencias.ts`, com janela de datas como parâmetro (o P4b reusa para o push). A tela é server component. A contagem vem de `GET /api/pendencias/contagem`, buscada pela `Sidebar` (client) ao montar e a cada troca de rota, porque o layout não re-renderiza entre telas.

**Tech Stack:** Next.js App Router (versão com mudanças — ler `node_modules/next/dist/docs/` antes de criar rota e página), Prisma 7 + Postgres, Vitest com banco em Docker, Tailwind, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-10-pendencias-sininho-design.md`

Verificação: (if not exist node_modules npm ci) && npm run test:db && npx vitest run && npx tsc --noEmit && npx eslint src

## Global Constraints

- Sem migration e sem mudar `prisma/schema.prisma`.
- Nenhuma ação nova de dar baixa ou confirmar: cada atendimento leva a `/agenda?date=AAAA-MM-DD` (chave de `dateKeyBR`).
- Datas em Brasília (UTC−3 fixo, como `src/lib/date.ts`).
- Cobranças em aberto (`OPEN_PAYMENT_STATUSES`) aparecem na tela mas **não** entram no número.
- Textos e cores seguem `design-system/` (skill `design-system`); textos exatos na Tarefa 2.
- Testes: `import { ... } from "vitest"`, banco via `@/test/db` (`resetDb`, `makeClient`, `makeAppointment`, `makePayment`), `beforeEach(resetDb)`; atendimento de parceria criado direto com `prisma.appointment.create({ data: { ..., isPartner: true } })`. Rodar de caminho com `C:` maiúsculo e Docker ligado.

## Review Focus

- Atendimento sem baixa de 31 dias atrás não conta; de 29 dias conta.
- Atendimento de hoje que já começou mas não terminou não é "sem baixa" nem "sem confirmação".
- Atendimento `CONFIRMED` de amanhã não conta; `SCHEDULED` sem cliente (evento do Google) não conta.
- Depois de dar baixa na agenda e voltar, a bolinha mostra o número novo (refetch na troca de rota).
- Contagem com resposta diferente de 200 esconde a bolinha sem erro na tela.

---

### Task 1: Regras de pendências

**Files:**
- Create: `src/lib/domain/pendencias.ts`
- Test: `src/lib/domain/pendencias.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Janela = { inicio: Date; fim: Date };
  export type PendenciaAtendimento = { id: string; nome: string; startTime: Date; endTime: Date; dateKey: string };
  export type CobrancaAberta = { id: string; nome: string; amount: number; createdAt: Date };
  export function inicioDoDiaBR(d: Date): Date;            // 00:00 de Brasília do dia de `d`
  export function inicioDaSemanaBR(d: Date): Date;         // segunda 00:00 de Brasília da semana de `d`
  export function janelasDaTela(now?: Date): { semBaixa: Janela; semConfirmacao: Janela };
      // semBaixa: [now − 30 dias, now]; semConfirmacao: [now, inicioDoDiaBR(now) + 2 dias)
  export async function listSemBaixa(j: Janela, now?: Date): Promise<PendenciaAtendimento[]>;
      // endTime >= j.inicio e endTime < min(j.fim, now); status SCHEDULED ou CONFIRMED; mais antigo primeiro
  export async function listSemConfirmacao(j: Janela, now?: Date): Promise<PendenciaAtendimento[]>;
      // startTime >= max(j.inicio, now) e startTime < j.fim; status SCHEDULED; clientId não nulo; isPartner falso; mais cedo primeiro
  export async function resumoCobrancas(): Promise<{ count: number; total: number; maisAntigas: CobrancaAberta[] }>;
      // status em OPEN_PAYMENT_STATUSES; maisAntigas = até 10, createdAt crescente; nome = client.name ?? "Sem cliente"
  export async function contarPendencias(now?: Date): Promise<number>;
      // listSemBaixa + listSemConfirmacao com janelasDaTela(now), via count (não carrega as listas)
  ```
  `nome` do atendimento = `client.name` ou, sem cliente, `title`.

- [ ] **Step 1: Testes que falham** em `pendencias.test.ts`, com `now = new Date("2026-12-10T15:00:00Z")` (quinta, 12h em Brasília):
  - `"inicioDoDiaBR e inicioDaSemanaBR"`: `inicioDoDiaBR(now)` = `2026-12-10T03:00:00Z`; `inicioDaSemanaBR(now)` = `2026-12-07T03:00:00Z`; `inicioDaSemanaBR(new Date("2026-12-07T02:00:00Z"))` (domingo 23h em Brasília) = `2026-11-30T03:00:00Z`.
  - `"sem baixa: janela de 30 dias"`: SCHEDULED que terminou há 29 dias entra; há 31 dias não entra; CONFIRMED de ontem entra; DONE e CANCELLED de ontem não entram.
  - `"em andamento não é pendência"`: atendimento de 11h a 13h de Brasília hoje (`14:00Z`–`16:00Z`), SCHEDULED → não está em `listSemBaixa` nem em `listSemConfirmacao`.
  - `"sem confirmação: hoje mais tarde e amanhã"`: SCHEDULED com cliente hoje às 16h (Brasília) entra; amanhã às 9h entra; depois de amanhã às 9h não entra; CONFIRMED amanhã não entra; SCHEDULED amanhã sem cliente não entra; `isPartner` amanhã não entra.
  - `"cobranças: total e as 10 mais antigas"`: 12 pagamentos PENDING de 10 cada + 1 PAID → `count` 12, `total` 120, `maisAntigas.length` 10, primeiro é o de `createdAt` mais antigo.
  - `"contarPendencias soma só agenda"`: 1 sem baixa + 1 sem confirmação + 2 cobranças → 2.
- [ ] **Step 2:** `npx vitest run src/lib/domain/pendencias.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `pendencias.ts` com Prisma (`findMany` com `include: { client: { select: { name: true } } }`; `count` em `contarPendencias`; `aggregate` + `findMany take 10` em `resumoCobrancas`). `inicioDoDiaBR` pode usar `dateKeyBR(d)` + `"T00:00:00-03:00"`.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat(pendencias): regras de pendências da agenda`.

Critério de pronto: `pendencias.ts` exporta tudo do bloco Interfaces com as assinaturas acima; os 6 testes passam; nenhuma consulta dentro de laço.

### Task 2: Tela de pendências, contagem e bolinha

<!-- parar -->

**Files:**
- Create: `src/app/pendencias/page.tsx`, `src/app/pendencias/loading.tsx` (mesmo padrão de `src/app/clientes/loading.tsx`)
- Create: `src/app/api/pendencias/contagem/route.ts`
- Modify: `src/components/sidebar.tsx`
- Modify: `src/app/page.tsx` (cabeçalho, ao lado do `SyncButton`)

**Interfaces:**
- Consumes: `janelasDaTela`, `listSemBaixa`, `listSemConfirmacao`, `resumoCobrancas`, `contarPendencias` (Task 1).
- Produces: `GET /api/pendencias/contagem` → `200 { count: number }` (autenticada pelo `src/proxy.ts`, como as outras `/api/`).

- [ ] **Step 1:** Ler a skill `design-system` e, em `node_modules/next/dist/docs/`, as páginas sobre route handlers e `usePathname`.
- [ ] **Step 2: Tela `/pendencias`** (`export const dynamic = "force-dynamic"`, `pageShell()` como as outras telas):
  - Eyebrow `"{N} pendência(s) na agenda"` (N = sem baixa + sem confirmação), título `"Pendências"`.
  - Bloco `"Sem baixa · {n}"` com subtítulo `"Atendimentos que já passaram e não foram concluídos (últimos 30 dias)."`; linha: nome e `"{dd/mm} às {hh:mm}"`, link para `/agenda?date={dateKey}`.
  - Bloco `"Sem confirmação · {n}"` com subtítulo `"Hoje e amanhã, ainda sem confirmação do cliente."`; mesma linha.
  - Bloco `"Cobranças em aberto · {count}"` com subtítulo `"Não entram no número de pendências."`, total em `formatCurrencyBR`, até 10 linhas (nome, valor, `"desde {dd/mm}"`) e link `"Ver no Financeiro"` para `/financeiro`.
  - Bloco vazio não aparece. Sem nenhuma pendência de agenda: estado vazio com título `"Tudo em dia."` e subtítulo `"Nenhuma pendência na agenda."` (o bloco de cobranças continua, se houver).
- [ ] **Step 3: Rota de contagem:** `GET` devolve `{ count: await contarPendencias() }`.
- [ ] **Step 4: Barra lateral** (`sidebar.tsx`):
  - Item `{ href: "/pendencias", label: "Pendências", icon: Bell }` logo depois de "Início" na lista do computador/tablet. A barra de baixo do celular continua Início, Agenda, Clientes, Financeiro (definir `mobileMain` e `mobileMore` por `href`, não por posição) e "Pendências" fica fora de "Mais".
  - Estado `count`, buscado com `fetch("/api/pendencias/contagem")` ao montar e quando `pathname` muda; resposta não-200 ou erro → `count = 0`.
  - `count > 0`: bolinha com o número (`"9+"` acima de 9) no item "Pendências" (computador) e sobre o ícone de "Início" (celular), com `aria-label` `"{count} pendências"` no link.
- [ ] **Step 5: Tela inicial:** botão redondo com ícone `Bell` (alvo ≥ 44px, `aria-label="Pendências"`) ao lado do `SyncButton`, levando a `/pendencias`.
- [ ] **Step 6:** `npx tsc --noEmit && npx eslint src && npx vitest run` → PASS. `npm run dev`, abrir `/pendencias` e `/` em 375px e no PC; dar baixa num atendimento na agenda e conferir que a bolinha cai ao trocar de tela.
- [ ] **Step 7:** Commit `feat(pendencias): tela de pendências e contador na navegação`.

Critério de pronto: `/pendencias` mostra os três blocos com os textos acima; contador aparece na lateral e no Início do celular e atualiza ao trocar de tela; barra de baixo do celular igual à de hoje; sem erro de tipo ou lint. Parada para o usuário olhar as telas.

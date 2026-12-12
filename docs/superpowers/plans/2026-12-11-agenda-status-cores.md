# Status por cor no cartão da Semana — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Neste projeto a execução operacional passa pela skill `delegar`.

**Goal:** Mostrar o status do atendimento (Agendado, Confirmado, Concluído) no cartão da visão Semana, no celular e no PC, com contorno colorido e fundo pastel.

**Architecture:** Seis tokens de cor no `@theme` do Tailwind v4 e um único mapa status → classes em `src/lib/status-labels.ts`, consumido pelo cartão, pela continuação e pela legenda.

**Tech Stack:** Next.js (App Router), React, Tailwind v4 (`@theme` em `globals.css`), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-agenda-status-cores-design.md`

## Global Constraints

- Cores exatas: Agendado contorno `#3b82f6` / fundo `#dbeafe`; Confirmado `#5a7d62` / `#d4e6d6`; Concluído `#b98a35` / `#f8eacb`.
- Nomes dos tokens: `--color-status-scheduled`, `--color-status-scheduled-soft`, `--color-status-confirmed`, `--color-status-confirmed-soft`, `--color-status-done`, `--color-status-done-soft`.
- Nenhum hexadecimal solto em componente; contorno sempre nos quatro lados (o design system proíbe borda de um lado só); sem `opacity` para status.
- Textos de interface em português do Brasil, sem emoji. Os rótulos da legenda não mudam: "Agendado", "Confirmado", "Concluído".
- Testes no Windows: subir o banco de teste com `npm run test:db` antes de `npm test` (o `globalSetup` do Vitest exige o container).

## Review Focus

- Status desconhecido (ex.: `CANCELLED` chegando por engano): o cartão deve cair num visual neutro (`border-gray-200 bg-white`), nunca ficar sem contorno. Teste na Tarefa 1.
- Hover no PC: o fundo pastel precisa continuar visível com o mouse em cima (nada de `hover:bg-*` no cartão). Conferência visual na Tarefa 3.
- Atendimento de 2 horas: a continuação na hora seguinte usa a mesma cor do cartão de origem. Conferência visual na Tarefa 3.
- Cartão estreito no celular (390 px, nome longo como "Fernanda Souza"): o contorno e o fundo continuam visíveis com o nome em duas linhas. Conferência visual na Tarefa 3.
- Classes do mapa precisam existir no CSS gerado: o Tailwind só gera classes escritas por extenso no código, então o mapa guarda strings completas, nunca montadas por concatenação. Teste na Tarefa 1.

---

### Task 1: Tokens e mapa de classes por status

**Files:**
- Modify: `src/app/globals.css` (bloco `@theme`, junto das outras cores)
- Modify: `src/lib/status-labels.ts`
- Test: `src/lib/status-labels.test.ts`

**Interfaces:**
- Produces: `APPOINTMENT_STATUS_CARD: Record<string, string>` e `FALLBACK_STATUS_CARD: string`, exportados de `src/lib/status-labels.ts`. Valores:
  - `SCHEDULED`: `"border-status-scheduled bg-status-scheduled-soft"`
  - `CONFIRMED`: `"border-status-confirmed bg-status-confirmed-soft"`
  - `DONE`: `"border-status-done bg-status-done-soft"`
  - `FALLBACK_STATUS_CARD`: `"border-gray-200 bg-white"`

- [ ] **Step 1: Write the failing test** em `src/lib/status-labels.test.ts`

```ts
import { describe, it, expect } from "vitest";
import { APPOINTMENT_STATUS_CARD, FALLBACK_STATUS_CARD } from "@/lib/status-labels";

describe("APPOINTMENT_STATUS_CARD", () => {
  it("dá contorno e fundo próprios a cada status da grade", () => {
    expect(APPOINTMENT_STATUS_CARD.SCHEDULED).toBe("border-status-scheduled bg-status-scheduled-soft");
    expect(APPOINTMENT_STATUS_CARD.CONFIRMED).toBe("border-status-confirmed bg-status-confirmed-soft");
    expect(APPOINTMENT_STATUS_CARD.DONE).toBe("border-status-done bg-status-done-soft");
  });

  it("não tem visual para cancelado e oferece um neutro de reserva", () => {
    expect(APPOINTMENT_STATUS_CARD.CANCELLED).toBeUndefined();
    expect(FALLBACK_STATUS_CARD).toBe("border-gray-200 bg-white");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:db` (uma vez) e depois `npx vitest run src/lib/status-labels.test.ts`
Expected: FAIL, `APPOINTMENT_STATUS_CARD` não exportado.

- [ ] **Step 3: Implement**
  - Em `globals.css`, dentro do `@theme`, os seis tokens com os valores das Global Constraints, com um comentário de uma linha: cores de status do cartão da agenda (exceção registrada no design system: o azul do Agendado não é da paleta).
  - Em `status-labels.ts`, os dois exports com os valores do bloco Interfaces, escritos por extenso.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/status-labels.test.ts`
Expected: PASS (2 testes).

- [ ] **Step 5: Commit**

```bash
git add src/app/globals.css src/lib/status-labels.ts src/lib/status-labels.test.ts
git commit -m "feat(agenda): tokens e mapa de cores por status do atendimento"
```

### Task 2: Cartão, continuação e legenda usam o mapa

**Files:**
- Modify: `src/components/week-appointment-card.tsx:14-26` (remover `STATUS_BG_MOBILE` e `STATUS_DOT`) e `:64-81` (botão e linha da hora)
- Modify: `src/app/agenda/page.tsx:561-568` (bloco `cont`) e `:628-638` (legenda)
- Modify: `design-system/CHANGELOG.md`

**Interfaces:**
- Consumes: `APPOINTMENT_STATUS_CARD`, `FALLBACK_STATUS_CARD` (Task 1).

- [ ] **Step 1: Cartão.** No `<button>`: tirar `border-gray-200`, `hover:bg-gray-50`, `md:bg-white`, o `STATUS_BG_MOBILE` e o `opacity-70` do DONE; aplicar `border` + `APPOINTMENT_STATUS_CARD[status] ?? FALLBACK_STATUS_CARD`; hover com `hover:brightness-[0.97]`. Na linha da hora: remover o `<span>` da bolinha e trocar `text-gray-500` por `text-gray-600`. O resto (`min-h-11`, raios, paddings, regra de esconder a hora cheia no celular, `sr-only`, "Parceria") fica igual.
- [ ] **Step 2: Continuação** (`cont` em `page.tsx`): trocar `bg-violet-50 text-violet-700` por `border` + `APPOINTMENT_STATUS_CARD[appt.status] ?? FALLBACK_STATUS_CARD` + `text-gray-600`; manter tamanho, truncamento e paddings.
- [ ] **Step 3: Legenda:** cada `size-2 rounded-full bg-…` vira `h-3 w-4 rounded-sm border` + a classe do mapa do status correspondente. Rótulos iguais.
- [ ] **Step 4: Design system:** uma linha em `design-system/CHANGELOG.md`, no formato das existentes, datada de 2026-12-11: na Semana, o status passa a ser contorno colorido + fundo pastel no cartão inteiro (celular e PC), legenda em mini-cartões, cores com tokens `status-*`; exceção: Agendado em azul `#3b82f6`/`#dbeafe` por decisão do usuário (o design system previa bege); substitui as entradas de 2026-10-15 e 2026-10-16 sobre o ponto de cor e o fundo no celular.
- [ ] **Step 5: Verificar código**

Run: `npm run typecheck`, `npm run lint` e `npm test`
Expected: sem erros; testes passando.

- [ ] **Step 6: Commit**

```bash
git add src/components/week-appointment-card.tsx src/app/agenda/page.tsx design-system/CHANGELOG.md
git commit -m "feat(agenda): status do atendimento por contorno e fundo pastel no cartão da semana"
```

### Task 3: Conferência no app de verdade

**Files:** nenhum (só verificação)

- [ ] **Step 1: Build:** `npm run build` (no Windows, PowerShell com `C:` maiúsculo). Expected: build sem erros.
- [ ] **Step 2: Visual:** com `npm run dev`, abrir `/agenda?view=week` numa semana com atendimentos dos três status e conferir, com print, em 390 px e em 1280 px: contorno e fundo visíveis nos três status; sem bolinha; legenda em mini-cartões; hover no PC mantém o pastel; continuação de atendimento longo com a cor do status; nome longo em duas linhas sem esconder a cor.
- [ ] **Step 3:** Mostrar os prints ao usuário antes do merge.

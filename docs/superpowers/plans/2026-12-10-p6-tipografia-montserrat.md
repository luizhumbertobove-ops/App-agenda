# Tipografia Montserrat (P6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar Spectral itálico por Montserrat no nome da marca e nos títulos do design system, do app e da vitrine.

**Architecture:** A troca é feita na variável de fonte de display de cada camada (design system, app, vitrine); os usos herdam. Estilos inline com itálico no nome da marca são ajustados um a um.

**Tech Stack:** Next.js (`next/font/google` — ler `node_modules/next/dist/docs/` sobre fontes antes), Tailwind 4 (`@theme inline`), CSS.

**Spec:** `docs/superpowers/specs/2026-12-10-tipografia-montserrat-design.md`

Verificação: (if not exist node_modules npm ci) && npm run test:db && npx vitest run && npx tsc --noEmit && npx eslint src

## Global Constraints

- Nome da marca: Montserrat 300, sem itálico. Rótulo em caixa alta (MASSOTERAPEUTA/MASSOTERAPIA, a palavra que já está em cada lugar): Montserrat 500, `letter-spacing: 0.24em`.
- Títulos: Montserrat 300 em display e títulos de tela/seção; 400 em nome de serviço (`heading-l`). Sem itálico. `letter-spacing: 0` (sai o `-0.015em`).
- Texto corrido, botões, rótulos e números continuam em DM Sans. Nenhuma terceira família.
- Não mexer em ícones/favicon (`public/icon-*.png`, `pwa/`), cores, tamanhos de layout.
- Itálicos que não são da fonte de display ficam (ex.: "Cliente excluído" em `src/app/page.tsx`, nome vazio em `src/app/financeiro/page.tsx`).
- Ler a skill `design-system` antes de cada tarefa.

## Review Focus

- Nenhum `Spectral` sobra em `src/` nem em `design-system/` (fora do `CHANGELOG.md`, que registra a troca).
- Títulos longos (ex.: "Cobranças em aberto", nome de cliente grande na ficha) não estouram a tela em 375px.
- A vitrine carrega só Montserrat, DM Sans e DM Mono do Google Fonts (sem Spectral no `@import`).
- `.font-display` sem `font-style: italic`.

---

### Task 1: Design system (espelho em `design-system/`)

**Files:**
- Modify: `design-system/tokens.css`, `design-system/tokens.json`, `design-system/components.css`, `design-system/README.md`, `design-system/app-kit/*.jsx`, `design-system/CHANGELOG.md`

- [ ] **Step 1:** Em `tokens.css`/`tokens.json`, a fonte de display (`--font-serif-display` / `serif-display`) passa a `"Montserrat", "Helvetica Neue", Arial, sans-serif`; `--text-display-xl`, `--text-display`, `--text-title` e `--text-wordmark` sem `italic`, peso 300; `--text-heading-l` peso 400; comentários que dizem "Spectral" passam a "Montserrat"; `--tracking-tight` deixa de ser usado nos títulos (os papéis de título usam `0`). Manter os nomes das variáveis (outros arquivos dependem deles).
- [ ] **Step 2:** `components.css` e `app-kit/*.jsx`: trocar referências a Spectral e itálico da assinatura/títulos pelas regras acima; o `@import` do Google Fonts (se houver) troca Spectral por `Montserrat:wght@300;400;500`.
- [ ] **Step 3:** `README.md`: reescrever as linhas da **Assinatura tipográfica**, do **Tipo** e da nota de fontes substitutas para Montserrat (nome em Montserrat Light reto; rótulo em caixa alta 500 com 0.24em; títulos em Montserrat 300; nome de serviço 400; DM Sans no corpo). Favicon: registrar que os ícones ainda usam a Spectral desenhada e que refazê-los é outro item.
- [ ] **Step 4:** `CHANGELOG.md`: uma entrada de 10/12/2026 "Tipografia: Montserrat no lugar de Spectral itálico no nome e nos títulos (cartão de visita de 27/10 como referência)".
- [ ] **Step 5:** `grep -rn "Spectral" design-system --include=*.css --include=*.json --include=*.jsx --include=README.md` → nada.
- [ ] **Step 6:** Commit `docs(design-system): Montserrat no nome e nos títulos`.

Critério de pronto: nenhum Spectral em tokens, componentes, app-kit e README; papéis de título sem itálico com os pesos acima; entrada no CHANGELOG.

### Task 2: App (admin)

<!-- parar -->

**Files:**
- Modify: `src/app/layout.tsx`, `src/app/globals.css`, `src/components/sidebar.tsx` (só se o rótulo não estiver nas regras acima)

- [ ] **Step 1:** `layout.tsx`: `Montserrat` de `next/font/google` (`subsets: ["latin"]`, `weight: ["300", "400", "500"]`, `display: "swap"`, `variable: "--font-montserrat"`) no lugar de `Spectral`; a classe do `<html>` usa `montserrat.variable`.
- [ ] **Step 2:** `globals.css`: em `@theme inline`, `--font-serif` vira `--font-display: var(--font-montserrat), "Helvetica Neue", Arial, sans-serif` (atualizar qualquer `font-serif` de Tailwind que dependa dela: `grep -rn "font-serif" src`). `.font-display`: `font-family: var(--font-display)`, `font-style: normal`, `font-weight: 300`, `letter-spacing: 0`; comentário "Títulos de tela: Montserrat Light, como o cartão."
- [ ] **Step 3:** Barra lateral: "Massoterapeuta" com as regras do rótulo (Montserrat 500 via `font-display` + `font-medium`, `uppercase`, `tracking-[0.24em]`).
- [ ] **Step 4:** `npx tsc --noEmit && npx eslint src && npx vitest run` → PASS; `grep -rn "Spectral\|font-spectral" src` → só `src/app/vitrine/` (tarefa 3). `npm run dev` e conferir em 375px e no PC: Início, Agenda, Clientes, ficha de cliente, Financeiro, Pendências.
- [ ] **Step 5:** Commit `feat(app): títulos e marca em Montserrat`.

Critério de pronto: admin sem Spectral; títulos de tela em Montserrat 300 reto; nenhum título estoura em 375px. Parada para o usuário olhar as telas do admin.

### Task 3: Vitrine

**Files:**
- Modify: `src/app/vitrine/bove-ds.css`, `src/app/vitrine/page.tsx`, `src/components/vitrine/ds/ServiceCard.tsx`, `src/components/vitrine/service-list.tsx`

- [ ] **Step 1:** `bove-ds.css`: `@import` do Google Fonts troca `Spectral:ital,wght@...` por `Montserrat:wght@300;400;500` (mantém DM Sans e DM Mono); `--font-serif-display` → `"Montserrat","Helvetica Neue",Arial,sans-serif`; `--type-display` e `--type-title` sem itálico; `h1–h4` com `letter-spacing: 0`.
- [ ] **Step 2:** `vitrine/page.tsx`: a assinatura (linha com `fontStyle: "italic"`) passa a `fontStyle: "normal"`, peso 300, `letterSpacing: 0`; o rótulo abaixo dela segue as regras do rótulo.
- [ ] **Step 3:** `ServiceCard.tsx` e `service-list.tsx`: nome de serviço em peso 400, sem itálico.
- [ ] **Step 4:** Verificação do plano → PASS; `grep -rn "Spectral" src` → nada. `npm run dev`, abrir `/vitrine` e `/vitrine/agendar` em 375px e no PC.
- [ ] **Step 5:** Commit `feat(vitrine): marca e títulos em Montserrat`.

Critério de pronto: vitrine sem Spectral (CSS e import); assinatura reta em Montserrat 300; nomes de serviço 400; layout sem estouro em 375px. Depois do merge: atualizar o artefato publicado do design system numa sessão (fora do pipeline).

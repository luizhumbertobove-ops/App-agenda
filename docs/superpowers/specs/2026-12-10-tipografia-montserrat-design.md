# Tipografia Montserrat (P6) — desenho curto

Data: 10/12/2026 · Item P6 da fila única · Tamanho: mudança média (muitos arquivos, uma ideia)

## Intenção

Em 27/10, no cartão de visita novo, o Beto escolheu **Montserrat Light** para "Humberto Bove" e Montserrat em caixa alta com espaçamento largo para "MASSOTERAPEUTA". A marca passa a ter uma fonte só, igual ao cartão, no app, na vitrine e no design system. Hoje tudo usa Spectral itálico.

## Objetivos

- **Nome da marca** ("Humberto Bove"): Montserrat 300, reto (sem itálico), em todos os lugares onde hoje é Spectral itálico.
- **Rótulo** ("MASSOTERAPEUTA"/"MASSOTERAPIA", mantendo a palavra de cada lugar): Montserrat 500, caixa alta, espaçamento 0.24em.
- **Títulos** (escolha do usuário em 10/12: "nome e títulos"): `.font-display` do app e os títulos da vitrine (h1–h4, `--type-display`, `--type-title`, `--type-heading-l`) passam a Montserrat — 300 em display e títulos de tela/seção, 400 em nome de serviço (`heading-l`). Sem itálico; espaçamento 0 (Montserrat já é larga; o `-0.015em` da Spectral sai).
- **Texto corrido fica em DM Sans** (corpo, botões, rótulos, números). Continua sendo duas famílias.

## Não objetivos

- Ícones do app e favicon (hoje "Humberto / Bove" em Spectral desenhado na imagem): ficam como estão; refazer é outro item.
- Cores, tamanhos e espaçamentos de layout.
- O artefato publicado do design system ("Humberto Bove Massoterapia" no claude.ai) não entra no pipeline: é atualizado numa sessão depois do merge, a partir do espelho `design-system/`.

## Anti-objetivos

- Título que quebra linha ou estoura no celular (Montserrat é mais larga que Spectral): conferir os títulos longos em 375px.
- Uma terceira família de texto.
- Restos de Spectral (fonte carregada à toa ou trecho esquecido em itálico).

## Abordagens

1. **Trocar no token** (escolhida): uma variável de fonte de display no app (`globals.css` + `next/font`), uma na vitrine (`bove-ds.css`), uma no design system (`tokens.css`/`tokens.json`); os usos herdam. Os poucos estilos inline com `fontStyle: "italic"` são ajustados um a um.
2. Trocar classe por classe nas 32 telas: mais diff, mais chance de esquecer uma.

## Decisões do como

- App: `next/font/google` `Montserrat` (pesos 300, 400, 500; `display: "swap"`; variável `--font-montserrat`) no lugar de `Spectral` em `src/app/layout.tsx`; `--font-serif` vira `--font-display` em `globals.css` e `.font-display` usa Montserrat 300, normal, `letter-spacing: 0`.
- Vitrine: `bove-ds.css` importa Montserrat (300, 400, 500) no lugar de Spectral; `--font-serif-display` aponta para Montserrat; `--type-display`/`--type-title` sem itálico.
- Design system (`design-system/`): `tokens.css`, `tokens.json`, `components.css`, `README.md` (seções de assinatura e tipo), `app-kit/*.jsx` e uma linha no `CHANGELOG.md`.

## Fica com o construtor

- Ajuste fino de tamanho onde um título ficar largo demais no celular (preferir `text-balance`/quebra a reduzir a fonte).

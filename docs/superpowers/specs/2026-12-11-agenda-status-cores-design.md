# Status do atendimento no cartão da Semana — desenho

**Data:** 2026-12-11 · **Tamanho:** mudança pequena · **Mockup aprovado:** Subframe, projeto "Pipeline painel", canvas "Agenda · status dos atendimentos" (telas "Semana · celular" e "Semana · PC").

## Por quê

No celular o status do atendimento (Agendado, Confirmado, Concluído) não aparece no cartão da visão Semana. Não é coisa do Android, é de qualquer tela abaixo de 768 px:

- a bolinha de status fica dentro da linha da hora (`src/components/week-appointment-card.tsx`), e no celular essa linha some quando o horário é cheio, que é a maioria;
- o substituto do celular, o fundo por status (`STATUS_BG_MOBILE`: `blue-50`, `green-50`, `amber-50`), virou creme com o tema: contraste de 1,04 a 1,11 contra a grade;
- no PC, `bg-blue-400` não existe no tema e cai no azul padrão do Tailwind; a bolinha dourada tem contraste 2,1.

O Beto usa o app principalmente no celular. O objetivo é bater o olho e saber o status.

## O que muda

Cada status pinta o cartão inteiro: contorno de 1 px na cor do status e fundo pastel da mesma cor. Vale igual no celular e no PC. A bolinha sai; a legenda abaixo da grade vira três mini-cartões com as mesmas cores.

| Status | Contorno | Fundo pastel | Contraste do contorno no creme `#fffbf5` |
|---|---|---|---|
| Agendado | `#3b82f6` | `#dbeafe` | 3,6 |
| Confirmado | `#5a7d62` | `#d4e6d6` | 4,5 |
| Concluído | `#b98a35` | `#f8eacb` | 3,0 |

Detalhes:

- As seis cores viram tokens semânticos no `@theme` de `src/app/globals.css` (`status-scheduled`, `status-scheduled-soft`, `status-confirmed`, `status-confirmed-soft`, `status-done`, `status-done-soft`). Nada de hexadecimal solto nas telas.
- Um só mapa de status para classes, usado pelo cartão, pela continuação e pela legenda, para os três nunca divergirem.
- A hora dentro do cartão passa de `gray-500` para `gray-600`: sobre os pastéis o `gray-500` cai para 4,0–4,4; o `gray-600` fica acima de 6.
- Concluído perde o `opacity-70`: a cor já diz que acabou, e o design system só permite transparência no cabeçalho e no scrim.
- Hover no PC escurece de leve sem apagar o pastel (hoje `hover:bg-gray-50` trocaria o fundo).
- Some o fundo por status só do celular e o `md:bg-white`: o mesmo cartão vale nas duas larguras.
- A continuação de um atendimento de mais de uma hora (o bloco `cont` em `src/app/agenda/page.tsx`) segue as cores do status do atendimento.
- O resto do cartão fica como está: a hora some no celular quando é cheia, o nome usa até duas linhas, a etiqueta "Parceria" continua.

## Fora do escopo

- Visão Dia e a folha do atendimento, que usam o selo de texto (`StatusBadge`). Nele o "Agendado" é bege; alinhar com o azul fica para decidir depois.
- Cancelados e faltas: não aparecem na grade (a consulta filtra `CANCELLED`, e "Faltou" vira `CANCELLED`).
- Cartão de horário bloqueado.

## Abordagens consideradas

- **Status pela forma** (tracejado para agendado, cheio para confirmado, apagado para concluído): funciona sem cor e não ocupa espaço. Proposta inicial; o usuário preferiu cor, mais imediata.
- **Ícone de status** no lugar da bolinha: pequenos, os ícones se confundem, e ocupam uma linha do cartão.
- **Escolhida (decisão do usuário):** contorno colorido mais fundo pastel, mantendo as cores de hoje. Os tons foram ajustados no mockup: o verde ficou um pouco mais verde (o sálvia em pastel parecia o cartão cinza de bloqueio) e o fundo dourado ficou mais claro (o que já passou não deve gritar mais que o que vem).

## Exceção ao design system

O azul do Agendado não é da paleta da marca: o design system previa bege. Decisão do usuário: manter o azul. Registrar em `design-system/CHANGELOG.md`.

## Limite conhecido

Por depender de cor, sálvia e dourado podem se confundir para quem tem daltonismo vermelho-verde. Ajudam a diferença de claridade entre os dois e a posição na semana (o que já passou é concluído).

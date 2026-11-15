# Clientes sumidos (P2) — desenho curto

Data: 15/11/2026 · Item P2 da fila única · Tamanho: mudança pequena

## Intenção

O Beto quer ver, toda semana, quem parou de vir e se essa pessoa já recebeu a mensagem de saudade automática. Hoje a automação existe (`src/lib/jobs/reengagement.ts`, cron diário), mas não há onde ver quem está sumido; o histórico de Mensagens mostra só as 30 últimas mensagens de todos os tipos misturadas.

## Objetivos

- Filtro **Sumidos** na tela de Clientes (`/clientes?filtro=sumidos`).
- Mesma régua da automação de saudade: sem atendimento (feito ou marcado) há mais de `reengagementInactivityDays` dias (padrão 15) e com pelo menos um atendimento na história.
- Duas faixas na lista: **há mais de 30 dias** e **de N a 30 dias** (N = régua das Mensagens).
- Em cada pessoa: última visita (data e "há X dias") e a situação da saudade: "saudade enviada em dd/mm", "saudade ainda não enviada" ou "sem WhatsApp".

## Não objetivos

- Não envia nada nem tem botão de envio (decisão do usuário, 15/11).
- Não muda a régua da automação. Os detalhes conhecidos ficam como estão e anotados: horário passado sem baixa conta como visita; quem só tem cancelados entra como sumido.
- Sem migration, sem campo novo.

## Anti-objetivos

- Duas réguas diferentes (a lista dizer "sumido" e a automação discordar). A regra mora num lugar só e as duas usam.
- Lista que carrega a história inteira de atendimentos de cada cliente.

## Abordagens consideradas

1. **Filtro em Clientes** (escolhida pelo usuário): reaproveita busca, layout e paginação, e é onde o Beto já procura cliente.
2. Seção em Mensagens: junta "quem sumiu" com "o que foi enviado", mas a tela já é cheia.
3. Tela própria `/clientes/sumidos` com card na tela inicial: mais destaque, mais coisa para manter.

## Como fica

```
Clientes                                  [Importar] [Novo cliente]
[ buscar...                                                     ]
( Todos )  ( Sumidos · 12 )

HÁ MAIS DE 30 DIAS · 5
 MA  Maria Alves        última visita 02/09 · há 74 dias     >
     saudade enviada em 10/11
 ...
DE 15 A 30 DIAS · 7
 JS  João Souza         última visita 25/10 · há 21 dias     >
     saudade ainda não enviada
```

Texto e cores seguem o design system (`design-system/`, skill `design-system`).

## Decisões do como

- **Regra num lugar só:** novo `src/lib/domain/inactive.ts` com o `where` de "sumido" (sem atendimento SCHEDULED/CONFIRMED/DONE desde a data de corte, e com algum atendimento). `listReengagementTargets` passa a usar esse `where` e mantém o próprio filtro de telefone e intervalo. Comportamento da automação idêntico ao de hoje (teste prova).
- **Consulta da lista** (`listSumidos`), sem N+1: (1) clientes sumidos com só id, nome e telefone; (2) `groupBy` de atendimento por cliente com o `_max(startTime)` dos status que contam como visita; (3) ordena por mais tempo sumido, corta a página; (4) último log `REENGAGEMENT` só dos clientes da página. Falha de envio não grava log, então log existente = enviada.
- **Paginação:** mesmo `PAGE_SIZE` da tela (60), `?filtro=sumidos&page=N`. A busca `q` também filtra dentro dos sumidos.
- **Contagem no botão "Sumidos · N"** vem da mesma regra (`count`).
- Se a saudade estiver desligada em Mensagens, a lista aparece igual, com um aviso de uma linha: "A saudade automática está desligada em Mensagens."

## Fica com o construtor

- Componente do alternador Todos/Sumidos (link simples com `aria-current`, alvo de toque ≥ 44px).
- Se N ≥ 30, uma faixa só ("há mais de N dias").
- Estado vazio do filtro: "Ninguém sumido. Todo mundo veio nos últimos N dias."

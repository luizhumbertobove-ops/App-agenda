# Pendências com sininho e push (P4) — desenho

Data: 10/12/2026 · Item P4 da fila única · Tamanho: projeto, em duas entregas (P4a sininho, P4b push)

## Intenção

O Beto quer fechar o dia e a semana sem nada pendurado. Um número de pendências sempre à vista o incomoda o bastante para entrar e resolver; no fim do dia e no sábado, o celular avisa. Pedido de 03/11 ("ícone de notificações... estimula o usuário a ir lá e fechar a agenda"), decisões tomadas em 10/12.

## Objetivos

**P4a — sininho (sem banco novo)**
- Tela `/pendencias` com três blocos:
  1. **Sem baixa:** atendimento que já terminou (`endTime` < agora) e continua `SCHEDULED` ou `CONFIRMED`, dos últimos 30 dias.
  2. **Sem confirmação:** atendimento `SCHEDULED` (ainda não `CONFIRMED`) de hoje que ainda não começou, ou de amanhã. Só atendimentos com cliente (`clientId` preenchido) e fora os de parceria (`isPartner`). *(Decisão do Claude: evento do Google sem cliente não conta.)* Quem já recebeu o WhatsApp de confirmação e não respondeu continua contando — é exatamente quem o Beto precisa cobrar.
  3. **Cobranças em aberto:** pagamentos com status em `OPEN_PAYMENT_STATUSES`; mostra total e até 10 mais antigas, com link para Financeiro. **Não entram no número.**
- Número = (1) + (2). Aparece:
  - no computador, num item novo "Pendências" da barra lateral (ícone de sino), com bolinha de número;
  - no celular, como bolinha sobre o ícone de **Início** na barra de baixo, e num botão de sino no canto do título da tela inicial que leva a `/pendencias`.
- Número zero: sem bolinha. Tela vazia: "Tudo em dia. Nenhuma pendência na agenda."
- Cada atendimento da lista leva ao dia na agenda (`/agenda?date=AAAA-MM-DD`), onde as ações de dar baixa e confirmar já existem.

**P4b — push no Android**
- Na tela `/pendencias`, um cartão "Avisos no celular" com botão **Ativar avisos** (pede permissão e cadastra o aparelho) e, se ativo, **Desativar**.
- Todo dia às **20h** (Brasília): se houver sem baixa de hoje ou sem confirmação de amanhã, push "Fechar o dia: 2 sem baixa, 1 sem confirmação". Sem pendência, não envia.
- Sábado às **9h**: resumo da semana: "Semana: 3 sem baixa · 4 cobranças em aberto". "Sem baixa" conta só os atendimentos de segunda a sábado desta semana; "cobranças" é o total em aberto (o mesmo número do bloco 3). Sem nada, não envia. *(Decisão do Claude.)*
- Às 20h a janela é "sem baixa de hoje" + "sem confirmação de amanhã" (às 20h quase nada de hoje ainda vai começar). *(Decisão do Claude.)*
- Tocar no push abre `/pendencias`.

## Não objetivos

- iPhone e computador não são alvo do push (o Beto usa Android); se funcionar neles, ótimo, mas sem aviso especial nem teste.
- Nenhuma ação nova de dar baixa ou confirmar: a lista leva à agenda.
- Push a cada pendência nova (descartado: tocaria várias vezes por dia).
- Pendências de pacote, vitrine ou avaliações.

## Anti-objetivos

- Número que nunca zera. Por isso cobrança fica fora do número e "sem baixa" olha só 30 dias para trás. Atendimentos antigos que vieram da sincronização com o Google e nunca ganharam baixa não podem travar o contador.
- Push sem pendência ("Nada para hoje") — só envia quando há o que fazer.
- Bolinha desatualizada depois de dar baixa.

## Abordagens consideradas

1. **Item na navegação + bolinha no Início do celular + tela `/pendencias`** (escolhida em 10/12): número visível em qualquer tela sem tomar espaço da barra de baixo.
2. Sininho flutuante no topo de todas as telas: disputa o canto direito com botões como "Novo cliente" e cobre conteúdo ao rolar.
3. Só na tela inicial: o número só aparece quando o Beto abre o Início.

Canal: push no Android (escolhido em 10/12) em vez de só no app ou WhatsApp para o próprio Beto.

## Decisões do como

- **Regras num lugar só:** `src/lib/domain/pendencias.ts` com as consultas dos três blocos e a contagem; a tela, a contagem da bolinha e o push usam as mesmas funções. As funções de "sem baixa" e "sem confirmação" recebem a janela (início e fim) como parâmetro, para servir à tela (30 dias / hoje+amanhã), às 20h (hoje / amanhã) e ao sábado (segunda a sábado). Datas em Brasília com os utilitários de `src/lib/date.ts`.
- **Bolinha atualizada:** o layout persiste entre telas no App Router, então a contagem vem de `GET /api/pendencias/contagem` (`{ count }`), buscada pela barra lateral ao montar e a cada troca de rota. Rota autenticada como as outras `/api/`. Se a resposta não for 200 (sessão caiu), a bolinha some em silêncio. *(Decisão do Claude.)*
- **Push:** padrão do guia `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md` (service worker `public/sw.js`, biblioteca `web-push`, chaves VAPID em variáveis de ambiente). `sw.js` precisa passar pelo `src/proxy.ts` sem login (hoje o matcher só libera imagens e `manifest.json`).
- **Banco (P4b):** tabela nova `PushSubscription` (`id`, `endpoint` único, `p256dh`, `auth`, `createdAt`). SQL aditivo manual em `prisma/migrations/manual_push_subscription.sql`, como as outras migrations do projeto; o Beto/usuário roda no Supabase quando o pipeline perguntar. Inscrição que o serviço de push responder 404/410 é apagada.
- **Crons (P4b):** `vercel.json` ganha `/api/cron/pendencias?tipo=dia` às `0 23 * * *` (20h Brasília) e `/api/cron/pendencias?tipo=semana` às `0 12 * * 6` (sábado 9h). Protegidos por `isCronRequest`.
- **Variáveis novas (P4b):** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` do Beto). Configuradas na Vercel pelo usuário antes do merge; sem elas o cartão mostra "Avisos indisponíveis" e o cron não envia nada, sem erro.
- Textos e cores seguem o design system (`design-system/`, skill `design-system`).

## Fica com o construtor

- Ícone (`Bell` do lucide) e estilo da bolinha dentro do design system.
- Ordem dentro de cada bloco (sugestão: mais antigo primeiro em "sem baixa", mais cedo primeiro em "sem confirmação").
- Texto exato do push dentro do tom do design system, mantendo os números.

# MTM Charts — gráficos e alertas sem TradingView pago

`/mtmcharts` (e app instalável: manifesto `public/mtmcharts.webmanifest`; entrada em app-mobile → Apps).

## Como encaixa

| Peça | Onde | Nota |
|---|---|---|
| Gráfico | `components/funded/funded-grafico.tsx` (o do WebTrader) sem negociação | Lightweight Charts v5 (Apache 2.0, atribuição no rodapé), indicadores (EMA/SMA/BB/VWAP/RSI/MACD), desenhos, tipos de gráfico, multi-timeframe |
| Estudos MTM | `lib/estudos/*` — Pine portado para TypeScript | DEFY, RocketNova, TrendShot, Premium Scanner, GoldKiller, MTM Scanner, Sensei |
| Estratégias → webhook | `lib/mtmcharts/estrategias.ts` | último sinal de cada motor + o **mesmo JSON** do `alert()` do Pine |
| Avaliador | `lib/mtmcharts/avaliar.ts` | só velas fechadas («Once Per Bar Close»), dedupe por alerta+vela, notificação na app, POST ao webhook |
| API | `/api/mtmcharts/alertas`, `/api/mtmcharts/alertas/[id]`, `/api/mtmcharts/avaliar` | GET avaliar = CRON_SECRET (todos); POST = utilizador («Avaliar agora») |
| Corrida contínua | VPS `mtm-vigias`, tarefa `mtmcharts-alertas` (20 s) | acrescentar a `VIGIAS_TAREFAS` e recompilar o worker |
| Tabelas | migração `302_mtmcharts_alertas.sql` | `mtmcharts_alertas`, `mtmcharts_disparos` (RLS do dono) |

## Destinos de um alerta

- `app` — só notificação (tabela `notifications`).
- `url` — webhook próprio (https público), corpo = JSON do Pine ou mensagem com `{{ticker}} {{close}} {{interval}} {{time}}`.
- `mtm` — o webhook de sempre `/api/webhooks/tradingview?strategy=<x>&secret=<TRADINGVIEW_WEBHOOK_SECRET>`.
  Só administradores. **Em sombra** até `MTMCHARTS_WEBHOOK_MTM_ATIVO=1` na Vercel/VPS: um sinal deste
  webhook entra no copy trading real, por isso liga-se de propósito.

## O que falta para trocar o TradingView de vez

1. Portar para `lib/estudos` os Pine que ainda não estão: Golden Zone, Quantum, SniperPro, Aurum Flow.
2. Seguimentos (tp1/tp2/sl/be) no formato do Pine da DEFY/RocketNova — hoje o servidor manda a entrada e o
   signal-tracker segue a trade, como já acontece com o Quantum.
3. Velas: vêm das referências públicas (Binance/Yahoo reescaladas ao preço da casa). Diferenças de
   poucos pips para o feed do TradingView mudam sinais na margem — comparar lado a lado antes de desligar alertas TV.
4. Pine arbitrário (scripts de terceiros): o PineTS (LuxAlgo) corre Pine em JS mas é **AGPL-3.0** —
   usar num site fechado obriga a abrir o código ou a licença comercial. Por isso os nossos scripts portam-se.

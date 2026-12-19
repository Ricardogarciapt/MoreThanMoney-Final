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

## 16/12/2026 — aspecto e funções ao estilo do TradingView

- **Barra de cima**: símbolo, `ƒx Indicadores` (atalho `/`), `Alerta` (Alt+A), vista **Gráfico | Negociar**, Consola Pine e painel lateral.
- **Negociar**: o WebTrader inteiro (`FundedWebtrader`) com as contas ligadas do utilizador — MTM Funded, MT5/TradeLocker do MTM Auto e T2T. Ordem desenhada no gráfico (ferramenta Long/Short, SL/TP arrastáveis); conta real pede sempre confirmação.
- **Indicadores** (`components/mtmcharts/dialogo-indicadores.tsx`): estratégias MTM (uma de cada vez, todas as de `ESTUDOS_WEBTRADER`) + biblioteca gratuita de 26 indicadores escritos por nós (`lib/webtrader/indicadores.ts`, inclui o Momentum by MTM). Teste: `node_modules/.bin/tsx lib/webtrader/__tests__/indicadores.check.ts`.
- **Desenhos**: a barra lateral (horizontal, tendência, Fibonacci, texto) volta só no MTM Charts (`desenhos` no `FundedGrafico`).
- **Consola Pine** (`components/mtmcharts/consola.tsx`): scripts do utilizador em `mtmcharts_scripts` (migração 303), importar do TradingView (link + código open-source, autor/licença), **permanente** (admin) = disponível a todos. A fonte dos Pine MTM (`docs/pine`) só sai pela rota `/api/mtmcharts/pine-mtm`, que recusa quem não é admin; um script permanente da casa (sem origem TV) não devolve o código a quem não é o dono.
- Momentum by MTM: `docs/pine/momentum-mtm.pine` (nosso, cinco confirmações), substitui os dois estudos de terceiros do scanner mobile.
- Falta: motor Pine próprio (correr os scripts da consola no gráfico), alvo = os Pine de `docs/pine` com os mesmos sinais do TradingView.

## Orderflow e previsões (19/12/2026)

- **Definições › Orderflow e previsões** liga cada peça (tudo desligado por omissão): delta e CVD em painéis, perfil de volume (POC, VAH/VAL de 70 %, velas visíveis ou dia UTC), footprint (venda × compra por nível, só com zoom, desequilíbrios 3:1 a cor), cone de volatilidade (±1σ/±2σ, √n) e regressão linear prolongada.
- **Orderflow calculado na VPS** pelo `services/funded-motor/orderflow.ts`, dentro do motor: cripto com negócios reais da Binance (`@aggTrade`, lado agressor, preço deslocado pela base motor−Binance); corretora (forex, metais, índices) aproximado pela regra do tick. Baldes de 1 min, 6 h em memória (reiniciar o motor apaga). Servido em `GET https://stream.morethanmoney.pt/precos/orderflow?s=SYM&desde=<seg>&niveis=0|1` (sem segredo, CORS aberto). `ORDERFLOW=0` desliga; `ORDERFLOW_BINANCE` escolhe os pares.
- Browser: `lib/mtmcharts/orderflow.ts` (poll de 3 s por símbolo, contas) + `components/mtmcharts/orderflow-grafico.ts` (primitiva no gráfico). Delta/CVD passam por `INDICADORES_ORDERFLOW` em `lib/webtrader/indicadores.ts`.
- As previsões são cenários estatísticos, não sinais: nada de números de acerto.

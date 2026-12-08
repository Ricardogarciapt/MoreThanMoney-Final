# Thinkerbell — agente de validação (papel e só leitura)

Data: 08/12/2026 · Pedido do Ricardo · Estudo do artigo «One-Person Hedge Fund on Claude» (ver `/mnt/project-files/estudos/quant-fundo-um-homem-claude-2026-12-08.md`).

## O que é

Um agente separado dos agentes trader e cripto. Não decide entradas, não escreve regras e não toca em contas, rotas de cópia nem ordens. Investiga e valida:

1. **Regista cada hipótese testada** em `estudo_hipoteses` (inclui as rejeitadas). N = total de tentativas, sem exceção.
2. **Corre backtest e forward** de uma estratégia-alvo, com custos reais e custos a dobrar.
3. **Aplica os 7 portões** de `lib/thinkerbell/portoes.ts` (amostra, lucrativo, custos a dobrar, dados não vistos, walk-forward, t > 3, Sharpe deflacionado ≥ 0,95).
4. **Publica um relatório** no `/admin/centro?s=estudo`. Não altera a régua de `agente_trader` nem `guarda.ts` sem OK do Ricardo.

## Alvo escolhido: MTM Premium Scanner (`docs/pine/mtm-premium-scanner.pine`)

Razões:
- É o scanner com mais trades fechados (103 em 02/11, relatório `premium-relatorio-2026-11-02`), o único com amostra suficiente para t > 3 e DSR perto de estáveis.
- Já tem sinais em produção (chat Premium e Premium II), por isso o forward usa dados reais.
- O estudo virtual com 150 personas deu −8,6 R no Premium (sem custos, 7/150 passam). A pergunta concreta é se o Premium tem vantagem depois de N tentativas e custos a dobrar. Sem essa resposta não se decide nada sobre ele.

Alternativas não escolhidas: DEFY (lançado 04/11, pouca amostra); RocketNova (lançado 08/11); Quantum e SniperPro (sem trades reais suficientes).

## Onde corre

- **Trader (forex/índices)**: sinais históricos das contas SIM (`agente_trader_vantagem`, `posicoes`). Backtest sobre velas de `_bt_velas` (só forex) quando houver.
- **Cripto**: velas Bybit/Binance estão bloqueadas no container (memória 26/10). Até haver fonte de velas via VPS, o cripto só tem forward de papel (`cripto_posicoes`). Sem backtest cripto nesta fase.

## Regras de funcionamento

- Papel e leitura. Sem escrita fora de `estudo_hipoteses` e do relatório.
- Cada variante testada entra no registo ANTES do resultado ser visto (pré-registo: parâmetros fixados por escrito).
- N nunca desce. Uma variante rejeitada conta.
- Janela de validação: os últimos 30 % das trades, nunca escolhidos depois de ver o resultado.
- Um «passou» não promove nada. Promoção é decisão do Ricardo (cartão de decisão).
- O validador independente (modelo diferente, Haiku por regra do Ricardo) só lê o registo e tenta refutar. Não escreve regras.

## Ficheiros

- `lib/thinkerbell/estatistica.ts`: Φ, Φ⁻¹, t, Sharpe de troco, Sharpe deflacionado (Bailey & López de Prado).
- `lib/thinkerbell/portoes.ts`: separação treino/validação, custos a dobrar, look-ahead, avaliação dos 7 portões.
- Verificado à mão (ainda sem ficheiro .check.ts no repo): Φ(1,96)=0,975; Φ⁻¹(0,975)=1,96; Φ⁻¹(0,01)=−2,3263; ruído sem edge com N=1000 → DSR 0; edge sintético → portões passam.
- Migração: `/mnt/project-files/sql-por-colar/2026-12-08-thinkerbell-estudo-hipoteses.sql` (por colar pelo Ricardo ou aplicar se autorizado).

## Pendente

- Ligar o cron de relatório semanal (decisão: só depois do primeiro relatório manual).
- Fonte de velas cripto a partir da VPS.
- Ligar o relatório ao `/admin/centro?s=estudo`.

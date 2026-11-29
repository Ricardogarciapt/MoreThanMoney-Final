# Indicador próprio (estrutura + entrada + alvos 1:1 a 1:6): especificação de parâmetros

Documento de trabalho. Os nomes e valores iniciais vêm de painéis de parâmetros visíveis ao utilizador (capturas de 29/11/2026). Não há código copiado: a lógica será escrita de raiz e testada com velas de exemplo, e depois gerada também em Pine Script.

## Engine e entrada

| Parâmetro | Valor inicial | Notas |
|---|---|---|
| engine | PRECISION | PRECISION / VELOCITY |
| impulseFilterOnBreaks | true | filtro de impulso nas quebras |
| hybridFvgEdgeEntry | true | entrada na borda do FVG |
| archetypeASweepReversal | true | reversão após varrer liquidez |
| archetypeBBosContinuation | true | continuação após BOS |
| internalStructureArming | true | armar com estrutura interna |
| scoutTier | true | entrada em duas fases (SCOUT) |
| scoutRiskPct | 0,33 | risco adicional da fase SCOUT (%) |
| scoutOffsetTp1Distance | 0,5 | desvio do SCOUT em múltiplos da distância TP1 |
| rearmAfterUnfilledExpiry | true | voltar a armar após plano não preenchido |
| rearmWindowBars | 48 | |
| blockTradesAgainstHtfBias | true | bloquear contra o viés do timeframe superior |
| longsFromDiscountOnly | false | longos só em desconto, shorts só em prémio |
| entryModel | DEEP_LIMIT | PULLBACK_50 / PULLBACK_30 / DEEP_LIMIT |
| pullbackWindowBars | 3 | |
| fallbackRetracementOte | 0,62 | retração de reserva (OTE) |
| cancelUnfilledAfterBars | 24 | cancelar plano não preenchido ao fim de N velas |

## Risco e alvos

| Parâmetro | Valor inicial | Notas |
|---|---|---|
| primeRiskPctEquity | 1 | risco por trade (% do capital) |
| tp1Mode | AUTO_X_ATR | AUTO_X_ATR / FIXED_PIPS |
| tp1AtrMultiple | 0,75 | modo manual |
| tp1MultipleAutoByTimeframe | true | 0,75 abaixo de 30m, 1,0 a partir de 30m |
| pipSize | 0,1 | tamanho do pip (unidades de preço) |
| tp1DistancePips | 50 | modo fixo |
| tp2RunnerHalfPrimeToTp2 | true | metade da prime vai para TP2 |
| tp2NTimesTp1 | 3 | TP2 = N × distância TP1 |
| breakevenBeforeTp1 | false | por perna |
| breakevenTriggerFractionTp1 | 0,75 | |
| rFanRunwayLines | true | linhas de runway 1:1 a 1:6 |
| runwayLevels | 6 | múltiplos da distância do stop |
| minStopAtr | 1 | |
| maxStopAtr | 4 | |
| stopCoversLastConfirmedSwing | true | |
| stopCoversUnmitigatedFvg | true | |
| coverReachBeyondLegOriginAtr | 1 | 99 = sempre |
| extraRoomBeyondCoveredLevelAtr | 0,15 | |

## Estrutura e sweeps

| Parâmetro | Valor inicial | Notas |
|---|---|---|
| swingPivotLength | 15 | |
| internalPivotLength | 5 | |
| breakBufferAtr | 0,1 | |
| fohFolToleranceAtr | 0,15 | |
| minSweepDepthAtr | 0,05 | |
| barsToBreakAfterSweep | 12 | |
| minImpulseLegAtr | 0,8 | |
| minFvgSizeAtr | 0,05 | |
| minFvgDisplacementZ | 1 | |
| fvgEntryLookbackBars | 20 | |

## Filtro de impulso

| Parâmetro | Valor inicial |
|---|---|
| minBodyRange | 0,55 |
| minRangeZScore | 1 |
| minClosePosition | 0,6 |

## Sessões

| Parâmetro | Valor inicial |
|---|---|
| sessionTimezone | UTC |
| asia | 00–07 (ativa) |
| london | 07–12 (ativa) |
| overlap | 12–16 (ativa) |
| newYork | 16–21 (ativa) |
| tradingDayTimezone | America/New_York |
| tradingDayStartHour | 17 |

## Visualização e contexto

| Parâmetro | Valor inicial | Notas |
|---|---|---|
| showSwingStructure, showInternalStructure, showEqualHighsLows, showStrongWeakExtremes, showPremiumDiscount, showFvg, showFvgLabels | true | |
| showOrderBlocks | false | |
| showLiquidity | true | |
| liquidityStyle | ZONES | ZONES / LINES |
| showPdhPdl | true | máximo e mínimo do dia anterior (só dia atual) |
| showSweepMarkers | false | |
| showBuySellSignals | true | |
| showLiquidityRaidRows | true | |
| htfTimeframe | 60 | veto e faixa |
| htfBiasRibbon | false | |
| showKillzones | false | |
| signalLineLengthAtr | 4 | |
| signalLineGapAtr | 1 | |
| riskRewardZoneWidthBars | 45 | |
| minZoneWidthAfterCompletionBars | 12 | |
| showTargetOnSignal | true | |
| maxObjectsPerType | 50 | |
| showContextPanel | true | |
| biasTimeframes | 15, 60, 240 | |
| tradeZoneFillTransparency | 65 | |

## Cores (visualização)

Vermelho néon (SL/vendas), vermelho claro (SCOUT), prata (runway/estrutura), verde néon (TP/compras). Os valores exatos ficam por definir no nosso tema.

## Fora de âmbito desta fase

- Diagnostics (privado), glow, markup decorativo.
- Qualquer dado de fonte externa. O indicador corre sobre as nossas velas.

## Próximo passo

1. Implementar a lógica pura em TypeScript (`lib/indicador-proprio/`), com função `analisar(velas, parametros)` que devolve estrutura, zonas, sinais BUY/SELL e alvos.
2. Testes com velas de exemplo em `lib/indicador-proprio/__tests__/`.
3. Gerar a versão Pine Script a partir da mesma especificação, para carregar no TradingView.

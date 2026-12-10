# Motor de vídeo único da MTM

Desde 19/11/2026 todos os vídeos da casa renderizam da mesma maneira e para o mesmo sítio.
Cada produto só traz a sua **cena** (guião, planos, animação) e escolhe um **perfil de marca**.
Tudo o resto (formato, 30 fps, H.264, AAC, -14 LUFS, grades de cor, fontes, pastas) vem daqui.

```
video/motor/
  formatos.json        formatos, qualidades, codec, volume, grades, pastas  ← fonte única
  marcas/*.json        perfis: morethanmoney · ricardo-garcia · modelo-b2b (clientes: b2b-<slug>.json)
  fontes/              Anton, Oswald, Kalam (as das marcas)
  motor.mjs            Node: motores ffmpeg e Playwright + CLI (verificar, finalizar, saida, pasta, marcas)
  motor.py             Python: reels do clone (PIL/numpy)
lib/video/motor.ts     o mesmo, do lado do site (Next.js): perfilMarca, formatoVideo, chaveRender
video/cinematico/      motor cinemático Remotion + Three.js (estilo /solucoes), marca por --props
```

## Que motor usar

| Pedido | Motor | Onde corre |
|---|---|---|
| Vídeo de apresentação, promo, landing, demo B2B (CGI, títulos, música, SFX) | `video/cinematico` (Remotion) | Mac ou nuvem: `bash video/cinematico/render.sh <Composicao> <marca>` |
| **Todo o reel diário com gémeo ou take (as duas marcas) — MOLDE CINEMÁTICO** (ver abaixo) | `video/cinematico/robo-cinematico.mjs` → composição `AnuncioReel` (modo `auto`) | GitHub Actions (`reels-cinematicos.yml`, 6×/dia) ou Mac |
| Reel de anúncio (Meta) afinado à mão | `bash video/cinematico/projetos-anuncio.sh <chave>` (`anuncios.ts` + `legendas.json`) | Mac ou nuvem |
| «Montar com IA» feito à mão, editor com timeline | editor do `/estudio` (`services/estudio-editor`) | Mac (launchd) |
| ~~Reel do Ricardo com fotos animadas / plano a plano simples~~ | `services/reels-ricardo` — **horário desligado a 20/11** (só arranque à mão, para arquivo) | — |
| Reel/story de guião automático (voz TTS, cartões, Pexels) | Conteúdo Magnético (`services/conteudo-magnetico-render`) | VPS |
| Reels diários dos educadores | `tools/reels-educadores/diario.mjs` | GitHub Actions |
| Bootcamps de estratégia (YouTube, gráfico fiel ao Pine) | `video/bootcamp` | Mac (`fila.sh`) |
| Aulas dos cursos (Estúdio de Cursos) narradas pelo gémeo num círculo | `video/bootcamp/render.mjs … --gemeo` → passo `gemeo` | Mac + HeyGen |
| Vídeo de apresentação MTM em 7 línguas | `video/apresentacao` | Mac |
| Stories MTM | `video/stories-mtm` | Mac |
| **Gémeo do Ricardo a apresentar um vídeo que já existe** (círculo com aro da marca, lip sync HeyGen sobre o áudio do próprio vídeo: apresentações, cursos, bootcamps) | `node video/motor/motor.mjs gemeo <base> <saida> [--look=mentor] [--estimar]` (`video/motor/gemeo.mjs`) | onde houver `HEYGEN_API_KEY`; ≈ 7 créditos/min (`avatar_iii`) |
| Vídeo narrado de 1 imagem (app de desktop no Mac) | Studify (MCP `criar_video`) → depois `motor.mjs finalizar` | Mac |

Studify, HeyGen e qualquer vídeo que venha de fora passam sempre por `finalizar` antes de ir para
o Instagram, o site ou o YouTube, para sair com o mesmo formato e volume.

## Molde cinemático dos reels diários (20/11/2026, aprovado pelo Ricardo)

«É mesmo isto que eu procuro.» O molde dos anúncios (`AnuncioReel`, PR #346) passou a ser o de TODO o
conteúdo diário em vídeo, nas duas marcas: os reels do dia, a publicação diária em vídeo e o storytelling.
Os reels «à moda antiga» (gémeo plano a plano com gancho + karaoke, fotos animadas) deixaram de se produzir.

**Receita (não mexer sem o Ricardo):** gémeo HeyGen (ou take filmado) por baixo, a falar a ecrã inteiro →
gancho cinético (Anton, palavra a palavra com mola e desfoque) → legendas palavra a palavra com a palavra
ativa a ouro → b-roll real (Mixkit) e ecrãs da app em PiP com o gémeo numa janela com aro da marca →
**fotos reais do Ricardo em vários planos** (ver abaixo) → chips só com o que a voz diz → destaque glitch da palavra-chave → varrimento discreto nas bordas nos cortes (nunca luz por cima das animações) →
música sintetizada + whooshes/impactos → cartão final com CTA → aviso educativo se falar de trading → -14 LUFS.

**Fluxo automático:**
1. `reels-cinematicos.yml` (1.ª ronda 05:20 UTC) chama `/api/cron/reels-cinematicos`: pede à HeyGen os
   guiões novos de `conteudo_magnetico_pecas` (`lib/estudio/reels-cinematicos.ts`), por marca,
   `site_settings.reels_cinematicos.por_dia` (omissão 1 + 1), com reserva de créditos.
2. Cada ronda fecha os vídeos HeyGen prontos (`/api/estudio/geracao?sincronizar=heygen`) → projecto
   `estudio_projetos` com `projeto.molde='cinematico'` (o editor do Mac nunca os vê).
3. O robô: Whisper (palavras) → `auto.mjs` gera a peça (gancho, PiP, chips, destaque, CTA; temas de
   negócio levam o CTA a `morethanmoney.pt/solucoes`) → `sintese.py` → Remotion → `motor.mjs finalizar/verificar`.
4. O site põe o reel em RASCUNHO na conta da marca e pede «Publicar/Descartar» ao Ricardo no Telegram
   e no briefing 9h30 (`lib/estudio/reel-aprovacao.ts`, 1 por dia e por conta às 20:30). Nada sai sozinho.

**Fotos em vários planos (21/11, pedido do Ricardo, métodos de conteúdo magnético):** cada reel leva 1–2 fotos
reais (`video/cinematico/public/fotos-planos/<k>-fundo.jpg` + `<k>-figura.png`, recortadas com rembg
`u2net_human_seg` e fundo preenchido com inpaint do OpenCV). `auto.mjs` (FOTOS) escolhe pela frase dita;
o `Video.tsx` (FotoPlanos) faz parallax entre fundo desfocado e figura, poeira em primeiro plano, câmara à mão
leve e corta em 2 planos (aberto → aproximado com o rosto fora da janela do gémeo). Foto nova = recortar,
juntar o foco em `FOCO` (Video.tsx) e o tema em `FOTOS` (auto.mjs). Sem fotos de menores.

Ensaio local: `node video/cinematico/robo-cinematico.mjs --ensaio=<video.mp4> --marca=ricardo-garcia --palavra=X`.
Stock no Actions: `stock-mixkit.sh` (fora do git; no Mac `public/stock` liga ao MTM-Assets).

## Regras

1. **Nenhum motor escreve números de codificação à mão.** Usa `codificar()`, `codecVideo()`,
   `codecAudio()`, `LOUDNORM`, `enquadrar()` e `formato()`. Mudar a qualidade da casa é mudar
   `formatos.json` e mais nada.
2. **Cores, fontes, logótipo, grade e CTA vêm do perfil** (`marca('ricardo-garcia')`). Nenhuma cena
   tem `#D2A63C` fixo; no Remotion usa-se `OURO`, `OURO_CLARO`, `ouro(a)` de `src/motor/marca.ts`.
3. **Saída final:** `<raiz>/<marca>/<produto>/<AAAA-MM-DD>-<slug>.mp4`. A raiz é
   `MTM_RENDERS`, senão `/Volumes/Disco externo/MTM-Assets/renders` (Mac), senão
   `/mnt/project-files/renders` (nuvem). No Storage, `renders/<marca>/<produto>/<ficheiro>`.
4. **Ativos partilhados** (stock, música, capturas) ficam em `MTM_ASSETS` (Mac
   `/Volumes/Disco externo/MTM-Assets`, nuvem `/mnt/project-files/MTM-Assets`), nunca no git.
5. **Verificar antes de entregar:** `node video/motor/motor.mjs verificar <ficheiro> --formato=reel`
   tem de dar `ok: true` (formato certo, 30 fps, -14 LUFS ±1,5).
6. **Marcas de clientes B2B:** copiar `marcas/modelo-b2b.json` para `marcas/b2b-<slug>.json`.
   Os vídeos de um cliente nunca levam o logótipo, a voz ou o @ da MTM.
7. Os motores instalados fora do repo (editor do Mac, Conteúdo Magnético na VPS) levam uma cópia
   desta pasta em `./motor-video` (o `instalar.sh` / LEIA-ME de cada um já o faz).

## Perfis

| id | aliases | destaque | grade | voz |
|---|---|---|---|---|
| `morethanmoney` | mtm | ouro `#D2A63C` / `#E9C46A` sobre `#07070A` | ouro | Fish (Ricardo) |
| `ricardo-garcia` | ricardogarciapt | ciano `#0098B2` / `#1EAAE6`, faixa `#1256BE` | teal | Fish / HeyGen |
| `modelo-b2b` | — | do cliente | neutro | a do cliente |

Os ids `morethanmoney` e `ricardo-garcia` são os mesmos que já estão na base de dados
(`estudio_gravacoes.marca`, `estudio_geracoes.marca`, Conteúdo Magnético).

## Exemplos

```bash
node video/motor/motor.mjs marcas
node video/motor/motor.mjs finalizar heygen.mp4 "$(node video/motor/motor.mjs saida ricardo-garcia reels clone-01)" --formato=reel
bash video/cinematico/render.sh Solucoes ricardo-garcia --voz=narracao/voz --slug=landing-ricardo
bash video/cinematico/render.sh LandingRicardo ricardo-garcia --slug=landing   # vídeo da landing /ricardogarcia (avatar em MTM-Assets/stock/cinematico/landing-ricardo/raw.mp4)
bash video/cinematico/render.sh Solucoes modelo-b2b --cliente='{"nome":"Estúdio Ana","cores":{"destaque":"#C0392B","destaque2":"#E74C3C"}}'
```

## Análise do Instagram (10/12/2026): o que todos os motores seguem

Fonte: `docs/instagram/analise-ricardogarciapt-2026-12-10.json` (números reais, única fonte; nunca inventar
métricas). Nos prompts entra por `blocoAnaliseInstagram()` (`lib/conteudo/analise-instagram.ts`): lições
medidas + retenção em todas as marcas; funil SISTEMA, pilares e capas só no @ricardogarciapt.

**Checklist antes de entregar um reel** (`CHECKLIST_PUBLICAR`):
1. Gancho escrito E dito nos primeiros 2 s, numa frase (nunca «Olá, eu sou…").
2. Rosto do Ricardo nos primeiros 3 s sempre que possível e pelo menos uma vez no reel.
3. Legendas queimadas, sincronizadas, até 3 palavras por linha, legíveis sem som.
4. Zonas seguras: topo 15 % e fundo 20 % livres.
5. Mudança visual a cada 3–5 s; nada de silêncio acima de 0,5 s; nenhum plano parado acima de 5 s.
6. B-roll próprio, condiz com o tema e com a luz; não repetir o mesmo plano na mesma semana.
7. Voz ouvida do início ao fim; erro → corrigir o guião e gerar de novo (nunca remendar).
8. Capa com no máximo 6 palavras (`capaCurta`), legível no feed.
9. Um só pedido (SISTEMA no @ricardogarciapt, palavra-chave da marca nas outras, ou agendar).
10. Duração 15–60 s. Hashtags no máximo 5 (RG: #MoreThanMoney + 4 do tema).
11. Não é republicação do mesmo reel hoje: o `ig-publish` cancela o mesmo vídeo ou gancho na mesma conta em 24 h (`lib/instagram/duplicados.ts`).

**Voz:** dicionário de pronúncia em `lib/voz/pronuncia.json` (MoreThanMoney, MTM, XAUUSD, stop loss, trading…),
lido por `lib/voz` e pelos motores Python/Node. Guião para voz: frases até 12 palavras, sem parênteses nem
travessões, números e símbolos por extenso, máx. 60 palavras em 20 s e 120 em 45 s.

**Decidido pelo Ricardo (10/12): PT-PT focado em Portugal**, 5 reels/dia sem duplicados, ganchos com a realidade portuguesa (subsídio, IRS, ordenado, renda, euros). Mantêm-se: estilo de capa
- Reels de conversão para Portugal (≥3/semana): salário mínimo, Euribor, IRS/subsídio, ficar vs emigrar, trading em Portugal; pedido final = agendar (morethanmoney.pt/agendar). Voz: Euribor → euríbor, IRS → i érre ésse (em `lib/voz/pronuncia.json`).
(Anton branco/ciano + faixa azul, sem ouro nas legendas), bio/links atuais, números de prova social sem origem.

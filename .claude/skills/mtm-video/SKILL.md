---
name: mtm-video
description: "Ponto de entrada ÚNICO para criar, editar ou renderizar qualquer vídeo MTM (reel, story, apresentação, promo, landing, bootcamp, demo B2B, clone HeyGen, Studify). Escolhe o motor, o perfil de marca e a pasta de saída do motor de vídeo único (video/motor)."
metadata:
  version: 1.0.0
  author: MTM
  updated: 2026-11-19
risk: safe
---

# Vídeo MTM — um só pipeline

Antes de escrever código ou renderizar, lê `video/motor/LEIA-ME.md` (tabela «Que motor usar»).

## Passos

1. **Marca.** Pergunta-te de quem é o vídeo: `morethanmoney` (casa, ouro), `ricardo-garcia`
   (@ricardogarciapt, ciano, página em /ricardogarcia) ou um cliente B2B
   (`video/motor/marcas/b2b-<slug>.json`, copiado do `modelo-b2b.json`). Nunca misturar: vídeo de
   cliente sem logótipo, voz nem @ da MTM.
2. **Motor.** Pela tabela do LEIA-ME. Estilo cinemático (CGI, títulos palavra a palavra, música e
   SFX sintetizados, stock com grade) = `video/cinematico`, com um projecto novo em
   `src/projetos/<nome>/` que reutiliza `src/motor/util.tsx` (Titulo, Plano, Pelicula, Clarao).
   Reel diário (gémeo ou take, as duas marcas) = MOLDE CINEMÁTICO `AnuncioReel` via `video/cinematico/robo-cinematico.mjs` (ver «Molde cinemático» no LEIA-ME). Montagem à mão = editor do `/estudio`. Clone = HeyGen (`/api/estudio/clone-reel`), que já cria o projecto cinemático.
   Gémeo a apresentar/narrar um vídeo que já existe (círculo no canto, lip sync sobre o áudio do vídeo):
   `node video/motor/motor.mjs gemeo <base> <saida> --look=mentor` — corre primeiro com `--estimar`
   (créditos HeyGen são limitados) e nunca re-renderizes a base só para isto.
3. **Formato.** `reel` (1080×1920), `feed` (1080×1350), `quadrado`, `youtube` (1920×1080). 30 fps.
4. **Render.** Nada de `-c:v libx264 -crf …` nem `loudnorm=…` escritos à mão: `motor.codificar()`,
   `motor.LOUDNORM`, `motor.enquadrar()` (Node), `motor.codificar()` (Python),
   `finalizar()` para vídeos que vêm de fora (HeyGen, Studify, CapCut).
5. **Saída.** `node video/motor/motor.mjs saida <marca> <produto> <slug>` dá o caminho final.
6. **Verificar.** `node video/motor/motor.mjs verificar <mp4> --formato=<f>` → `ok: true`.
   Vê pelo menos um fotograma (ffmpeg -frames:v 1) antes de dizer que está pronto.

## Conteúdo (todas as marcas)

- PT-PT com «tu». Nenhum número de desempenho inventado; exemplo leva «Exemplo ilustrativo».
- Trading: disclaimer educativo (`marca.disclaimer`). Não nomear a plataforma dos cursos.
- Voz do Ricardo: Fish (PT-PT). Velocidade: tutoriais 1,12×, vendas 1,0×, bootcamps 1,03×.
- Música só sintetizada ou com licença livre registada em `MTM-Assets/stock/LICENCAS.md`.

## Skills de escrita que alimentam este pipeline

`video-script`, `reels-content-plan`, `short-form-video-plan`, `video-course-production`,
`hooks-swipe-file` escrevem o guião; esta skill decide como ele é renderizado.

## Agentes à vista (pedido do Ricardo, 6/12)

- Quando o Ricardo pedir para ver o trabalho dos agentes, mostrar o processo, não só o resultado: capturas ou pré-visualizações por cena, à medida que avançam.
- A montagem no Mac (editor) é a que mostra as capturas; o thread que só entrega ativos (áudio, guião) envia cenas e duração, não tenta montar.
- Antes de gerar voz: conferir o guião com o texto aprovado (VTT da apresentação ou ebook) e usar só os IDs de voz aprovados.

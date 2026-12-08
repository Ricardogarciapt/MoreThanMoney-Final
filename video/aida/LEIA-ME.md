# Aulas da AIDA (mentora IA)

Motor das aulas diárias da AIDA, em PT (voz da Íris) e EN (voz da Ivy). Avatar estilizado artificial
(emblema 3D que reage à voz), rede neural em CGI, prints reais da app, legendas e cama musical.

1. `python3 build.py aula-NN.json pt out-NN-pt` — voz Fish frase a frase, linha do tempo e envelope.
2. Servir esta pasta (`python3 -m http.server 8765`) e, em `web/`, `npm install three@0.169.0`;
   copiar `video/cinematico/public/app-*.jpg` e `logo-mtm-transparent.png` para `web/img/` e as fontes
   (Anton, Oswald, Inter) para `web/fontes/`.
3. `node render.js out-NN-pt/linha.json <saida> 4` — Playwright frame a frame (25 fps).
4. `python3 mux.py out-NN-pt final.mp4` — junta voz e música e normaliza a -14 LUFS.

Publicação: `lib/skool/aida-aulas.ts` passa uma aula por dia de rascunho a pública (10h de Lisboa) a
partir da lista em `site_settings.aida_aulas`. Capas em `public/skool/capas/aida/`.

## Aulas 4+ (8/12/2026)
- Percurso cíclico em /mnt/project-files/aida/percurso-v3-ciclico.md. Guiões em `gen456.py` → `aula-0N.json`.
- Cena nova `grafico`: velas animadas com `camadas` (media, zona com x0/x1, linha com nivel ou 'max', atr, rsi, seta com vela ou 'max'), `tendencia`, `seed`, `volatil`, `pico`.
- `linhas/aula-NN-xx/` já trazem `linha.json` e a voz (`voz.opus`), feitos na nuvem. No Mac: `bash video/aida/render-mac.sh 04 05 06` → `saida/`.

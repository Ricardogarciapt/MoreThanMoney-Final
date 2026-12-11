# Abertura MTM System (11/12/2026)

Logo escolhido pelo Ricardo: hexágono com velas (logo-mtm-system.svg). Ícone 1024 sem texto nem transparência: icone-1024.png.

abertura-mtm-system.mp4: 1080×1920, 30 fps, 3,6 s, Three.js (metal dourado + bloom), renderizado em headless Chromium.
Para renderizar de novo: servir esta pasta com `three` ligado a node_modules/three (`ln -s ../../node_modules/three three; python3 -m http.server 8765`), `node cap.js` (frames em ./f) e
`ffmpeg -framerate 30 -i f/%04d.png -c:v libx264 -pix_fmt yuv420p -crf 17 abertura-mtm-system.mp4`.

## v2 (11/12/2026, 20:15)
6 s, 1080×1920, 30 fps. Pó dourado converge e traça o hexágono, cone de luz, velas sobem com mola, seta dispara com flare anamórfico, faíscas e onda de choque, varrimento de luz, «MTM SYSTEM» letra a letra com brilho metálico, grão de filme. Som sintetizado (riser, impacto, brilho), -16 LUFS.
- v3 (20:20): 4 s (renderAt(t*1.5)), com som, usada também na app (pedido do Ricardo). Linha «TRADING · COMUNIDADE · AUTOMAÇÃO» mais pequena e com margens.
- Render: servir esta pasta com `three` (node_modules/three) e `node cap.js` → frames em /tmp/intro/f2.

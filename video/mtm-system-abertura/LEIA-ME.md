# Abertura MTM System (11/12/2026)

Logo escolhido pelo Ricardo: hexágono com velas (logo-mtm-system.svg). Ícone 1024 sem texto nem transparência: icone-1024.png.

abertura-mtm-system.mp4: 1080×1920, 30 fps, 3,6 s, Three.js (metal dourado + bloom), renderizado em headless Chromium.
Para renderizar de novo: servir esta pasta com `three` ligado a node_modules/three (`ln -s ../../node_modules/three three; python3 -m http.server 8765`), `node cap.js` (frames em ./f) e
`ffmpeg -framerate 30 -i f/%04d.png -c:v libx264 -pix_fmt yuv420p -crf 17 abertura-mtm-system.mp4`.

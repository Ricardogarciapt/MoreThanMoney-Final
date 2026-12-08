#!/bin/bash
# Render das aulas da AIDA no Mac: uso  bash video/aida/render-mac.sh 04 05 06
# Precisa de node, ffmpeg e Playwright (npx playwright install chromium se faltar).
set -e
cd "$(dirname "$0")"
[ -d web/node_modules/three ] || (cd web && npm install three@0.169.0 --no-save --silent)
python3 -m http.server 8765 >/dev/null 2>&1 & SRV=$!
trap "kill $SRV" EXIT
sleep 1
mkdir -p saida
for n in "$@"; do for l in pt en; do
  d=linhas/aula-$n-$l
  [ -f $d/voz.wav ] || ffmpeg -loglevel error -y -i $d/voz.opus -ar 44100 -ac 1 $d/voz.wav
  node render.js $d/linha.json $d/video 4
  python3 mux.py $d saida/aida-aula-$n-$l.mp4
  ffmpeg -loglevel error -y -i saida/aida-aula-$n-$l.mp4 -vf scale=1280:-2 -c:v libx264 -preset veryfast -crf 30 -c:a aac -b:a 96k -movflags +faststart saida/aida-aula-$n-$l-720.mp4
  echo "feito aula $n $l"
done; done

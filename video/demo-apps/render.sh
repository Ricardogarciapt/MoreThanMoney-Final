#!/bin/bash
# Reel de demonstração das apps (mão real + ecrãs reais), 2 partes × pt/fr/en: bash video/demo-apps/render.sh [p1|p2] <pasta-audio> [pt|fr|en]
# A pasta de áudio sai de: python3 video/demo-apps/audio.py <lingua> <pasta>
# A pasta de áudio tem <parte>-voz.wav e <parte>-musica.wav; os planos compostos ficam em video/cinematico/public/stock/demo-apps.
set -euo pipefail
P="${1:-p1}"; A="${2:-/tmp/r}"; L="${3:-pt}"
C="$(cd "$(dirname "$0")/../cinematico" && pwd)"; REPO="$(cd "$C/../.." && pwd)"; cd "$C"
BR=(); for b in /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell; do [ -x "$b" ] && BR=(--browser-executable="$b" --gl=swangle); done
mkdir -p out
npx remotion render src/index.ts DemoApps "out/demo-$L-$P-mudo.mp4" --muted --crf=16 --concurrency=4 --log=error \
  --props="{\"marca\":\"morethanmoney\",\"formato\":\"reel\",\"parte\":\"$P\",\"lingua\":\"$L\"}" ${BR[@]+"${BR[@]}"}
ffmpeg -v error -y -i "out/demo-$L-$P-mudo.mp4" -i "$A/$P-voz.wav" -i "$A/$P-musica.wav" \
  -filter_complex "[1:a]asplit=2[voz][chave];[2:a]volume=0.45[mus];[mus][chave]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[md];[md][voz]amix=inputs=2:duration=first:normalize=0[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a pcm_s16le -shortest "out/demo-$L-$P-bruto.mov"
node -e "import('$REPO/video/motor/motor.mjs').then(async m=>{await m.finalizar('out/demo-$L-$P-bruto.mov','out/demo-apps-$L-$P.mp4',{formato:'reel',qualidade:'final'});console.log(JSON.stringify(m.verificar('out/demo-apps-$L-$P.mp4','reel')))})"
echo "feito: out/demo-apps-$L-$P.mp4"

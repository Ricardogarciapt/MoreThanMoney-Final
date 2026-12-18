#!/bin/bash
# Anúncio dos novos planos (17/12/2026), só CGI: bash video/cinematico/projetos-planos.sh [youtube|reel] [pt|fr|en]
# FR/EN (18/12): narração por src/projetos/planos-cgi/audio-lingua.py → pla-narracao-<l>.wav e legendas-<l>.json
# Precisa de public/stock/anuncios/pla-narracao$SUF.wav (voz Fish por frase) e pla-musica.wav. Saída: out/planos-cgi-<formato>.mp4
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$AQUI/../.." && pwd)"; cd "$AQUI"
FMT="${1:-youtube}"; L="${2:-pt}"; SUF=""; [ "$L" != pt ] && SUF="-$L"
BR=(); for b in /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell; do [ -x "$b" ] && BR=(--browser-executable="$b" --gl=swangle); done
mkdir -p out
npx remotion render src/index.ts PlanosCgi "out/planos-mudo-$FMT$SUF.mp4" --muted --crf=16 --concurrency=4 --log=error \
  --props="{\"marca\":\"morethanmoney\",\"formato\":\"$FMT\",\"lingua\":\"$L\"}" ${BR[@]+"${BR[@]}"}
ffmpeg -v error -y -i "out/planos-mudo-$FMT$SUF.mp4" -i public/stock/anuncios/pla-narracao$SUF.wav -i public/stock/anuncios/pla-musica.wav \
  -filter_complex "[1:a]aformat=channel_layouts=stereo,asplit=2[voz][chave];[chave]apad[chavep];[2:a]aformat=channel_layouts=stereo,volume=0.5[mus];[mus][chavep]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[mduck];[mduck][voz]amix=inputs=2:duration=longest:normalize=0,apad[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a pcm_s16le -t 65 "out/planos-bruto-$FMT$SUF.mov"
node -e "import('$REPO/video/motor/motor.mjs').then(async m=>{await m.finalizar('out/planos-bruto-$FMT$SUF.mov','out/planos-cgi-$FMT$SUF.mp4',{formato:'$FMT',qualidade:'final'});console.log(JSON.stringify(m.verificar('out/planos-cgi-$FMT$SUF.mp4','$FMT')))})"
echo "feito: out/planos-cgi-$FMT$SUF.mp4"

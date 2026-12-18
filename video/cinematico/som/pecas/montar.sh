#!/bin/bash
# Uso (em video/cinematico): bash som/pecas/montar.sh <peca> "<inícios das cenas em frames, separados por espaço>"
# Rende EventoPeca-<peca> (9:16), põe a música do evento por baixo (parte enérgica a partir de 17,5 s),
# as falas da peça no início de cada cena (+0,5 s) e a fala do CTA na última cena, com ducking, e finaliza pelo motor.
set -euo pipefail
P="$1"; INI=($2); REPO="$(cd ../.. && pwd)"
BR=(); for b in /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell; do [ -x "$b" ] && BR=(--browser-executable="$b" --gl=swangle); done
mkdir -p out; [ -f /tmp/cama.wav ] || { VOZ=/tmp/nada python3 som/eventoexperience/gerar-som.py >/dev/null; cp out/som.wav /tmp/cama.wav; }
npx remotion render src/index.ts "EventoPeca-$P" out/peca-mudo.mp4 --muted --crf=16 --concurrency=3 --log=error ${BR[@]+"${BR[@]}"} </dev/null
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 out/peca-mudo.mp4)
IN=(-ss 17.5 -t "$D" -i /tmp/cama.wav); F=""; n=1; L=""
falas=(); [ -d "som/pecas/$P" ] && falas=(som/pecas/$P/fala*.mp3)
for i in "${!falas[@]}"; do t=$(awk -v f="${INI[$i]}" 'BEGIN{print int((f/30+0.5)*1000)}'); IN+=(-i "${falas[$i]}"); F+="[$n]atempo=0.95,adelay=${t}|${t},aformat=channel_layouts=stereo[v$n];"; L+="[v$n]"; n=$((n+1)); done
if [ ${#falas[@]} -gt 0 ]; then
  ult=${INI[${#INI[@]}-1]}; t=$(awk -v f="$ult" 'BEGIN{print int((f/30+0.6)*1000)}'); IN+=(-i som/pecas/comum/falacta.mp3); F+="[$n]atempo=0.95,adelay=${t}|${t},aformat=channel_layouts=stereo[v$n];"; L+="[v$n]"; n=$((n+1))
  F+="${L}amix=inputs=$((n-1)):normalize=0,volume=1.6,asplit[voz][sc];[0]volume=0.8[m];[m][sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[md];[md][voz]amix=inputs=2:normalize=0,afade=t=out:st=$(awk -v d=$D 'BEGIN{print d-1.2}'):d=1.2[a]"
else F="[0]afade=t=in:d=0.3,afade=t=out:st=$(awk -v d=$D 'BEGIN{print d-1.2}'):d=1.2[a]"; fi
ffmpeg -nostdin -y -v error "${IN[@]}" -filter_complex "$F" -map "[a]" -ar 48000 out/peca-som.wav
DEST="$(node $REPO/video/motor/motor.mjs saida morethanmoney cinematico "mtm-experience-$P-reel")"
node -e "import('$REPO/video/motor/motor.mjs').then(async m=>{await m.finalizar('out/peca-mudo.mp4','$DEST',{formato:'reel',qualidade:'mestre',audio:'out/peca-som.wav'});console.log(JSON.stringify(m.verificar('$DEST','reel')))})"
echo "feito: $DEST"

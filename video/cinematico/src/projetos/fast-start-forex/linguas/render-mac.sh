#!/bin/bash
# Fast Start Forex · MT5 em FR/DE/IT no Mac: render Remotion mudo -> motor finalizar com a narração -> loudnorm 2 passagens -> verificar.
# Uso (na raiz do repo): bash video/cinematico/src/projetos/fast-start-forex/linguas/render-mac.sh [fr de it]
set -u
RAIZ=$(git rev-parse --show-toplevel); L_DIR=$RAIZ/video/cinematico/src/projetos/fast-start-forex/linguas
OUT=$RAIZ/public/skool/videos/fast-start; TMP=${TMPDIR:-/tmp}/fast-start-linguas; mkdir -p $TMP
cd $RAIZ/video/cinematico
for L in ${@:-fr de it}; do
  mkdir -p $OUT/$L
  for v in v1 v2 v3 v4; do
    N=$L-$v-fast-start-mt5; [ -f $OUT/$L/$N.mp4 ] && { echo "já existe $N"; continue; }
    echo "[$(date +%T)] render $N"
    npx remotion render src/index.ts FastStart $TMP/mudo-$N.mp4 --muted --crf=18 --log=error --props=$L_DIR/$L-$v.json || { echo "FALHOU $N"; continue; }
    node -e "import('$RAIZ/video/motor/motor.mjs').then(async m=>{await m.finalizar('$TMP/mudo-$N.mp4','$TMP/$N-cru.mp4',{formato:'youtube',qualidade:'final',audio:'$L_DIR/$L-$v.mp3'})})"
    bash $L_DIR/loud2.sh $TMP/$N-cru.mp4 $OUT/$L/$N.mp4
    node $RAIZ/video/motor/motor.mjs verificar $OUT/$L/$N.mp4 --formato=youtube | tr -d '\n '; echo
    rm -f $TMP/mudo-$N.mp4 $TMP/$N-cru.mp4
  done
done
echo "[$(date +%T)] fim"

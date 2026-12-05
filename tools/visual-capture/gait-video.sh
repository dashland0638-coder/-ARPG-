#!/usr/bin/env bash
# CHARACTER-MOTION-REBUILD-001: gait-measure.mjs --frames の連続画から、変更前 / 変更後を並べた動画を作る。
#   使い方: tools/visual-capture/gait-video.sh <変更前のフォルダ> <変更後のフォルダ> <出力フォルダ> <名前の接尾辞> [職,...]
#   出力: <出力>/<職>-<接尾辞>.mp4  上段 = 横からの寄り(左 変更前・右 変更後)、下段 = ゲームのカメラ。30fps(2 フレームごとの画 = 実時間)
set -euo pipefail
B="$1"; A="$2"; OUT="$3"; SUF="$4"; JOBS="${5:-warrior,rogue,mage,archer,battleKnight,berserker,archmage,hawkEye}"
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
mkdir -p "$OUT"
for j in ${JOBS//,/ }; do
  lab() { echo "drawtext=fontfile=$FONT:text='$1':x=10:y=10:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=6"; }
  ffmpeg -loglevel error -y \
    -framerate 30 -i "$B/$j/side/f%04d.jpg" -framerate 30 -i "$A/$j/side/f%04d.jpg" \
    -framerate 30 -i "$B/$j/game/f%04d.jpg" -framerate 30 -i "$A/$j/game/f%04d.jpg" \
    -filter_complex "[0]crop=422:390:211:0,scale=422:388,$(lab "BEFORE  $j  side")[a];[1]crop=422:390:211:0,scale=422:388,$(lab "AFTER  $j  side")[b];[2]crop=422:196:211:96,$(lab 'BEFORE game cam')[c];[3]crop=422:196:211:96,$(lab 'AFTER game cam')[d];[a][b]hstack[top];[c][d]hstack[bot];[top][bot]vstack,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -crf 26 -preset slow -movflags +faststart -shortest "$OUT/$j-$SUF.mp4"
  echo "$OUT/$j-$SUF.mp4"
done

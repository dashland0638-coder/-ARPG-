#!/bin/sh
# ROAD-ENEMY-DESIGN-001: foe-studio.mjs の出力を、敵ごとの 1 枚(上: 正面・斜め前・側面・背面、下: シルエット 2 方向)と、
# 変更前 / 後の比較(上下)にまとめる。ImageMagick の montage を使う。
#   sh tools/visual-capture/foe-sheet.sh <studio の出力> <まとめの出力> [変更前の studio の出力]
set -e
IN="$1"; OUT="$2"; BEFORE="$3"
mkdir -p "$OUT"
for v0 in "$IN"/*-v0.png; do
  n=$(basename "$v0" -v0.png)
  montage "$IN/$n-v0.png" "$IN/$n-v1.png" "$IN/$n-v2.png" "$IN/$n-v3.png" -tile 4x1 -geometry 422x195+1+1 "$OUT/$n-views.png"
  montage "$IN/$n-s0.png" "$IN/$n-s1.png" -tile 2x1 -geometry 211x98+1+1 "$OUT/$n-sil.png"
  if [ -n "$BEFORE" ] && [ -f "$BEFORE/$n-v1.png" ]; then
    montage -label '' "$BEFORE/$n-v0.png" "$BEFORE/$n-v1.png" "$BEFORE/$n-v2.png" "$BEFORE/$n-v3.png" \
            "$IN/$n-v0.png" "$IN/$n-v1.png" "$IN/$n-v2.png" "$IN/$n-v3.png" \
            -tile 4x2 -geometry 422x195+1+1 "$OUT/$n-compare.jpg"
  fi
done

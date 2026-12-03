#!/usr/bin/env bash
# capture.mjs の出力から、レポート用の一覧画像を作る(ImageMagick の convert / montage)。
#   bash tools/visual-capture/montage.sh <capture の出力フォルダ> <書き出し先> [接頭辞 baseline]
# 書き出し: <接頭辞>-warrior-body-5lights.jpg / -warrior-mid-5lights.jpg / -warrior-low-5lights.jpg / -warrior-head-5lights.jpg /
#           -warrior-gamecam-field-stance-attack.jpg / -4classes.jpg(撮った職だけ)
set -euo pipefail
IN="$1"; OUT="$2"; PRE="${3:-baseline}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"
LIGHTS="day morning dusk night dungeon"; VIEWS="front q45 side back"
for m in body mid low head; do
  files=()
  for l in $LIGHTS; do for v in $VIEWS; do
    convert "$IN/warrior-$m-$l-$v.png" -gravity center -crop 320x390+0+0 +repage "$TMP/$m-$l-$v.png"
    files+=("$TMP/$m-$l-$v.png")
  done; done
  montage -label '%t' "${files[@]}" -tile 4x5 -geometry 220x268+2+2 -pointsize 11 -background '#222' -fill '#ddd' -quality 85 "$OUT/$PRE-warrior-$m-5lights.jpg"
done
dark=(); for l in night dungeon; do [ -f "$IN/warrior-$l-gamecam.png" ] && dark+=("$IN/warrior-$l-gamecam.png"); done
montage "$IN/warrior-field-gamecam.png" "$IN/warrior-combat-stance-gamecam.png" "$IN/warrior-combat-attack-gamecam.png" "${dark[@]}" -tile 1x -geometry +0+2 -quality 85 "$OUT/$PRE-warrior-gamecam-field-stance-attack.jpg"
files=(); night=()
for k in warrior rogue mage archer; do
  [ -f "$IN/$k-body-day-front.png" ] || continue
  for v in front side back; do convert "$IN/$k-body-day-$v.png" -gravity center -crop 300x390+0+0 +repage "$TMP/c-$k-day-$v.png"; files+=("$TMP/c-$k-day-$v.png"); done
  convert "$IN/$k-body-night-front.png" -gravity center -crop 300x390+0+0 +repage "$TMP/c-$k-night-front.png"; night+=("$TMP/c-$k-night-front.png")
done
montage -label '%t' "${files[@]}" "${night[@]}" -tile 6x -geometry 170x221+2+2 -pointsize 10 -background '#222' -fill '#ddd' -quality 85 "$OUT/$PRE-4classes.jpg"

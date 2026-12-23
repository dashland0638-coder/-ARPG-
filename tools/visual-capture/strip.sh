#!/bin/sh
# motion-strip.mjs のコマを 1 枚に並べる: strip.sh <出力フォルダ> <名前> [列]
cd "$1" && for d in "$2"-*/; do d=${d%/}; n=$(ls "$d" | wc -l); c=${3:-11}; r=$(( (n + c - 1) / c ))
  ffmpeg -v error -y -framerate 1 -i "$d/f%04d.jpg" -vf "tile=${c}x${r}" -frames:v 1 -update 1 "$d.jpg"; done

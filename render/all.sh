#!/bin/bash
# Renders every exported step at final quality, one after another.
R="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$R/final"
for j in "$R"/out/*.json; do
  s=$(basename "$j" .json)
  [ -f "$R/final/$s.png" ] && continue
  "/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P "$R/render.py" -- "$s" "$R/out" "$R/assets" 1600 28 > "$R/final/$s.log" 2>&1
  mv "$R/out/$s.png" "$R/final/$s.png" && echo "done $s $(date +%T)"
done
echo ALL_DONE

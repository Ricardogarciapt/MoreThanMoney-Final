#!/bin/bash
# normalização em duas passagens a -14 LUFS (o loudnorm de uma passagem fica ~-16 em narração)
f="$1"; o="$2"
m=$(ffmpeg -hide_banner -i "$f" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')
g(){ echo "$m" | grep "\"$1\"" | grep -o '\-\?[0-9.]\+' | head -1; }
ffmpeg -y -v error -i "$f" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true" -c:a aac -b:a 192k -ar 48000 "$o"

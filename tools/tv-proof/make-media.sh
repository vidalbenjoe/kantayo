#!/usr/bin/env sh
# Regenerates the synthetic song: one beep at the start of every word.
# Must match src/lyrics.ts: words start every 750 ms from 4 s, in lines of four
# beats plus two of rest.
set -e
cd "$(dirname "$0")"
gate="0"
for line in 0 1 2 3; do
  for word in 0 1 2 3; do
    at=$(awk "BEGIN { print 4 + $line * 4.5 + $word * 0.75 }")
    gate="$gate+between(t,$at,$at+0.1)"
  done
done
ffmpeg -y -v error -f lavfi -i "aevalsrc='0.4*sin(2*PI*880*t)*($gate)':d=24:s=44100" -c:a libmp3lame -b:a 128k song.mp3
ffmpeg -y -v error -i song.mp3 -c:a libopus -b:a 96k song.webm

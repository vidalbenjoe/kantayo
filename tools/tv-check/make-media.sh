#!/usr/bin/env sh
# Regenerates the synthetic test media. Needs ffmpeg. No commercial content.
# One 1 kHz beep per second, so sound and picture can be compared by ear.
set -e
cd "$(dirname "$0")/media"
clicks="aevalsrc='0.4*sin(2*PI*880*t)*lt(mod(t,1),0.08)':d=10:s=44100"
picture="testsrc2=size=1280x720:rate=30:duration=10"
ffmpeg -y -v error -f lavfi -i "$clicks" -c:a libmp3lame -b:a 128k clicks.mp3
ffmpeg -y -v error -f lavfi -i "$picture" -f lavfi -i "$clicks" -c:v libx264 -profile:v main -pix_fmt yuv420p -b:v 700k -c:a aac -movflags +faststart -shortest pattern.mp4
ffmpeg -y -v error -f lavfi -i "$picture" -f lavfi -i "$clicks" -c:v libvpx-vp9 -b:v 500k -deadline realtime -cpu-used 8 -c:a libopus -shortest pattern.webm

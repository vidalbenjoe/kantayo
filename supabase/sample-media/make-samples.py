"""Regenerates the sample karaoke videos, music and backgrounds. Needs ffmpeg and a
monospaced font.

Everything is made here: the words are our own and the tune is a plain pattern
of tones, so there is no commercial content. Usage:
python make-samples.py path/to/monospaced-bold.ttf [d.mp3 ...]
Without names it makes everything.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

font = Path(sys.argv[1]).as_posix().replace(":", r"\:")
out = Path(__file__).parent / "samples"
wanted = sys.argv[2:]
size, char = 72, 0.55  # font size, and width of one character relative to it
seconds, first_line, line_every, word_every = 24, 4.0, 4.5, 0.75

samples = {
    "a.webm": ("0x14304a", [261.6, 329.6, 392.0, 523.3], ["Kanta tayo kahit saan", "Isa dalawa tatlo apat"]),
    "b.webm": ("0x3a1f4a", [293.7, 349.2, 440.0, 587.3], ["Tawa muna bago awit", "Lima anim pito walo"]),
    "c.mp4": ("0x1f4a33", [246.9, 311.1, 370.0, 493.9], ["Sabay tayo ngayong gabi", "Isa pa bago umuwi"]),
}


def text(words, x, y, colour, when, fontsize=size):
    return (
        f"drawtext=fontfile='{font}':text='{words}':x={x}:y={y}:fontsize={fontsize}"
        f":y_align=font:fontcolor={colour}:borderw=5:bordercolor=black:enable='{when}'"
    )


for name, (background, notes, verses) in samples.items():
    if wanted and name not in wanted:
        continue
    layers = [text(f"Kantayo sample {name[0].upper()}", 390, 250, "white", "lt(t,3.5)", 48)]
    for index in range(4):
        start = first_line + index * line_every
        line = verses[index % 2]
        left = int((1280 - len(line) * size * char) / 2)
        shown = f"between(t,{start - 1.2},{start + 3.2})"
        layers.append(text(line, left, 470, "white", shown))
        at = 0
        for place, word in enumerate(line.split(" ")):
            sung = f"between(t,{start + place * word_every},{start + 3.2})"
            layers.append(text(word, int(left + at * size * char), 470, "0xff6070", sung))
            at += len(word) + 1
        for dot in range(3):
            layers.append(text("o", 580 + dot * 45, 370, "0xffb627", f"between(t,{start - 1.2},{start - 0.4 * dot})", 48))
    tune = "+".join(
        f"0.16*sin(2*PI*{notes[(step * 3) % 4]}*t)*exp(-3*(t-{step * word_every}))*gte(t,{step * word_every})"
        f"*lt(t,{(step + 1) * word_every})"
        for step in range(int(seconds / word_every))
    )
    codec = (
        ["-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p", "-crf", "30", "-c:a", "aac", "-movflags", "+faststart"]
        if name.endswith("mp4")
        else ["-c:v", "libvpx-vp9", "-crf", "42", "-b:v", "0", "-deadline", "good", "-cpu-used", "5", "-c:a", "libopus"]
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"color={background}:s=1280x720:r=25:d={seconds}",
         "-f", "lavfi", "-i", f"aevalsrc='{tune}':d={seconds}:s=44100", "-vf", ",".join(layers),
         *codec, "-g", "25", "-b:a", "96k", "-shortest", str(out / name)],
        check=True,
    )
    print(name, (out / name).stat().st_size)


# Native songs: a beep starts exactly with every word in the lyrics file (or every
# line, when it has no word times), so that the highlight can be measured.
def starts(path):
    source = path.read_text(encoding="utf-8")
    if path.suffix == ".json":
        return [part["startMs"] / 1000 for line in json.loads(source)["lines"] for part in line["segments"]]
    times = re.findall(r"<(\d+):([\d.]+)>\S", source) or re.findall(r"^\[(\d+):([\d.]+)\]\S", source, re.M)
    return [int(minutes) * 60 + float(rest) for minutes, rest in times]


def ffmpeg(name, *arguments):
    if wanted and name not in wanted:
        return
    subprocess.run(["ffmpeg", "-y", "-v", "error", *arguments, str(out / name)], check=True)
    print(name, (out / name).stat().st_size)


lyrics = Path(__file__).parent / "lyrics"
for name, source, length in [
    ("d.mp3", "walang-uwian.lrc", 40),
    ("e.weba", "yakapin-ang-umaga.lrc", 24),
    ("f.mp3", "yugyog-sa-sala.json", 20),
]:
    beeps = "+".join(
        f"between(t,{at:.3f},{at + 0.12:.3f})*sin(2*PI*{[659.3, 784, 880][n % 3]}*t)*(1-(t-{at:.3f})/0.12)"
        for n, at in enumerate(starts(lyrics / source))
    )
    codec = ["-c:a", "libmp3lame"] if name.endswith("mp3") else ["-c:a", "libopus", "-f", "webm"]
    ffmpeg(name, "-f", "lavfi", "-i", f"aevalsrc='0.5*({beeps})+0.03*sin(2*PI*131*t)':d={length}:s=48000", *codec, "-b:a", "96k")

glow = "gradients=s=1280x720:c0=0x14304a:c1=0x7a2f5a:c2=0xd9822b:n=3:seed=4"
ffmpeg("d.jpg", "-f", "lavfi", "-i", f"{glow}:d=1", "-frames:v", "1", "-q:v", "4")
ffmpeg("f.webm", "-f", "lavfi", "-i", f"{glow}:speed=0.02:r=24:d=8", "-c:v", "libvpx-vp9", "-crf", "45", "-b:v", "0", "-pix_fmt", "yuv420p")

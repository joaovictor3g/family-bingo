#!/bin/sh
# Makes every sound file of the game again. Needs uv, ffmpeg and node; downloads the instruments and the voice model.
# Usage: sh scripts/audio/build.sh [work folder]
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=$here/../../src/audio
work=${1:-$here/.work}
mkdir -p "$work/wav" "$out"
cd "$work"

get() { [ -s "$1" ] || curl -fsSL -o "$1" "$2"; }
get gu.sf2 https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/main/GeneralUser-GS.sf2
get kokoro.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
get voices.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
[ -d node_modules/spessasynth_core ] || npm install --silent --prefix . spessasynth_core@4
[ -d venv ] || { uv venv -q --python 3.12 venv; uv pip install -q --python venv/bin/python numpy soundfile kokoro-onnx; }

cp "$here/music.mjs" . # so that it finds node_modules
node music.mjs gu.sf2 wav
[ -n "$SKIP_VOICE" ] || venv/bin/python "$here/voice.py" kokoro.onnx voices.bin wav "$out"

# The calm loop stays under the conversation, the others step forward. Plain gain: the loops must stay cut to the sample.
master() { # name, loudness wanted
  now=$(ffmpeg -hide_banner -i "wav/$1.wav" -af ebur128 -f null - 2>&1 | awk '/I:/ { v = $2 } END { print v }')
  gain=$(awk "BEGIN { print $2 - ($now) }")
  ffmpeg -v error -y -i "wav/$1.wav" -af "volume=${gain}dB,equalizer=f=3500:t=q:w=0.8:g=2.5,highshelf=f=8000:g=3,alimiter=limit=0.9:attack=3:release=60:level=0:latency=1" -c:a libmp3lame -b:a "${3:-128k}" "$out/$1.mp3"
  echo "$1 $now -> $2"
}
master calm -20
master tense -17
master party -15.5
for s in streak2 streak3 streak4 streak5 verge bingo; do master $s -14 96k; done
for l in pt en; do ffmpeg -v error -y -i "wav/voice-$l.wav" -c:a libmp3lame -b:a 64k "$out/voice-$l.mp3"; done
ls -la "$out"

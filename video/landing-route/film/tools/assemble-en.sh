#!/bin/sh
set -eu

FILM=$(cd "$(dirname "$0")/.." && pwd)
VIDEO_ROOT=$(cd "$FILM/.." && pwd)
WORK="$FILM/renders/en"
ORIGINAL="$VIDEO_ROOT/../../docs/pages/sdlc-development/guides/assets/video/landing-route.mp4"
OUTPUT="$VIDEO_ROOT/landing-route.en.mp4"
mkdir -p "$WORK"

[ -f "$ORIGINAL" ] || { echo "Missing published source video" >&2; exit 1; }
[ ! -e "$OUTPUT" ] || { echo "English output already exists" >&2; exit 1; }
expected_sha=66a4c034c19971b9f518c3f6d87149d875ca4bb4f6b5f862e4850c9a989888a4
actual_sha=$(shasum -a 256 "$ORIGINAL" | awk '{print $1}')
[ "$actual_sha" = "$expected_sha" ] || { echo "Source video does not match landing manifest" >&2; exit 1; }

ffmpeg -hide_banner -v error -y \
  -i "$FILM/assets/vo-en/scene-01.mp3" \
  -i "$FILM/assets/vo-en/scene-02.mp3" \
  -i "$FILM/assets/vo-en/scene-03.mp3" \
  -i "$FILM/assets/vo-en/scene-04.mp3" \
  -i "$FILM/assets/vo-en/scene-05.mp3" \
  -filter_complex \
  "[0:a]aresample=48000,aformat=channel_layouts=stereo,adelay=2000|2000,apad,atrim=0:12.5,asetpts=N/SR/TB[a0];[1:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:22.9,asetpts=N/SR/TB[a1];[2:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:14.9,asetpts=N/SR/TB[a2];[3:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:8.6,asetpts=N/SR/TB[a3];[4:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:11.7,asetpts=N/SR/TB[a4];[a0][a1][a2][a3][a4]concat=n=5:v=0:a=1,atrim=0:70.6,asetpts=N/SR/TB[out]" \
  -map "[out]" -c:a pcm_s16le -ar 48000 -ac 2 "$WORK/voice.wav"

ffmpeg -hide_banner -i "$WORK/voice.wav" \
  -af loudnorm=I=-16:TP=-5.5:LRA=11:print_format=json \
  -f null - 2> "$WORK/loudnorm-measurement.json"
python3 - "$WORK/loudnorm-measurement.json" "$WORK/loudnorm-values.json" <<'PY'
import json
import re
import sys
from pathlib import Path

text = Path(sys.argv[1]).read_text()
matches = re.findall(r'\{[^{}]*"input_i"[^{}]*\}', text, re.S)
if not matches:
    raise SystemExit("Could not read loudness measurement")
report = json.loads(matches[-1])
fields = ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")
Path(sys.argv[2]).write_text(json.dumps({key: report[key] for key in fields}))
PY
read_values=$(cat "$WORK/loudnorm-values.json")
mi=$(printf '%s' "$read_values" | python3 -c 'import json,sys;print(json.load(sys.stdin)["input_i"])')
mtp=$(printf '%s' "$read_values" | python3 -c 'import json,sys;print(json.load(sys.stdin)["input_tp"])')
mlra=$(printf '%s' "$read_values" | python3 -c 'import json,sys;print(json.load(sys.stdin)["input_lra"])')
mth=$(printf '%s' "$read_values" | python3 -c 'import json,sys;print(json.load(sys.stdin)["input_thresh"])')
moff=$(printf '%s' "$read_values" | python3 -c 'import json,sys;print(json.load(sys.stdin)["target_offset"])')

ffmpeg -hide_banner -v error -y -i "$WORK/voice.wav" \
  -af "loudnorm=I=-16:TP=-5.5:LRA=11:measured_I=$mi:measured_TP=$mtp:measured_LRA=$mlra:measured_thresh=$mth:offset=$moff:linear=true,alimiter=limit=0.531:attack=2:release=50:level=disabled" \
  -t 70.6 -c:a aac -b:a 160k -ar 48000 -ac 2 "$WORK/voice.m4a"

ffmpeg -hide_banner -v error -y -i "$ORIGINAL" -i "$WORK/voice.m4a" \
  -map 0:v:0 -map 1:a:0 -map_metadata 0 -c:v copy -c:a copy \
  -movflags +faststart -t 70.6 "$OUTPUT"

frames=$(ffprobe -v error -select_streams v -count_frames -show_entries stream=nb_read_frames -of csv=p=0 "$OUTPUT")
duration=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUTPUT")
[ "$frames" = 2118 ] || { echo "Unexpected frame count: $frames" >&2; exit 1; }
python3 - "$duration" <<'PY'
import sys
if abs(float(sys.argv[1]) - 70.6) > 0.08:
    raise SystemExit(f"Unexpected video duration: {sys.argv[1]}")
PY
ffmpeg -hide_banner -v error -xerror -i "$OUTPUT" -f null -

ffmpeg -hide_banner -i "$OUTPUT" -vn -af loudnorm=print_format=json -f null - 2> "$WORK/final-loudness.json"
python3 - "$WORK/final-loudness.json" <<'PY'
import json
import re
import sys
from pathlib import Path

text = Path(sys.argv[1]).read_text()
matches = re.findall(r'\{[^{}]*"input_i"[^{}]*\}', text, re.S)
if not matches:
    raise SystemExit("Could not read final loudness")
report = json.loads(matches[-1])
integrated = float(report["input_i"])
peak = float(report["input_tp"])
print(f"integrated loudness {integrated:.2f} LUFS, true peak {peak:.2f} dBTP")
if not -16.5 <= integrated <= -15.5 or peak > -4.5:
    raise SystemExit("Final audio outside target loudness or peak")
PY

shasum -a 256 "$OUTPUT"
stat -f 'size %z bytes' "$OUTPUT"

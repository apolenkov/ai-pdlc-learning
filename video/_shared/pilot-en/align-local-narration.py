"""Pin local synthesized scenes and align existing subtitles to an offline transcription."""
from difflib import SequenceMatcher
from hashlib import file_digest
from pathlib import Path
import bisect
import json
import math
import re
import sys
import wave

FPS = 30
SAMPLE_RATE = 48_000
SAMPLES_PER_FRAME = SAMPLE_RATE // FPS
LEAD_FRAMES = 2
TIME_PATTERN = r'(\d+):(\d+):(\d+)\.(\d{3})'
TIMING = re.compile(rf'^{TIME_PATTERN} --> {TIME_PATTERN}', re.M)


def milliseconds(groups):
    hours, minutes, seconds, millis = map(int, groups)
    return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis


def timestamp(millis):
    seconds, fraction = divmod(round(millis), 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f'{hours:02}:{minutes:02}:{seconds:02}.{fraction:03}'


def script_letters(text):
    return ''.join(letter for letter in re.sub(r'<[^>]+>', '', text).casefold() if letter.isalnum())


def heard_letters(transcript):
    letters, times = [], []
    for part in transcript['transcription']:
        for token in part['tokens']:
            if token['text'].startswith('[_'):
                continue
            string = script_letters(token['text'])
            start, end = (token['offsets'][key] for key in ('from', 'to'))
            for index, letter in enumerate(string):
                width = (end - start) / len(string)
                letters.append(letter)
                times.append((start + index * width, start + (index + 1) * width))
    return ''.join(letters), times


def interpolate(points, at):
    i = bisect.bisect_left(points, (at, -math.inf))
    if i == 0:
        start, end = points[0], points[1]
    elif i == len(points):
        start, end = points[-2], points[-1]
    else:
        start, end = points[i - 1], points[i]
    return round(start[1] + (at - start[0]) * (end[1] - start[1]) / (end[0] - start[0]))


def source_cues(captions):
    cues = []
    for block in captions.split('\n\n'):
        timing = TIMING.search(block)
        if timing and not block.startswith('screen-'):
            text = block[block.index('\n', timing.end()) + 1:]
            bounds = timing.groups()
            cues.append((milliseconds(bounds[:4]), milliseconds(bounds[4:]), script_letters(text)))
    return cues


def scene_map(cues, transcript, duration):
    expected = ''.join(text for _, _, text in cues)
    heard, times = heard_letters(transcript)
    matcher = SequenceMatcher(None, expected, heard, autojunk=False)
    aligned = {}
    for expected_pos, heard_pos, size in matcher.get_matching_blocks():
        for shift in range(size):
            aligned[expected_pos + shift] = times[heard_pos + shift]

    position = 0
    points = {}
    for before, after, text in cues:
        matching = [aligned[i] for i in range(position, position + len(text)) if i in aligned]
        if not matching:
            raise ValueError(f'No aligned words for cue at {timestamp(before)}')
        begin = max(0, min(matching[0][0], duration - 1))
        end = max(begin + 1, min(matching[-1][1], duration))
        points[before] = round(begin)
        points[after] = round(end)
        position += len(text)
    return points, matcher.ratio(), len(expected), len(heard)


def main():
    if len(sys.argv) != 3:
        raise SystemExit('Usage: align-local-narration.py <built media dir> <pilot-out/film>')
    media, output = map(Path, sys.argv[1:])
    film = output.name
    local = output / 'en-synthesis'
    plan = json.loads((output / 'en-narration-plan.json').read_text())
    order = sorted(plan, key=lambda scene: plan[scene]['start'])
    captions = {
        lang: (media / (f'{film}.vtt' if lang == 'ru' else f'{film}.ru-audio.{lang}.vtt')).read_text()
        for lang in ('ru', 'en', 'he')
    }
    original = source_cues(captions['en'])
    combined = local / 'narration.wav'
    timing = []
    report = ['scene\tchar_similarity\texpected_chars\trecognized_chars\tfirst_cue_ms\tlast_cue_ms']
    total = 0
    with wave.open(str(combined), 'wb') as track:
        track.setparams((1, 2, SAMPLE_RATE, 0, 'NONE', 'not compressed'))
        for scene in order:
            source_file = local / f'scene-{scene}.wav'
            transcript = json.loads((local / f'asr-{scene}.json').read_text())
            with wave.open(str(source_file), 'rb') as source:
                if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, SAMPLE_RATE):
                    raise ValueError(f'Unexpected PCM format in {source_file}')
                available_samples = source_file.stat().st_size // 2
                waveform = source.readframes(min(source.getnframes(), available_samples))
            if not waveform or len(waveform) % 2:
                raise ValueError(f'Incomplete PCM data in {source_file}')
            # Streamed WAV responses can advertise an open-ended data chunk.
            samples = len(waveform) // 2
            lead_samples = LEAD_FRAMES * SAMPLES_PER_FRAME
            track.writeframesraw(bytes(2 * lead_samples))
            track.writeframesraw(waveform)
            before = round(plan[scene]['start'] * 1000)
            after = round(plan[scene]['end'] * 1000)
            frame_count = max(math.ceil(samples / SAMPLES_PER_FRAME) + LEAD_FRAMES + 1,
                              round((after - before) * FPS / 1000))
            track.writeframesraw(bytes(2 * (frame_count * SAMPLES_PER_FRAME - lead_samples - samples)))
            cues = [(start, end, text) for start, end, text in original if before <= start < after]
            duration = samples * 1000 / SAMPLE_RATE
            points, score, expected, recognized = scene_map(cues, transcript, duration)
            lead_ms = LEAD_FRAMES * 1000 / FPS
            points = {at: round(value + lead_ms) for at, value in points.items()}
            report.append(f'{scene}\t{score:.4f}\t{expected}\t{recognized}\t{min(points.values())}\t{max(points.values())}')
            points.setdefault(before, 0)
            points.setdefault(after, round(duration + lead_ms))
            timing.append((before, after, total, total + frame_count, sorted(points.items())))
            total += frame_count

    def remap(match):
        start, end = milliseconds(match.groups()[:4]), milliseconds(match.groups()[4:])
        previous_line = match.string[:match.start()].rstrip('\n').rsplit('\n', 1)[-1]
        for before, after, first, last, points in timing:
            if before <= start < after and end <= after:
                offset = first * 1000 / FPS
                ceiling = math.floor(last * 1000 / FPS)
                if previous_line.startswith('screen-'):
                    # Screen descriptions follow the picture, whose scene clock is unchanged.
                    begin, finish = start - before, end - before
                else:
                    begin, finish = interpolate(points, start), interpolate(points, end)
                a = max(math.ceil(offset), round(offset + begin))
                b = min(ceiling, max(a + 1, round(offset + finish)))
                if a >= b:
                    raise ValueError(f'Degenerate localized cue: {match.group()}')
                return f'{timestamp(a)} --> {timestamp(b)}'
        raise ValueError(f'Original caption crosses a scene: {match.group()}')

    for lang, text in captions.items():
        (local / f'{film}.en-audio.{lang}.vtt').write_text(TIMING.sub(remap, text))
    with combined.open('rb') as stream:
        digest = file_digest(stream, 'sha256').hexdigest()
    (local / 'local-narration.json').write_text(json.dumps({
        'file': combined.name, 'sha256': digest, 'frames': total,
        'cuts': [first for _, _, first, _, _ in timing[1:]],
    }, indent=2) + '\n')
    (local / 'alignment.tsv').write_text('\n'.join(report) + '\n')


if __name__ == '__main__':
    main()

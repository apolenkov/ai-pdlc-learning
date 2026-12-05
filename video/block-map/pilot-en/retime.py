"""Join the approved cue and insert the same chapter pauses in both voices."""
import json
from pathlib import Path
import re
import sys
import wave

SAMPLE_RATE = 48_000
SOURCE = Path(__file__).resolve().parents[1]
CONFIG = json.loads((SOURCE / 'pilot-en/timing.json').read_text())
DURATION = CONFIG['durationMs']
CUTS = CONFIG['partCutsMs']
HOLD = CONFIG['partHoldMs']
CUE_NUMBER = 15
CUE_START, CUE_END = 49_000, 53_706
TAKE_AT = 49_025
TAKE_WORDS = (49_143, 53_539)
TIMING = re.compile(r'^(\d+:\d+:\d+\.\d+) --> (\d+:\d+:\d+\.\d+)', re.M)


def position(ms):
    return ms * (SAMPLE_RATE // 1000) * 2


def read_wav(path):
    with wave.open(str(path), 'rb') as stream:
        if (stream.getnchannels(), stream.getsampwidth(), stream.getframerate()) != (1, 2, SAMPLE_RATE):
            raise ValueError(f'Expected mono PCM16 at {SAMPLE_RATE} Hz: {path}')
        return stream.readframes(stream.getnframes())


def write_wav(path, data):
    with wave.open(str(path), 'wb') as stream:
        stream.setparams((1, 2, SAMPLE_RATE, 0, 'NONE', 'not compressed'))
        stream.writeframes(data)


def milliseconds(stamp):
    hours, minutes, seconds = stamp.split(':')
    sec, ms = seconds.split('.')
    return ((int(hours) * 60 + int(minutes)) * 60 + int(sec)) * 1000 + int(ms)


def vtt_time(ms):
    seconds, ms = divmod(ms, 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f'{hours:02}:{minutes:02}:{seconds:02}.{ms:03}'


def shifted(time, *, endpoint=False):
    pauses = sum(cut < time or (cut == time and not endpoint) for cut in CUTS)
    return time + pauses * HOLD


def insert_pauses(audio):
    segments = [audio[position(a):position(b)] for a, b in zip([0, *CUTS], [*CUTS, DURATION])]
    result = bytes(position(HOLD)).join(segments)
    assert len(result) == position(DURATION + len(CUTS) * HOLD)
    return result


def subtitles(content, source_timing, english):
    matched = 0

    def timestamps(_match):
        nonlocal matched
        matched += 1
        start, end = source_timing[matched - 1]
        if english and matched == CUE_NUMBER:
            start, end = TAKE_WORDS
        if any(start < cut < end for cut in CUTS):
            raise ValueError(f'Caption crosses a part cut at cue {matched}: {start}–{end}')
        return f'{vtt_time(shifted(start))} --> {vtt_time(shifted(end, endpoint=True))}'

    result = TIMING.sub(timestamps, content)
    if matched != len(source_timing):
        raise ValueError(f'Caption count {matched} differs from audio cue count {len(source_timing)}')
    return result


def main():
    if len(sys.argv) != 5:
        raise SystemExit('Usage: retime.py <RU PCM WAV> <EN v1 PCM WAV> <take PCM WAV> <pilot-out/block-map>')
    russian, english, take, output = map(Path, sys.argv[1:])
    ru_audio, en_audio, replacement = map(read_wav, (russian, english, take))
    if len(ru_audio) != len(en_audio) or len(ru_audio) != position(DURATION):
        raise ValueError('Input tracks must cover the original film duration')
    window = bytearray(position(CUE_END - CUE_START))
    first = position(TAKE_AT - CUE_START)
    if first + len(replacement) > len(window):
        raise ValueError('The take crosses the start of cue 16')
    window[first:first + len(replacement)] = replacement
    retaken = en_audio[:position(CUE_START)] + window + en_audio[position(CUE_END):]
    assert len(retaken) == len(en_audio)
    assert retaken[:position(CUE_START)] == en_audio[:position(CUE_START)]
    assert retaken[position(CUE_END):] == en_audio[position(CUE_END):]
    for voice, audio in [('ru', ru_audio), ('en', retaken)]:
        write_wav(output / f'{voice}-retimed.wav', insert_pauses(audio))

    translations = {lang: (SOURCE / f'block-map{suffix}.vtt').read_text()
                    for lang, suffix in [('ru', ''), ('en', '.en'), ('he', '.he')]}
    en_vtt = (output / 'block-map.en.v1.vtt').read_text()
    (tracks := output / 'tracks').mkdir(exist_ok=True)
    for voice, base in [('ru', translations['ru']), ('en', en_vtt)]:
        source_times = [tuple(map(milliseconds, match.groups())) for match in TIMING.finditer(base)]
        for lang, text in translations.items():
            if voice == lang == 'en':
                text = en_vtt
            result = subtitles(text, source_times, voice == 'en')
            (tracks / f'{voice}-audio.{lang}.vtt').write_text(result)
    for lang in ('en', 'he'):
        chapters = json.loads((SOURCE / f'block-map.chapters.{lang}.json').read_text())
        starts = [0, *(shifted(cut, endpoint=True) for cut in CUTS)]
        speeches = [0, *(shifted(cut) for cut in CUTS)]
        ends = [*starts[1:], shifted(DURATION)]
        for chapter, start, speech, end in zip(chapters, starts, speeches, ends, strict=True):
            chapter.update(start=start / 1000, titleStart=start / 1000, speechStart=speech / 1000, end=end / 1000)
        (output / f'chapters.{lang}.json').write_text(json.dumps(chapters, ensure_ascii=False) + '\n')

    print('Unchanged EN PCM before cue 15 and after the cue 16 boundary. Five equal pauses inserted in each voice.')


if __name__ == '__main__':
    main()

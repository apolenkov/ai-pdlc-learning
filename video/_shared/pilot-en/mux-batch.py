"""Assemble both pilot editions on the Mac from a prepared picture and pinned audio."""
from hashlib import file_digest
import json
from pathlib import Path
import re
import subprocess
import sys

RATE = 48_000
STAMP = r'(\d+):(\d+):(\d+)\.(\d{3})'
CUE = re.compile(rf'^{STAMP} --> {STAMP}', re.M)


def ffmpeg(*args, capture=False):
    return subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', *map(str, args)],
                          check=True, capture_output=capture).stdout


def checksum(path):
    with path.open('rb') as stream:
        return file_digest(stream, 'sha256').hexdigest()


def ms(stamp):
    h, m, s, fraction = map(int, stamp)
    return ((h * 60 + m) * 60 + s) * 1000 + fraction


def stamp(time):
    seconds, millis = divmod(round(time), 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f'{hours:02}:{minutes:02}:{seconds:02}.{millis:03}'


def caption_timing(source, scenes, voice, fps):
    def replace(match):
        a, b = ms(match.groups()[:4]), ms(match.groups()[4:])
        for scene in scenes:
            first, last = scene[voice]
            if 1000 * first <= a * fps < 1000 * last and b * fps <= 1000 * last:
                offset = (scene['start'] - first) * 1000 / fps
                return f'{stamp(a + offset)} --> {stamp(b + offset)}'
        raise ValueError(f'Caption crosses a scene boundary on {voice}: {match.group()}')
    return CUE.sub(replace, source)


def remap_chapters(source, scenes, fps, chapter_lead_frames=0):
    for chapter in source:
        source_start = round(chapter['start'] * fps)
        start = max(0, source_start - chapter_lead_frames)
        end = round(chapter['end'] * fps) - chapter_lead_frames
        first = next(scene for scene in scenes if scene['ru'][0] == start)
        last = next(scene for scene in scenes if scene['ru'][1] == end)
        following = next((scene for scene in scenes if scene['ru'][0] == end), None)
        speech_offset = round(chapter['speechStart'] * fps) - source_start
        chapter.update(
            start=first['titleStart'] / fps,
            titleStart=first['titleStart'] / fps,
            speechStart=(first['start'] + speech_offset) / fps,
            end=(following['titleStart'] if following else last['start'] + last['frames']) / fps,
        )


def main():
    if len(sys.argv) != 5:
        raise SystemExit('Usage: mux-batch.py <film source dir> <built media dir> <pilot-timeline.json> <pilot-out/film>')
    source, media, timeline_file, output = map(Path, sys.argv[1:])
    film = source.name
    timeline = json.loads(timeline_file.read_text())
    fps, scenes, frames = (timeline[k] for k in ('fps', 'scenes', 'frames'))
    assert RATE % fps == 0
    bytes_per_frame = 2 * (RATE // fps)
    manifest = json.loads((source / 'video-manifest.json').read_text())
    local_media = output / 'en-synthesis'
    narration_path = local_media / 'local-narration.json'
    local = json.loads(narration_path.read_text()) if narration_path.is_file() else None
    english = local or (manifest.get('localized') or {}).get('en', {}).get('video')
    if any(('en' in scene) != bool(english) for scene in scenes):
        raise ValueError(f'English audio timeline and source manifest disagree: {film}')
    editions = {'ru': manifest}
    if english:
        editions['en'] = english
    (tracks := output / 'tracks').mkdir(exist_ok=True)
    (output / 'pilot-timeline.json').write_text(timeline_file.read_text())
    sums = []
    for voice, edition in editions.items():
        input_dir = local_media if local and voice == 'en' else media
        audio = input_dir / edition['file']
        if checksum(audio) != edition['sha256']:
            raise ValueError(f'Source digest mismatch: {audio}')
        raw = ffmpeg('-i', audio, '-map', '0:a:0', '-ac', 1, '-ar', RATE,
                     '-af', f'atrim=end_sample={scenes[-1][voice][1] * RATE // fps}',
                     '-f', 's16le', '-', capture=True)
        expected_bytes = scenes[-1][voice][1] * bytes_per_frame
        # The MP4 edit list can round the decoded audio down by one PCM sample.
        if len(raw) == expected_bytes - 2:
            raw += b'\0\0'
        elif len(raw) != expected_bytes:
            raise ValueError(f'Unexpected decoded duration: {audio}')
        destination = bytearray(frames * bytes_per_frame)
        for scene in scenes:
            a, b = scene[voice]
            offset = scene['start'] * bytes_per_frame
            chunk = raw[a * bytes_per_frame:b * bytes_per_frame]
            destination[offset:offset + len(chunk)] = chunk
        pcm = output / f'{voice}-retimed.pcm'
        pcm.write_bytes(destination)
        mp4 = output / f'{film}.{voice}.mp4'
        ffmpeg('-y', '-i', output / 'picture.mp4', '-f', 's16le', '-ar', RATE, '-ac', 1,
               '-i', pcm, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac',
               '-b:a', '128k', '-movflags', '+faststart', mp4)
        pcm.unlink()
        sums.append(f'{checksum(mp4)}  {mp4.name}')
        for language in ('ru', 'en', 'he'):
            suffix = '' if (voice, language) == ('ru', 'ru') else f'.{voice}-audio.{language}'
            original = (input_dir / f'{film}{suffix}.vtt').read_text()
            converted = caption_timing(original, scenes, voice, fps)
            (tracks / f'{voice}-audio.{language}.vtt').write_text(converted)
    for language in ('en', 'he'):
        chapters = json.loads((source / f'{film}.chapters.{language}.json').read_text())
        remap_chapters(chapters, scenes, fps, timeline.get('chapterLeadFrames', 0))
        (output / f'chapters.{language}.json').write_text(json.dumps(chapters, ensure_ascii=False) + '\n')
    (output / 'SHA256SUMS').write_text('\n'.join(sums) + '\n')
    print('\n'.join(sums))


if __name__ == '__main__':
    main()

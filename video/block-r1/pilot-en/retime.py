from pathlib import Path
import re
import wave
import sys

sample_rate = 48_000
shift_ru = 40 / 30
if len(sys.argv) != 5:
    raise SystemExit('Usage: retime.py <RU PCM WAV> <EN PCM WAV> <built guide assets> <local output>')
russian_wav, english_wav, vtts, output = map(Path, sys.argv[1:])
source = Path(__file__).resolve().parents[1]
output.mkdir(parents=True, exist_ok=True)

stamp = r'(\d\d:\d\d:\d\d\.\d{3})'
timing = re.compile(rf'^{stamp} --> {stamp}', re.M)

def seconds(stamp):
    h, m, s = (float(x) for x in stamp.split(':'))
    return h * 3600 + m * 60 + s

def vtt_time(value):
    ms = round(value * 1000)
    s, ms = divmod(ms, 1000)
    m, s = divmod(s, 60)
    h, m = divmod(m, 60)
    return f'{h:02}:{m:02}:{s:02}.{ms:03}'

def read_wav(path):
    with wave.open(str(path), 'rb') as f:
        assert (f.getnchannels(), f.getsampwidth(), f.getframerate()) == (1,2,sample_rate)
        return f.readframes(f.getnframes())

def write_wav(path,data):
    with wave.open(str(path),'wb') as f:
        f.setparams((1,2,sample_rate,0,'NONE','not compressed'))
        f.writeframes(data)

def idx(sec):
    return round(sec*sample_rate)*2

def place(dst,start,chunk):
    pos=idx(start)
    dst[pos:pos+len(chunk)]=chunk

ru = read_wav(russian_wav)
en = read_wav(english_wav)
assert len(ru)==len(en)==idx(283.5)
new_ru = bytearray(ru)
new_ru[idx(40.1):idx(66.4)] = bytes(idx(66.4)-idx(40.1))
place(new_ru,40.1+shift_ru,ru[idx(40.1):idx(66.4-shift_ru)])
write_wav(output/'ru-retimed.wav',new_ru)

new_en=bytearray(en)
new_en[idx(6.2):idx(42.65)]=bytes(idx(42.65)-idx(6.2))
en_vtt=(source/'block-r1.deepgram.en.vtt').read_text()
shifts=[]
cursor=7.155
for cue in list(timing.finditer(en_vtt))[2:11]:
    before,after=map(seconds,cue.groups())
    first, last=before-.020,after+.080
    segment=en[idx(first):idx(last)]
    place(new_en,cursor,segment)
    shifts.append((before,after,cursor-first))
    cursor+=len(segment)/(sample_rate*2)+.090
assert cursor-.09 < 41.4333333333, cursor
write_wav(output/'en-retimed.wav',new_en)
print('EN scene 00 ends',round(cursor-.09,3), 'RU scene 0b ends', round(64.500604+shift_ru,3))

(outdir:=output/'tracks').mkdir(exist_ok=True)
for lang in ('ru','en'):
 for caption in ('ru','en','he'):
    name = 'block-r1.vtt' if (lang,caption)==('ru','ru') else f'block-r1.{lang}-audio.{caption}.vtt'
    content=(vtts/name).read_text()
    def shift(match):
        start,end=map(seconds,match.groups())
        if lang=='ru':
            off=shift_ru if 40.1<=start<66.4 else 0
        else:
            off=next((delta for a,b,delta in shifts if abs(start-a)<0.002 and abs(end-b)<0.002),0)
            if off==0 and 6.2<=start<42.65 and caption=='he':
                raise ValueError(f'Unaligned HE caption: {match.group()}')
        return f'{vtt_time(start+off)} --> {vtt_time(end+off)}'
    (outdir/f'{lang}-audio.{caption}.vtt').write_text(timing.sub(shift,content))

"""Pack a complete local score, or replace selected tracks with approved MiniMax masters.

python -I -X utf8 tools/music/pack_score.py --local
python -I -X utf8 tools/music/pack_score.py --minimax journey cloud battle cloudBattle

This step never sends a request. Only the GAME_TUNES table changes.
"""
import argparse
import base64
import io
import math
from pathlib import Path
import re
import tempfile

import numpy as np
from scipy.signal import resample_poly
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / '江湖轮回录·玄机卷.html'
OUT = ROOT / 'work' / 'score'
RATE = 24000


def import_master(key):
    path = OUT / 'minimax' / (key + '.mp3')
    with sf.SoundFile(path) as f:
        if f.format != 'MP3' or f.channels not in (1, 2) or not 16 <= f.frames/f.samplerate <= 600:
            raise ValueError(f'{key}: expected a 16–600 s mono or stereo MP3')
        audio = f.read(dtype='float32', always_2d=True)
        ratio = math.gcd(RATE, f.samplerate)
        audio = resample_poly(audio, RATE//ratio, f.samplerate//ratio, axis=0)
    if audio.shape[1] == 1:
        audio = np.repeat(audio, 2, axis=1)
    active = np.flatnonzero(np.abs(audio).max(axis=1) > .002)
    if not len(active) or active[-1]-active[0] < 15*RATE:
        raise ValueError(f'{key}: insufficient music')
    audio = audio[active[0]:active[-1]+1].copy()
    # The provider does not guarantee a loop point. Blend the tail into the opening.
    count = int(.42 * RATE)
    phase = np.linspace(0, np.pi/2, count)[:, None]
    audio[:count] = audio[:count]*np.sin(phase) + audio[-count:]*np.cos(phase)
    audio = audio[:-count]
    audio *= min(.15/np.sqrt(np.mean(audio**2)), .82/np.abs(audio).max())
    buf = io.BytesIO()
    with sf.SoundFile(buf, 'w', RATE, 2, format='OGG', subtype='VORBIS', compression_level=.55) as dest:
        for i in range(0, len(audio), 8192):
            dest.write(audio[i:i+8192])
    return buf.getvalue()


def validate(key, raw):
    with sf.SoundFile(io.BytesIO(raw)) as f:
        if f.format != 'OGG' or f.subtype != 'VORBIS' or f.channels != 2 or f.frames < 14*f.samplerate:
            raise ValueError(f'{key}: expected a stereo Vorbis loop')
        peak = max(float(np.abs(block).max()) for block in f.blocks(blocksize=8192, dtype='float32'))
        if not .02 < peak < 1:
            raise ValueError(f'{key}: invalid peak {peak}')
        return f.frames / f.samplerate


def main():
    options = argparse.ArgumentParser(description=__doc__)
    g = options.add_mutually_exclusive_group(required=True)
    g.add_argument('--local', action='store_true')
    g.add_argument('--minimax', nargs='+', choices=('journey', 'cloud', 'battle', 'cloudBattle'))
    args = options.parse_args()
    original = GAME.read_bytes()
    text = original.decode('utf-8')
    newline = '\r\n' if '\r\n' in text else '\n'
    names = text.split('var SCORE_NAMES={', 1)[1].split('};', 1)[0]
    tracks = re.findall(r"\b(\w+):'[^']+'", names)
    if not tracks or len(set(tracks)) != len(tracks):
        raise ValueError('Missing or duplicate score names')
    start = text.index('var GAME_TUNES={') + len('var GAME_TUNES={')
    end = text.index('};', start)
    current = dict(re.findall(r"(\w+):'([^']+)'", text[start:end]))
    lines = []
    total = 0
    for key in tracks:
        if args.local:
            raw = (OUT / 'local' / (key + '.ogg')).read_bytes()
        elif key in args.minimax:
            raw = import_master(key)
        else:
            raw = base64.b64decode(current[key], validate=True)
        total += validate(key, raw)
        lines.append(key + ":'" + base64.b64encode(raw).decode('ascii') + "'")
    body = newline + (',' + newline).join(lines) + newline
    page = (text[:start] + body + text[end:]).encode('utf-8')
    if original != GAME.read_bytes():
        raise RuntimeError('HTML changed during packing')
    if page != original:
        with tempfile.NamedTemporaryFile(dir=ROOT, delete=False) as temp:
            temp.write(page)
        Path(temp.name).replace(GAME)
    print(f'Packed {len(tracks)} tracks, {total:.1f} seconds. Rebuild the APK after packing.')


if __name__ == '__main__':
    main()

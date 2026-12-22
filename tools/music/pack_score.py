"""Pack local score assets, or replace selected tracks with approved MiniMax masters.

Examples::

    python -I -X utf8 tools/music/pack_score.py --local
    python -I -X utf8 tools/music/pack_score.py --minimax journey cloud
    python -I -X utf8 tools/music/pack_score.py --minimax n1 n24 n38
    python -I -X utf8 tools/music/pack_score.py --voices voice_travel voice_rain

--voices imports only the named work/voice/minimax/<key>.pcm or .mp3 files.
PCM is raw signed 16-bit little-endian, 32 kHz mono. Use --voice-format if
both masters exist. No credentials or metadata files are used for packing.

This step never sends a request and never reads credentials.  The four legacy
GAME_TUNES themes remain supported.  Map recordings are independent n1..n50
entries in MAP_SCORES; importing one map master leaves every other map entry
untouched.  ``--local`` can seed missing/placeholder map entries with the
existing local score as a safe fallback, while valid already-packed map tracks
are retained so a later local pack cannot undo a MiniMax replacement.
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
THEME_KEYS = ('journey', 'cloud', 'battle', 'cloudBattle')
MAP_KEYS = tuple(f'n{i}' for i in range(1, 51))
ALL_MINIMAX_KEYS = THEME_KEYS + MAP_KEYS
VOICE_DIR = ROOT / 'work' / 'voice' / 'minimax'
VOICE_KEYS = ('voice_opening', 'voice_travel', 'voice_interior', 'voice_battle', 'voice_rain')
VOICE_RATE = 22050
PCM_RATE = 32000
VOICE_MIN, VOICE_MAX = .35, 15  # seconds, before and after trimming

# Local map fallback selection.  An exact local/nX.ogg is preferred when it
# exists; otherwise one of the established local score stems is used.  This is
# only a fallback seed, not a claim that the 50 MiniMax masters are identical.
MAP_FALLBACKS = {
    **{key: 'journey' for key in ('n1', 'n2', 'n3', 'n9', 'n12', 'n18', 'n24', 'n30', 'n31')},
    **{key: 'road' for key in ('n4', 'n10', 'n13', 'n19', 'n23', 'n27', 'n32', 'n34', 'n35')},
    **{key: 'valley' for key in ('n6', 'n14', 'n20', 'n28', 'n36')},
    **{key: 'sect' for key in ('n5', 'n25', 'n26', 'n33', 'n37')},
    **{key: 'dungeon' for key in ('n7', 'n8', 'n11', 'n15', 'n16', 'n17', 'n21', 'n22', 'n29')},
    **{key: 'cloud' for key in ('n38', 'n39', 'n45', 'n47', 'n48')},
    **{key: 'cloudBattle' for key in ('n40', 'n41', 'n44', 'n49')},
    **{key: 'cloudCity' for key in ('n42', 'n43')},
    **{key: 'cloudRuin' for key in ('n46', 'n50')},
}
assert set(MAP_FALLBACKS) == set(MAP_KEYS)


def import_master(key):
    path = OUT / 'minimax' / (key + '.mp3')
    with sf.SoundFile(path) as f:
        if f.format != 'MP3' or f.channels not in (1, 2) or not 16 <= f.frames / f.samplerate <= 600:
            raise ValueError(f'{key}: expected a 16–600 s mono or stereo MP3')
        audio = f.read(dtype='float32', always_2d=True)
        ratio = math.gcd(RATE, f.samplerate)
        audio = resample_poly(audio, RATE // ratio, f.samplerate // ratio, axis=0)
    if audio.shape[1] == 1:
        audio = np.repeat(audio, 2, axis=1)
    active = np.flatnonzero(np.abs(audio).max(axis=1) > .002)
    if not len(active) or active[-1] - active[0] < 15 * RATE:
        raise ValueError(f'{key}: insufficient music')
    audio = audio[active[0]:active[-1] + 1].copy()
    # The provider does not guarantee a loop point. Blend the tail into the opening.
    count = int(.42 * RATE)
    phase = np.linspace(0, np.pi / 2, count)[:, None]
    audio[:count] = audio[:count] * np.sin(phase) + audio[-count:] * np.cos(phase)
    audio = audio[:-count]
    audio *= min(.15 / np.sqrt(np.mean(audio ** 2)), .82 / np.abs(audio).max())
    buf = io.BytesIO()
    with sf.SoundFile(buf, 'w', RATE, 2, format='OGG', subtype='VORBIS', compression_level=.55) as dest:
        for i in range(0, len(audio), 8192):
            dest.write(audio[i:i + 8192])
    return buf.getvalue()


def import_local(key):
    """Read an already-rendered local OGG without touching the source file."""
    path = OUT / 'local' / (key + '.ogg')
    with sf.SoundFile(path) as f:
        if f.format != 'OGG' or f.subtype != 'VORBIS' or f.channels != 2:
            raise ValueError(f'{key}: expected a stereo Vorbis local score')
        raw = f.read(dtype='float32', always_2d=True)
    return path.read_bytes()


def validate(key, raw):
    with sf.SoundFile(io.BytesIO(raw)) as f:
        if f.format != 'OGG' or f.subtype != 'VORBIS' or f.channels != 2 or f.frames < 14 * f.samplerate:
            raise ValueError(f'{key}: expected a stereo Vorbis loop')
        peak = max(float(np.abs(block).max()) for block in f.blocks(blocksize=8192, dtype='float32'))
        if not .02 < peak < 1:
            raise ValueError(f'{key}: invalid peak {peak}')
        return f.frames / f.samplerate


def voice_master(key, source_format):
    formats = (source_format,) if source_format else ('pcm', 'mp3')
    paths = [VOICE_DIR / f'{key}.{fmt}' for fmt in formats]
    sources = [p for p in paths if p.is_file()]
    if not sources:
        raise ValueError(f'{key}: 缺少本地母带（{VOICE_DIR}）')
    if len(sources) != 1:
        raise ValueError(f'{key}: 存在两种母带，请用 --voice-format pcm 或 mp3 指定')
    path = sources[0]
    if path.resolve() != path:
        raise ValueError(f'{key}: 不接受重定向的母带路径')
    if path.suffix == '.pcm':
        size = path.stat().st_size
        if size % 2 or not VOICE_MIN <= size / (2 * PCM_RATE) <= VOICE_MAX:
            raise ValueError(f'{key}: expected {VOICE_MIN}–{VOICE_MAX} s of mono PCM s16le at {PCM_RATE} Hz')
        return np.fromfile(path, dtype='<i2').astype('float32') / 32768, PCM_RATE
    with sf.SoundFile(path) as f:
        if (f.format != 'MP3' or f.channels not in (1, 2)
                or not VOICE_MIN <= f.frames / f.samplerate <= VOICE_MAX):
            raise ValueError(f'{key}: expected a {VOICE_MIN}–{VOICE_MAX} s mono or stereo MP3')
        return f.read(dtype='float32', always_2d=True).mean(axis=1), f.samplerate


def voice_activity(key, audio):
    if not VOICE_MIN <= len(audio) / VOICE_RATE <= VOICE_MAX or not np.isfinite(audio).all():
        raise ValueError(f'{key}: invalid voice duration or samples')
    # Reject quiet masters and isolated clicks rather than amplifying them into speech.
    active = np.flatnonzero(np.abs(audio) > .002)
    if len(active) < .08 * VOICE_RATE or active[-1] - active[0] < .2 * VOICE_RATE:
        raise ValueError(f'{key}: silent or insufficient voice')
    return active[0], active[-1]


def import_voice(key, source_format):
    audio, rate = voice_master(key, source_format)
    audio -= audio.mean()  # DC is not voice activity.
    ratio = math.gcd(VOICE_RATE, rate)
    audio = resample_poly(audio, VOICE_RATE // ratio, rate // ratio)
    start, end = voice_activity(key, audio)
    pad = round(.08 * VOICE_RATE)
    audio = audio[max(0, start - pad):end + pad + 1].copy()
    # Match existing GAME_VOICES (~0.05 RMS), leaving headroom for Vorbis peaks.
    audio *= min(.05 / np.sqrt(np.mean(audio ** 2)), .80 / np.abs(audio).max())
    buf = io.BytesIO()
    sf.write(buf, audio, VOICE_RATE, format='OGG', subtype='VORBIS', compression_level=.55)
    raw = buf.getvalue()
    with sf.SoundFile(io.BytesIO(raw)) as f:
        if (f.format, f.subtype, f.channels, f.samplerate) != ('OGG', 'VORBIS', 1, VOICE_RATE):
            raise ValueError(f'{key}: expected mono Vorbis at {VOICE_RATE} Hz')
        decoded = f.read(dtype='float32')
    voice_activity(key, decoded)
    rms = np.sqrt(np.mean(decoded ** 2))
    if not .015 <= rms <= .08 or np.abs(decoded).max() >= 1:
        raise ValueError(f'{key}: encoded voice too quiet, too loud or clipped')
    return raw, len(decoded) / VOICE_RATE, rms


def table_span(text, marker, required=True):
    """Return (body_start, body_end) for a simple single-quoted JS object."""
    start = text.find(marker)
    if start < 0:
        if required:
            raise ValueError(f'Missing {marker[:-1]} table')
        return None
    body_start = start + len(marker)
    body_end = text.find('};', body_start)
    if body_end < 0:
        raise ValueError(f'Unterminated {marker[:-1]} table')
    return body_start, body_end


def parse_table(text, marker, required=True):
    span = table_span(text, marker, required=required)
    if span is None:
        return None, None
    body_start, body_end = span
    body = text[body_start:body_end]
    entries = re.findall(r"(?<![\w$])([A-Za-z_]\w*):'([^']*)'", body)
    if not entries:
        raise ValueError(f'Empty or invalid {marker[:-1]} table')
    keys = [key for key, _ in entries]
    if len(keys) != len(set(keys)):
        raise ValueError(f'Duplicate keys in {marker[:-1]}')
    return dict(entries), span


def render_table(text, span, entries, newline):
    body_start, body_end = span
    body = newline + (',' + newline).join(f"{key}:'{value}'" for key, value in entries.items()) + newline
    return text[:body_start] + body + text[body_end:]


def decode_existing(key, value):
    """Decode a candidate MAP_SCORES value, rejecting placeholders and junk."""
    try:
        raw = base64.b64decode(value, validate=True)
        validate(key, raw)
    except Exception:
        return None
    return raw


def local_map_bytes(key):
    exact = OUT / 'local' / (key + '.ogg')
    if exact.is_file():
        return import_local(key)
    source = MAP_FALLBACKS[key]
    return import_local(source)


def pack_map_local(current):
    """Seed only absent/invalid n1..n50 values and retain valid packed masters."""
    entries = dict(current)
    total = 0
    for key in MAP_KEYS:
        raw = decode_existing(key, entries.get(key, '')) if key in entries else None
        if raw is None:
            raw = local_map_bytes(key)
            total += validate(key, raw)
            entries[key] = base64.b64encode(raw).decode('ascii')
        else:
            total += validate(key, raw)
    return entries, total


def pack_voices(text, keys, source_format):
    marker = 'var GAME_VOICES={'
    if text.count(marker) != 1:
        raise ValueError('Expected exactly one GAME_VOICES table')
    start, end = table_span(text, marker)
    body = text[start:end]
    # Only splice the selected base64 spans. Never re-render or normalize the
    # surrounding JS, its line endings, the music tables or the other voices.
    spans = {}
    pos = 0
    entry = re.compile(r"\s*([A-Za-z_]\w*)\s*:\s*'([A-Za-z0-9+/=]*)'\s*(?:,|\Z)")
    while pos < len(body) and not body[pos:].isspace():
        match = entry.match(body, pos)
        if not match or match[1] in spans:
            raise ValueError('Invalid or duplicate GAME_VOICES entry')
        spans[match[1]] = match.span(2)
        pos = match.end()
    if not set(keys) <= spans.keys():
        raise ValueError('Missing selected GAME_VOICES entry')
    for key in sorted(keys, key=spans.get, reverse=True):
        raw, duration, rms = import_voice(key, source_format)
        left, right = spans[key]
        body = body[:left] + base64.b64encode(raw).decode('ascii') + body[right:]
        print(f'{key}: {duration:.3f} s, mono Vorbis {VOICE_RATE} Hz, RMS {rms:.4f}')
    return text[:start] + body + text[end:]


def save_page(original, page):
    updated = page.encode('utf-8')
    if updated == original:
        return
    temp = tempfile.NamedTemporaryFile(dir=GAME.parent, delete=False)
    path = Path(temp.name)
    try:
        with temp:
            temp.write(updated)
        if original != GAME.read_bytes():
            raise RuntimeError('HTML changed during packing')
        path.replace(GAME)
    finally:
        path.unlink(missing_ok=True)


def main(argv=None):
    options = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    group = options.add_mutually_exclusive_group(required=True)
    group.add_argument('--local', action='store_true')
    group.add_argument('--minimax', nargs='+', choices=ALL_MINIMAX_KEYS,
                       metavar='TRACK', help='导入四个主题或 n1..n50 的已批准 MiniMax 曲目')
    group.add_argument('--voices', nargs='+', choices=VOICE_KEYS,
                       help='仅从 work/voice/minimax 导入选中的短句，不更改配乐')
    options.add_argument('--voice-format', choices=('pcm', 'mp3'),
                         help='指定本地母带格式；默认每条自动选择唯一存在的格式')
    args = options.parse_args(argv)
    if args.voice_format and not args.voices:
        options.error('--voice-format 仅用于 --voices')
    if args.voices and len(set(args.voices)) != len(args.voices):
        options.error('请勿重复选择短句')

    original = GAME.read_bytes()
    text = original.decode('utf-8')
    if args.voices:
        try:
            page = pack_voices(text, args.voices, args.voice_format)
        except (ValueError, OSError, sf.LibsndfileError) as exc:
            options.error(str(exc))
        save_page(original, page)
        print(f'Packed {len(args.voices)} voices. Rebuild the APK after packing.')
        return
    newline = '\r\n' if '\r\n' in text else '\n'

    score_names, _ = parse_table(text, 'var SCORE_NAMES={')
    tracks = list(score_names)
    if not tracks or len(set(tracks)) != len(tracks):
        raise ValueError('Missing or duplicate score names')
    current_game, game_span = parse_table(text, 'var GAME_TUNES={')
    for key in tracks:
        if key not in current_game:
            raise ValueError(f'GAME_TUNES missing {key}')

    map_current, map_span = parse_table(text, 'var MAP_SCORES={', required=False)
    selected = set(args.minimax or ())
    selected_maps = selected.intersection(MAP_KEYS)
    if selected_maps and map_current is None:
        raise ValueError('MAP_SCORES is required when importing n1..n50')

    game_updates = {}
    map_updates = {}
    total = 0
    if args.local:
        for key in tracks:
            raw = import_local(key)
            total += validate(key, raw)
            game_updates[key] = base64.b64encode(raw).decode('ascii')
        if map_current is not None:
            map_current, map_total = pack_map_local(map_current)
            total += map_total
            # All existing non-map entries remain in their original order; the
            # n1..n50 additions are appended in numeric order.
            map_updates = map_current
    else:
        for key in selected.intersection(current_game):
            raw = import_master(key)
            total += validate(key, raw)
            game_updates[key] = base64.b64encode(raw).decode('ascii')
        for key in selected_maps:
            raw = import_master(key)
            total += validate(key, raw)
            map_updates[key] = base64.b64encode(raw).decode('ascii')

    game_entries = dict(current_game)
    game_entries.update(game_updates)
    map_entries = dict(map_current) if map_current is not None else None
    if map_entries is not None and map_updates:
        map_entries.update(map_updates)

    page = render_table(text, game_span, game_entries, newline)
    if map_entries is not None and (args.local or map_updates):
        page = render_table(page, table_span(page, 'var MAP_SCORES={'), map_entries, newline)

    save_page(original, page)
    map_count = len(map_updates) if map_updates else (len(map_entries) if args.local and map_entries is not None else 0)
    packed_count = len(game_updates) + (len(map_updates) if args.minimax else 0)
    if args.local:
        packed_count = len(tracks)
    suffix = f', {map_count} map tracks' if map_count else ''
    print(f'Packed {packed_count} tracks{suffix}, {total:.1f} seconds. Rebuild the APK after packing.')


if __name__ == '__main__':
    main()

'use strict';

const { execFileSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const harness = String.raw`
import base64
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import shutil
import sys
import tempfile
from types import SimpleNamespace


def offline_only(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise AssertionError('network use in offline test')


sys.addaudithook(offline_only)
root = Path(sys.argv[1])
keys = ('voice_opening', 'voice_travel', 'voice_interior', 'voice_battle', 'voice_rain')


def load_copy(tmp, name):
    target = tmp / 'tools' / 'music' / (name + '.py')
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / 'tools' / 'music' / target.name, target)
    spec = importlib.util.spec_from_file_location(name, target)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class FakeWebSocket:
    def __init__(self, payload):
        self.frames = [
            {'event': 'connected_success'},
            {'event': 'task_started'},
            {'event': 'task_continued', 'data': {'audio': payload[:-4].hex()}},
            {'event': 'task_continued', 'data': {'audio': payload[-4:].hex()}, 'is_final': True},
        ]
        self.sent = []
        self.closed = False

    def recv(self):
        assert self.frames, 'extra recv'
        return json.dumps(self.frames.pop(0))

    def send(self, message):
        assert len(self.frames) == (3, 2, 0)[len(self.sent)], 'unexpected send/recv order'
        self.sent.append(json.loads(message))

    def close(self):
        self.closed = True


def rejected(main, argv, reason=None):
    err = io.StringIO()
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
        try:
            main(argv)
        except SystemExit as exc:
            assert exc.code != 0
            if reason:
                assert reason in err.getvalue() + str(exc), err.getvalue()
        else:
            raise AssertionError('unexpected acceptance: ' + repr(argv))


def voice_span(page, key):
    start = page.index(b'var GAME_VOICES={')
    end = page.index(b'};', start)
    pos = page.index(key.encode() + b":'", start, end) + len(key) + 2
    return pos, page.index(b"'", pos, end)


def check_packed(before, after, key, expected_duration):
    a, b = voice_span(before, key)
    c, d = voice_span(after, key)
    assert before[a:b] != after[c:d]
    assert a == c and before[:a] == after[:c] and before[b:] == after[d:], 'changed bytes outside selected voice'
    raw = base64.b64decode(after[c:d], validate=True)
    with sf.SoundFile(io.BytesIO(raw)) as encoded:
        assert (encoded.format, encoded.subtype, encoded.channels, encoded.samplerate) == ('OGG', 'VORBIS', 1, 22050)
        x = encoded.read()
    assert abs(len(x) / 22050 - expected_duration) < .04
    assert .04 < np.sqrt(np.mean(x*x)) < .06 and np.max(abs(x)) < 1
    return len(before) - (b - a)


with tempfile.TemporaryDirectory(prefix='voice-pack-') as folder:
    tmp = Path(folder).resolve()
    voice = load_copy(tmp, 'minimax_voice')
    pack = load_copy(tmp, 'pack_score')
    import numpy as np
    import soundfile as sf
    assert tuple(voice.TRACKS) == keys == pack.VOICE_KEYS
    assert voice.OUTPUT == pack.VOICE_DIR == tmp / 'work' / 'voice' / 'minimax'
    assert pack.GAME == tmp / '江湖轮回录·玄机卷.html'
    # The shipped game no longer includes narration. Keep the offline importer
    # contract test independent of release assets with a legacy fixture.
    page = (root / pack.GAME.name).read_bytes()
    assert b'var GAME_VOICES={' not in page and b'audioCueVoice(' not in page
    fixture = ','.join(k + ":'AA=='" for k in keys)
    before = page.replace(b'var GAME_TUNES={', b'var GAME_VOICES={' + fixture.encode() + b'};\nvar GAME_TUNES={')
    pack.GAME.write_bytes(before)
    assert all(voice_span(before, key) for key in keys)
    assert b'var GAME_TUNES={' in before and b'var MAP_SCORES={' in before

    # No real provider environment is used, even for the full fake generation path.
    def forbidden(*args, **kwargs):
        raise AssertionError('unexpected credential read or WebSocket import')
    voice.os = SimpleNamespace(environ=SimpleNamespace(get=forbidden))
    voice._load_websocket_client = forbidden
    preview = io.StringIO()
    with contextlib.redirect_stdout(preview):
        voice.main([])
    assert all(key in preview.getvalue() for key in keys) and not voice.OUTPUT.exists()
    flags = ['--generate', '--confirm-cost', '--confirm-paid-history']
    pick = ['--tracks', 'voice_travel']
    allow = ['--allow-cost-for', 'voice_travel']
    with contextlib.redirect_stdout(io.StringIO()):
        voice.main(flags[1:] + pick + allow)
    for argv in (flags, flags + pick, flags + pick + allow * 2,
                 flags + pick + allow + ['--allow-cost-for', 'voice_rain'],
                 flags + pick + ['voice_rain'] + allow, flags + pick + ['voice_travel'] + allow,
                 flags + ['--tracks', *keys] + sum((['--allow-cost-for', k] for k in keys), []),
                 [flags[0], flags[1]] + pick + allow, [flags[0], flags[2]] + pick + allow,
                 ['--model', 'other-model'], ['--tracks', 'journey']):
        rejected(voice.main, argv)
    for text in ('', '甲' * (voice.MAX_CHARS + 1), '第一句。第二句！'):
        try:
            voice.validate_text(text)
        except ValueError:
            pass
        else:
            raise AssertionError('invalid sentence accepted')

    # 32 kHz s16le mother tape with 0.25 s silence at either end.
    t = np.arange(32000) / 32000
    tone = np.sin(2 * np.pi * 440 * t) * .35
    pcm = np.pad((tone * 32767).astype('<i2'), 8000).tobytes()
    sockets = []
    def connect(url, **kwargs):
        assert url == 'wss://api.minimax.cn/ws/v1/t2a_v2'
        assert kwargs['header'] == ['Authorization: Bearer test-only']
        ws = FakeWebSocket(pcm)
        sockets.append(ws)
        return ws
    fake = SimpleNamespace(create_connection=connect)
    voice.os = SimpleNamespace(environ={'MINIMAX_API_KEY': 'test-only'})
    voice._load_websocket_client = lambda: fake
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        voice.main(flags + pick + allow + ['--format', 'pcm'])
    assert 'test-only' not in output.getvalue() and len(sockets) == 1
    ws = sockets[0]
    assert ws.closed and not ws.frames
    assert [m['event'] for m in ws.sent] == ['task_start', 'task_continue', 'task_finish']
    assert ws.sent[0]['model'] == 'speech-2.8-hd'
    assert ws.sent[0]['audio_setting'] == {'format': 'pcm', 'sample_rate': 32000, 'channel': 1}
    assert ws.sent[1]['text'] == voice.TRACKS['voice_travel']
    master = pack.VOICE_DIR / 'voice_travel.pcm'
    assert list(voice.OUTPUT.iterdir()) == [master] and master.read_bytes() == pcm
    rejected(voice.main, flags + pick + allow + ['--format', 'pcm'], '不覆盖')
    assert len(sockets) == 1
    assert voice.synthesize(voice.TRACKS['voice_rain'], 'test-only', 'mp3', fake) == pcm
    assert sockets[1].sent[0]['audio_setting']['format'] == 'mp3'
    attempts = []
    def fail_once(*args, **kwargs):
        attempts.append(1)
        raise OSError('offline')
    voice._load_websocket_client = lambda: SimpleNamespace(create_connection=fail_once)
    with contextlib.redirect_stdout(io.StringIO()):
        try:
            voice.main(flags + pick + allow)
        except OSError:
            pass
        else:
            raise AssertionError('offline error ignored')
    assert len(attempts) == 1 and list(voice.OUTPUT.iterdir()) == [master]
    voice._load_websocket_client = forbidden
    voice.os = SimpleNamespace(environ=SimpleNamespace(get=forbidden))
    print('PASS offline protocol, final frame, cost gates, no overwrite, no retry')

    pack.main(['--voices', 'voice_travel'])
    after = pack.GAME.read_bytes()
    same = check_packed(before, after, 'voice_travel', 1.16)
    assert master.read_bytes() == pcm
    print('PASS voice_travel PCM: all', same, 'other HTML bytes unchanged, including four voices and both music tables')
    del before
    rain = pack.VOICE_DIR / 'voice_rain.pcm'
    for bad, reason in [(bytes(64000), 'silent'), (pcm[:1000], 'expected'),
                        (pcm + b'x', 'expected'), (pcm * 11, 'expected')]:
        rain.write_bytes(bad)
        rejected(pack.main, ['--voices', 'voice_rain'], reason)
        assert pack.GAME.read_bytes() == after
    rain.unlink()
    # The rightmost voice is encoded first; a missing earlier key must abort the whole batch.
    rejected(pack.main, ['--voices', 'voice_opening', 'voice_travel'], '缺少')
    rejected(pack.main, ['--voices', 'journey'])
    rejected(pack.main, ['--voices', 'voice_travel', 'voice_travel'])
    rejected(pack.main, ['--voices', 'voice_travel', '--local'])
    assert pack.GAME.read_bytes() == after
    print('PASS invalid, silent, missing and ambiguous batch selection leave temp HTML intact')

    # Exercise the other local decoder where the installed libsndfile includes MP3 encoding.
    if sf.check_format('MP3', 'MPEG_LAYER_III'):
        mp3 = pack.VOICE_DIR / 'voice_travel.mp3'
        sf.write(mp3, np.column_stack([tone, .5 * tone]), 32000, format='MP3')
        rejected(pack.main, ['--voices', 'voice_travel'], '--voice-format')
        assert pack.GAME.read_bytes() == after
        pack.main(['--voices', 'voice_travel', '--voice-format', 'mp3'])
        check_packed(after, pack.GAME.read_bytes(), 'voice_travel', 1)
        print('PASS explicit stereo MP3 -> mono Vorbis and byte isolation')

    # Two selected spans with different lengths must not shift the untouched bytes.
    before = pack.GAME.read_bytes()
    rain.write_bytes(pcm)
    (pack.VOICE_DIR / 'voice_interior.pcm').write_bytes(pcm[8000:-8000])
    pack.main(['--voices', 'voice_rain', 'voice_interior'])
    after = pack.GAME.read_bytes()
    for key in ('voice_rain', 'voice_interior'):
        a, b = voice_span(before, key)
        c, d = voice_span(after, key)
        assert before[a:b] != after[c:d]
        before, after = before[:a] + before[b:], after[:c] + after[d:]
    assert before == after
    print('PASS two selected voices replaced; all other bytes unchanged')
`;

execFileSync(process.env.PYTHON || 'python', ['-I', '-B', '-X', 'utf8', '-c', harness, root], {stdio: 'inherit'});

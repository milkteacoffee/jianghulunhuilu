"""江湖轮回录本地服务。首次在终端运行 app.py init-admin，随后运行 app.py。"""

import argparse
import base64
import getpass
import hashlib
import io
import json
import re
import secrets
import sqlite3
import sys
import warnings
from contextlib import closing, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Lock
from time import monotonic, time
from typing import Annotated, Literal
from zipfile import BadZipFile, ZipFile

import uvicorn
from fastapi import FastAPI, HTTPException, Path as PathParam, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from PIL import Image, ImageDraw, ImageFont
from pydantic import BaseModel, ConfigDict, Field, field_validator
from starlette.exceptions import HTTPException as HTTPError


SERVER = Path(__file__).resolve().parent
GAME = SERVER.parent / '江湖轮回录·玄机卷.html'
APK = GAME.with_suffix('.apk')
APK_MIME = 'application/vnd.android.package-archive'
ADMIN = SERVER / 'admin.html'
DEFAULT_DB = SERVER.parent / 'work' / 'service' / 'game.sqlite3'
ANDROID = 'https://appassets.androidplatform.net'
GAME_API = {'/api/' + p for p in ('captcha', 'register', 'login', 'logout', 'me', 'world', 'event')}
CHINA = timezone(timedelta(hours=8))
RowId = Annotated[int, PathParam(ge=1, le=2**63 - 1)]
ContentId = Annotated[int, PathParam(ge=1, le=999_999_999)]
CONTENT_ID_LIMIT = 999_999_999
CAPTCHA_TTL = 120
SESSION_TTL = {'admin': 8 * 3600, 'user': 24 * 3600}
LOOKS = ('wolf', 'hawk', 'ember_tiger', 'snow_crane', 'cloud_beast', 'tomb_snake',
         'jiao_king', 'reed_boar', 'sea_tortoise', 'stone_golem', 'bandit', 'sword_soul',
         'evil_monk', 'blood_guard', 'shadow_ghost')
SLOTS = ('weapon', 'armor', 'accessory', 'crown', 'belt', 'boots')
FAMILIES = ('fist', 'sword', 'saber', 'staff', 'hidden')
RANKS = ('凡', '良', '精', '绝', '神')

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, account TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, digest BLOB NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user','admin')), tester INTEGER NOT NULL DEFAULT 0,
    disabled INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, lastLogin TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_admin ON users(role) WHERE role='admin';
CREATE TABLE IF NOT EXISTS sessions (
    digest BLOB PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL, seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS world (
    id INTEGER PRIMARY KEY CHECK(id=1), maintenance INTEGER NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1,
    xp INTEGER NOT NULL DEFAULT 100, gold INTEGER NOT NULL DEFAULT 100, tower INTEGER NOT NULL DEFAULT 100,
    enemyHp INTEGER NOT NULL DEFAULT 100, enemyAtk INTEGER NOT NULL DEFAULT 100,
    enemyDef INTEGER NOT NULL DEFAULT 100, enemySpeed INTEGER NOT NULL DEFAULT 100,
    study INTEGER NOT NULL DEFAULT 100
);
INSERT OR IGNORE INTO world(id) VALUES(1);
CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL, createdAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS activity (
    day TEXT PRIMARY KEY, starts INTEGER NOT NULL, wins INTEGER NOT NULL, topFloor INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS content (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL,
    payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS content_sequence (
    id INTEGER PRIMARY KEY CHECK(id=1), nextId INTEGER NOT NULL DEFAULT 1
);
INSERT OR IGNORE INTO content_sequence(id,nextId) VALUES(1,1);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, action TEXT NOT NULL, createdAt TEXT NOT NULL);
"""


@contextmanager
def database(path, *, write=False):
    # 每个请求独立连接；写入与权限检查在同一事务内，禁用/维护不会与事件写入交错。
    with closing(sqlite3.connect(path, timeout=10)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
        yield db


def initialize(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with database(path, write=True) as db:
        db.executescript(SCHEMA)
        # 兼容已有数据库：SQLite 的 ALTER TABLE 不能写 IF NOT EXISTS。
        user_columns = {row['name'] for row in db.execute('PRAGMA table_info(users)')}
        if 'tester' not in user_columns:
            db.execute('ALTER TABLE users ADD COLUMN tester INTEGER NOT NULL DEFAULT 0')
        world_columns = {row['name'] for row in db.execute('PRAGMA table_info(world)')}
        for column in ('enemyHp', 'enemyAtk', 'enemyDef', 'enemySpeed', 'study'):
            if column not in world_columns:
                db.execute(f'ALTER TABLE world ADD COLUMN {column} INTEGER NOT NULL DEFAULT 100')
        db.execute('CREATE INDEX IF NOT EXISTS users_tester ON users(tester,role)')
        max_server = db.execute('SELECT coalesce(max(id),0) AS max_id FROM content WHERE id BETWEEN 1 AND ?',
                                (CONTENT_ID_LIMIT,)).fetchone()['max_id']
        sequence = db.execute('SELECT nextId FROM content_sequence WHERE id=1').fetchone()
        if sequence and sequence['nextId'] <= max_server:
            db.execute('UPDATE content_sequence SET nextId=? WHERE id=1', (max_server + 1,))


def timestamp():
    return datetime.now(CHINA).isoformat(timespec='seconds')


def audit(db, action):
    db.execute('INSERT INTO audit(action,createdAt) VALUES(?,?)', (action, timestamp()))


def account_name(value):
    value = value.strip().lower()
    phone = re.fullmatch(r'(?:\+86[ -]?)?(1[3-9][0-9]{9})', value)
    if phone:
        return phone[1]
    local, _, domain = value.partition('@')
    labels = domain.split('.')
    if (len(value) <= 254 and re.fullmatch(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}", local)
            and not local.startswith('.') and not local.endswith('.') and '..' not in local
            and len(labels) >= 2 and re.fullmatch('[a-z]{2,63}', labels[-1])
            and all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', s) for s in labels)):
        return value
    # 站主可选简短登录名；4 位起且须含字母，避免与手机号混淆。
    if re.fullmatch(r'[a-z0-9][a-z0-9_-]{3,31}', value) and re.search('[a-z]', value):
        return value
    raise ValueError('请输入有效的中国大陆手机号、邮箱或 4–32 位登录名')


def password_digest(password, salt):
    if not 8 <= len(password) <= 72 or not password.strip():
        raise ValueError('密码须为 8 至 72 个字符，不能全为空白')
    return hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600_000)


def init_admin(path, *, with_tester=False):
    if not sys.stdin.isatty():
        raise SystemExit('请在本机交互终端设置管理员')
    initialize(path)
    with database(path) as db:
        if db.execute("SELECT 1 FROM users WHERE role='admin'").fetchone():
            raise SystemExit('管理员已设置；如需新增测试账号，请登录后台 → 用户管理。')

    def prompt(label, suggested=''):
        hint = f'（回车使用 {suggested}）' if suggested else ''
        account = account_name(input(f'{label}手机、邮箱或登录名{hint}：').strip() or suggested)
        with warnings.catch_warnings():
            warnings.simplefilter('error', getpass.GetPassWarning)
            password = getpass.getpass(f'{label}密码（8 至 72 个字符）：')
            if password != getpass.getpass('请再次输入密码：'):
                raise SystemExit('两次密码不一致')
        return account, password

    try:
        account, password = prompt('管理员', 'owner@jianghu.test' if with_tester else '')
        accounts = [(account, password, 'admin', 0)]
        if with_tester:
            tester, second = prompt('独立测试账号', 'play@jianghu.test')
            if account == tester or password == second:
                raise SystemExit('请为管理员和测试账号使用不同的登录名和密码；本次未创建账号。')
            accounts.append((tester, second, 'user', 1))
        # 两个角色同时创建，重名或取消时不遗留半套账号。
        with database(path, write=True) as db:
            for name, secret, role, testing in accounts:
                salt = secrets.token_bytes(16)
                db.execute('INSERT INTO users(account,salt,digest,role,tester,createdAt) VALUES(?,?,?,?,?,?)',
                           (name, salt, password_digest(secret, salt), role, testing, timestamp()))
                audit(db, '初始化测试账号' if testing else '初始化管理员')
    except ValueError as exc:
        raise SystemExit(str(exc)) from None
    except sqlite3.IntegrityError:
        raise SystemExit('管理员已设置或账号已被占用，不能提升玩家权限') from None
    except (getpass.GetPassWarning, EOFError, KeyboardInterrupt):
        raise SystemExit('无法安全读取密码，已取消') from None
    print('管理员已设置，请在管理页面登录。')
    if with_tester:
        print('测试账号已设置，请在游戏卷首「账号·公告」登录，切换到「进入联网测试」。')


def render_captcha(code):
    rng = secrets.SystemRandom()
    image = Image.new('RGB', (144, 50), '#f4efdc')
    draw = ImageDraw.Draw(image)
    for _ in range(140):
        draw.point((rng.randrange(144), rng.randrange(50)), fill='#9c977d')
    for index, digit in enumerate(code):
        tile = Image.new('RGBA', (40, 46))
        font = ImageFont.load_default(size=rng.randint(31, 36))
        ImageDraw.Draw(tile).text((20, 23), digit, font=font, anchor='mm', fill='#253e42')
        tile = tile.rotate(rng.randint(-18, 18), resample=Image.Resampling.BICUBIC)
        image.paste(tile, (index * 33 + rng.randint(0, 5), rng.randint(-2, 5)), tile)
    for _ in range(4):
        draw.line((0, rng.randrange(50), 144, rng.randrange(50)), fill='#a18a77')
    buf = io.BytesIO()
    image.save(buf, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


class Guard:
    """单进程内的短期状态；不将验证码或请求地址写入数据库。"""

    def __init__(self):
        self.lock = Lock()
        self.captchas = {}
        self.counts = {}
        self.reset = monotonic() + 60

    def limit(self, group, key, maximum):
        with self.lock:
            now = monotonic()
            if now >= self.reset:
                self.counts.clear()
                self.reset = now + 60
            bucket = (group, key)
            if self.counts.get(bucket, 0) >= maximum:
                raise HTTPException(429, '操作过于频繁，请稍后再试')
            self.counts[bucket] = self.counts.get(bucket, 0) + 1

    def issue(self):
        key = secrets.token_urlsafe(18)
        code = ''.join(secrets.choice('0123456789') for _ in range(4))
        with self.lock:
            now = monotonic()
            while self.captchas:
                oldest = next(iter(self.captchas))
                if self.captchas[oldest][0] > now:
                    break
                del self.captchas[oldest]
            if len(self.captchas) >= 2048:
                raise HTTPException(429, '验证码请求过多，请稍后再试')
            self.captchas[key] = (now + CAPTCHA_TTL, code)
        return {'id': key, 'image': render_captcha(code)}

    def consume(self, key, answer):
        with self.lock:
            item = self.captchas.pop(key, None)
        if not item or item[0] <= monotonic() or not answer.isascii() or not secrets.compare_digest(item[1], answer.strip()):
            raise HTTPException(400, '验证码错误或已过期，请重新获取')


class Payload(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class Credentials(Payload):
    account: str
    password: str
    captchaId: str
    captcha: str


class Balance(Payload):
    xp: int = Field(ge=50, le=200)
    gold: int = Field(ge=50, le=200)
    tower: int = Field(ge=75, le=125)
    enemyHp: int = Field(default=100, ge=25, le=300)
    enemyAtk: int = Field(default=100, ge=25, le=300)
    enemyDef: int = Field(default=100, ge=25, le=300)
    enemySpeed: int = Field(default=100, ge=25, le=300)
    # study 的接口字段名保持约定；含义是读书学识。
    study: int = Field(default=100, ge=25, le=300)


class World(Payload):
    maintenance: bool
    message: str = Field(max_length=500)
    balance: Balance


class TesterCredentials(Payload):
    account: str
    password: str


Look = Literal['wolf', 'hawk', 'ember_tiger', 'snow_crane', 'cloud_beast', 'tomb_snake',
               'jiao_king', 'reed_boar', 'sea_tortoise', 'stone_golem', 'bandit', 'sword_soul',
               'evil_monk', 'blood_guard', 'shadow_ghost']
Slot = Literal['weapon', 'armor', 'accessory', 'crown', 'belt', 'boots']
Family = Literal['fist', 'sword', 'saber', 'staff', 'hidden']
Rank = Literal['凡', '良', '精', '绝', '神']


def plain_content_text(value):
    if any(ord(ch) < 32 or ord(ch) == 127 or ch in '<>&' for ch in value):
        raise ValueError('名称和描述不能包含 HTML 或控制字符')
    return value


class ContentCommon(Payload):
    name: str = Field(min_length=1, max_length=20)
    desc: str = Field(default='', max_length=120)
    published: bool
    color: str = Field(pattern=r'^#[0-9a-fA-F]{6}$')

    _plain_name = field_validator('name', 'desc')(plain_content_text)


class CreatureContent(ContentCommon):
    kind: Literal['boss', 'mob']
    look: Look
    node: str = Field(pattern=r'^n(?:[1-9]|[1-4][0-9]|50)$')
    hp: int = Field(ge=1, le=999999)
    atk: int = Field(ge=1, le=9999)
    def_: int = Field(alias='def', ge=0, le=9999)
    spd: int = Field(ge=1, le=9999)
    exp: int = Field(ge=0, le=99999)
    gold: int = Field(ge=0, le=99999)
    realm: int = Field(ge=0, le=9)
    poise: int = Field(ge=1, le=9999)
    drop: int = Field(ge=0, le=2**63 - 1)
    chance: int = Field(ge=0, le=100)


class EquipmentContent(ContentCommon):
    kind: Literal['artifact', 'gear']
    slot: Slot
    family: Family
    rank: Rank
    setTier: int = Field(ge=0, le=9)
    atk: int = Field(ge=0, le=9999)
    def_: int = Field(alias='def', ge=0, le=9999)
    maxHp: int = Field(ge=0, le=9999)
    maxMp: int = Field(ge=0, le=9999)
    spd: int = Field(ge=0, le=9999)
    crit: int = Field(ge=0, le=9999)
    hit: int = Field(default=0, ge=0, le=9999)
    dodge: int = Field(default=0, ge=0, le=40)
    price: int = Field(ge=0, le=99999)


class CreatureUpdate(CreatureContent):
    id: int | None = Field(default=None, ge=1, le=CONTENT_ID_LIMIT)


class EquipmentUpdate(EquipmentContent):
    id: int | None = Field(default=None, ge=1, le=CONTENT_ID_LIMIT)


ContentCreate = Annotated[CreatureContent | EquipmentContent, Field(discriminator='kind')]
ContentUpdate = Annotated[CreatureUpdate | EquipmentUpdate, Field(discriminator='kind')]


class Event(Payload):
    type: Literal['start', 'win', 'floor']
    mode: Literal['open', 'iron']
    floor: int | None = Field(default=None, ge=1, le=100)


class UserStatus(Payload):
    disabled: bool


class Notice(Payload):
    title: str = Field(min_length=1, max_length=100)
    body: str = Field(min_length=1, max_length=2000)


def check_world(db):
    world = db.execute('SELECT maintenance,message FROM world').fetchone()
    if world['maintenance']:
        raise HTTPException(503, world['message'] or '江湖维护中，请稍后再试')


def public_user(row):
    result = {key: row[key] for key in ('id', 'account', 'role')}
    # 仅向测试账号暴露兼容性字段；普通账号保持原有响应形状。
    if row['role'] == 'user' and bool(row['tester']):
        result['tester'] = True
    return result


def content_from_row(row):
    payload = json.loads(row['payload'])
    result = {'id': row['id']}
    result.update(payload)
    result['id'] = row['id']
    return result


def all_content(db, *, published=None):
    rows = db.execute('SELECT id,payload FROM content ORDER BY id ASC').fetchall()
    result = [content_from_row(row) for row in rows]
    if published is not None:
        result = [item for item in result if item.get('published') is published]
    return result


def content_payload(data):
    payload = data.model_dump(by_alias=True, exclude_none=False)
    payload.pop('id', None)
    return payload


def validate_content_relations(db, candidate_id=None, candidate=None, *, deleting=None):
    """校验所有怪物掉落关系，确保不能留下悬空或未上架引用。"""
    entries = {row['id']: json.loads(row['payload'])
               for row in db.execute('SELECT id,payload FROM content') if row['id'] != deleting}
    if candidate_id is not None and candidate is not None:
        entries[candidate_id] = candidate
    for item_id, item in entries.items():
        if item.get('kind') not in ('boss', 'mob'):
            continue
        drop = item.get('drop', 0)
        if not isinstance(drop, int) or isinstance(drop, bool) or drop == 0:
            continue
        target = entries.get(drop)
        if not target or target.get('kind') not in ('artifact', 'gear'):
            raise HTTPException(400, f'怪物 #{item_id} 的掉落装备不存在')
        if item.get('published') and not target.get('published'):
            raise HTTPException(400, f'已上架怪 #{item_id} 只能引用已上架装备')


def token_digest(token):
    return hashlib.sha256(token.encode()).digest()


def session(db, request, role=None, *, logout=False):
    scheme, _, token = request.headers.get('authorization', '').partition(' ')
    if scheme.lower() != 'bearer' or not re.fullmatch(r'[A-Za-z0-9_-]{43}', token):
        raise HTTPException(401, '请先登录')
    digest, now = token_digest(token), int(time())
    user = db.execute('''SELECT u.id,u.account,u.role,u.tester FROM sessions s JOIN users u ON u.id=s.user_id
                         WHERE s.digest=? AND s.expires>? AND u.disabled=0''', (digest, now)).fetchone()
    if not user:
        raise HTTPException(401, '登录已失效，请重新登录')
    if (role and role != user['role']) or (user['role'] == 'admin' and request.headers.get('origin') == ANDROID):
        raise HTTPException(403, '当前账号无此权限')
    if logout:
        db.execute('DELETE FROM sessions WHERE digest=?', (digest,))
    else:
        if user['role'] == 'user':
            check_world(db)
        db.execute('UPDATE sessions SET seen=? WHERE digest=?', (now, digest))
    return public_user(user)


def dashboard(db):
    today = datetime.now(CHINA).date()
    days = [(today - timedelta(days=i)).isoformat() for i in reversed(range(7))]
    registrations = dict(db.execute('''SELECT substr(createdAt,1,10),count(*) FROM users
                                      WHERE role='user' AND tester=0 AND createdAt>=? GROUP BY 1''', (days[0],)))
    activity = {r['day']: r for r in db.execute('SELECT * FROM activity WHERE day>=?', (days[0],))}
    series = [{'date': day, 'registrations': registrations.get(day, 0),
               'starts': activity[day]['starts'] if day in activity else 0,
               'wins': activity[day]['wins'] if day in activity else 0} for day in days]
    now = int(time())
    active = db.execute('''SELECT count(DISTINCT u.id) FROM users u JOIN sessions s ON s.user_id=u.id
                           WHERE u.role='user' AND u.tester=0 AND u.disabled=0 AND s.expires>? AND s.seen>?''',
                        (now, now - 1800)).fetchone()[0]
    totals = db.execute('''SELECT coalesce(sum(starts),0) starts,coalesce(sum(wins),0) wins,
                           coalesce(max(topFloor),0) topFloor FROM activity''').fetchone()
    return {'users': db.execute("SELECT count(*) FROM users WHERE role='user' AND tester=0").fetchone()[0],
            'today': series[-1]['registrations'], 'active': active, **dict(totals), 'series': series,
            'audit': [dict(r) for r in db.execute('SELECT action,createdAt FROM audit ORDER BY id DESC LIMIT 20')]}


def error(status, text):
    return JSONResponse({'error': text}, status_code=status)


def create_app(db_path=DEFAULT_DB):
    path = Path(db_path)
    initialize(path)
    guard = Guard()
    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, redirect_slashes=False)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request, exc):
        return error(400, '请求参数格式或取值不正确')

    @app.exception_handler(HTTPError)
    async def http_error(request, exc):
        text = {'Not Found': '未找到请求的资源', 'Method Not Allowed': '不支持的请求方法',
                'There was an error parsing the body': '请求内容不正确'}.get(exc.detail, exc.detail)
        return error(exc.status_code, text)

    @app.exception_handler(Exception)
    async def server_error(request, exc):
        return error(500, '服务暂不可用，请稍后再试')

    @app.exception_handler(sqlite3.Error)
    async def database_error(request, exc):
        return error(503, '数据服务暂不可用，请稍后再试')

    @app.middleware('http')
    async def protect(request: Request, call_next):
        origin = request.headers.get('origin')
        android = origin == ANDROID and request.url.path in GAME_API
        if origin is not None and origin != f'{request.url.scheme}://{request.url.netloc}' and not android:
            return error(403, '不允许此来源访问')
        if request.method == 'OPTIONS' and origin:
            result = Response(status_code=204)
            if android:
                result.headers['Access-Control-Allow-Methods'] = 'GET, POST'
                result.headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
        elif request.method in ('POST', 'PUT'):
            content_type = request.headers.get('content-type', '').partition(';')[0].strip().lower()
            length = request.headers.get('content-length', '0')
            if content_type != 'application/json':
                result = error(415, '仅接受 JSON 请求')
            elif not length.isdecimal() or len(length) > 8 or int(length) > 32768:
                result = error(413, '请求内容过长')
            else:
                result = await call_next(request)
        else:
            result = await call_next(request)
        if android:
            result.headers['Access-Control-Allow-Origin'] = ANDROID
        result.headers['Vary'] = 'Origin'
        result.headers['Cache-Control'] = 'no-store'
        result.headers['X-Content-Type-Options'] = 'nosniff'
        result.headers['X-Frame-Options'] = 'DENY'
        return result

    # 官网目录与本地根目录共用单文件，保留原始字节及断点续传，不挂载项目目录。
    @app.api_route('/', methods=['GET', 'HEAD'])
    @app.api_route('/index.html', methods=['GET', 'HEAD'])
    @app.api_route('/jianghu/', methods=['GET', 'HEAD'])
    @app.api_route('/jianghu/index.html', methods=['GET', 'HEAD'])
    def game():
        return FileResponse(GAME, media_type='text/html')

    @app.api_route('/' + APK.name, methods=['GET', 'HEAD'])
    @app.api_route('/jianghu/' + APK.name, methods=['GET', 'HEAD'])
    def download_apk():
        # HEAD 与下载使用同一判定。只核对本项目的包结构，不解压资源；签名由构建流程验证。
        try:
            with ZipFile(APK) as archive:
                for entry in ('AndroidManifest.xml', 'classes.dex', 'assets/index.html'):
                    if not archive.getinfo(entry).file_size:
                        raise BadZipFile('empty entry')
        except (OSError, BadZipFile, KeyError):
            return Response('安卓安装包暂未上架或正在更新，请稍后再试。你可以返回游戏继续浏览。',
                            status_code=404, media_type='text/plain')
        return FileResponse(APK, media_type=APK_MIME, filename=APK.name)

    @app.get('/admin')
    def admin():
        if not ADMIN.is_file():
            raise HTTPException(404)
        return FileResponse(ADMIN, media_type='text/html')

    @app.get('/api/captcha')
    def captcha(request: Request):
        guard.limit('captcha', request.client.host, 40)
        return guard.issue()

    def issue_session(db, user, *, audit_login=False):
        token, now = secrets.token_urlsafe(32), int(time())
        db.execute('UPDATE users SET lastLogin=? WHERE id=?', (timestamp(), user['id']))
        db.execute('DELETE FROM sessions WHERE expires<=?', (now,))
        db.execute('INSERT INTO sessions VALUES(?,?,?,?)',
                   (token_digest(token), user['id'], now + SESSION_TTL[user['role']], now))
        if audit_login:
            audit(db, '管理员登录')
        result = {'token': token, 'user': public_user(user)}
        if user['role'] == 'user' and bool(user['tester']):
            result['content'] = all_content(db)
        return result

    @app.post('/api/register')
    @app.post('/api/login')
    @app.post('/api/admin/login')
    def authenticate(request: Request, data: Credentials):
        register = request.url.path == '/api/register'
        role = 'admin' if request.url.path == '/api/admin/login' else 'user'
        guard.limit('auth', request.client.host, 20)
        guard.consume(data.captchaId, data.captcha)
        try:
            account = account_name(data.account)
            guard.limit('account', account, 8)
            with database(path) as db:
                if role == 'user':
                    check_world(db)
                row = db.execute('SELECT * FROM users WHERE account=? AND role=?', (account, role)).fetchone()
            salt = row['salt'] if row and not register else secrets.token_bytes(16)
            digest = password_digest(data.password, salt)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from None
        if not register and (not row or not secrets.compare_digest(digest, row['digest'])):
            raise HTTPException(401, '账号或密码错误')
        with database(path, write=True) as db:
            if role == 'user':
                check_world(db)
            if register:
                try:
                    db.execute("INSERT INTO users(account,salt,digest,role,createdAt) VALUES(?,?,?,'user',?)",
                               (account, salt, digest, timestamp()))
                except sqlite3.IntegrityError:
                    raise HTTPException(409, '该账号已被使用') from None
            user = db.execute('SELECT * FROM users WHERE account=? AND role=?', (account, role)).fetchone()
            if user['disabled']:
                raise HTTPException(403, '账号已被禁用')
            return issue_session(db, user, audit_login=role == 'admin')

    @app.post('/api/admin/testers')
    def create_tester(request: Request, data: TesterCredentials):
        guard.limit('tester', request.client.host, 20)
        try:
            account = account_name(data.account)
            # 复用密码校验，但不以明文写入数据库。
            salt = secrets.token_bytes(16)
            digest = password_digest(data.password, salt)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from None
        with management(request) as db:
            try:
                db.execute("""INSERT INTO users(account,salt,digest,role,tester,createdAt)
                             VALUES(?,?,?,'user',1,?)""", (account, salt, digest, timestamp()))
            except sqlite3.IntegrityError:
                raise HTTPException(409, '该账号已被使用') from None
            tester = db.execute('SELECT * FROM users WHERE id=last_insert_rowid()').fetchone()
            audit(db, f'创建测试账号 #{tester["id"]}')
            return {'ok': True, 'user': public_user(tester)}

    @app.post('/api/logout')
    def logout(request: Request, data: Payload):
        with database(path, write=True) as db:
            user = session(db, request, logout=True)
            if user['role'] == 'admin':
                audit(db, '管理员退出')
        return {'ok': True}

    @app.get('/api/me')
    def me(request: Request):
        with database(path, write=True) as db:
            user = session(db, request)
            result = {'user': user}
            if user.get('tester'):
                result['content'] = all_content(db)
            return result

    @app.get('/api/world')
    def world():
        with database(path) as db:
            row = db.execute('SELECT * FROM world').fetchone()
            return {'maintenance': bool(row['maintenance']), 'message': row['message'], 'revision': row['revision'],
                    'balance': {k: row[k] for k in ('xp', 'gold', 'tower', 'enemyHp', 'enemyAtk', 'enemyDef', 'enemySpeed', 'study')},
                    'content': all_content(db, published=True),
                    'notices': [dict(r) for r in db.execute('SELECT * FROM notices ORDER BY id DESC')]}

    @app.post('/api/event')
    def event(request: Request, data: Event):
        with database(path, write=True) as db:
            user = session(db, request, 'user')
            guard.limit('event', user['id'], 180)
            if data.type == 'floor':
                if data.mode != 'open' or data.floor is None:
                    raise HTTPException(400, '千机塔层数仅用于半开放江湖，范围为 1 到 100')
            elif 'floor' in data.model_fields_set:
                raise HTTPException(400, '只有登塔事件可以提交层数')
            # 测试账号可走同一事件格式，但不计入运营统计，也不落 activity。
            if not user.get('tester'):
                db.execute('''INSERT INTO activity VALUES(?,?,?,?) ON CONFLICT(day) DO UPDATE SET
                              starts=starts+excluded.starts, wins=wins+excluded.wins,
                              topFloor=max(topFloor,excluded.topFloor)''',
                           (timestamp()[:10], data.type == 'start', data.type == 'win', data.floor or 0))
        return {'ok': True}

    @contextmanager
    def management(request):
        with database(path, write=True) as db:
            session(db, request, 'admin')
            yield db

    @app.get('/api/admin/dashboard')
    def overview(request: Request):
        with management(request) as db:
            return dashboard(db)

    @app.get('/api/admin/users')
    def users(request: Request, q: str = Query('', max_length=254), page: int = Query(1, ge=1, le=10**9)):
        query = q.strip().lower().removeprefix('+86').strip()
        where = " FROM users WHERE role='user' AND instr(account,?)>0"
        with management(request) as db:
            total = db.execute('SELECT count(*)' + where, (query,)).fetchone()[0]
            rows = db.execute('SELECT id,account,tester,disabled,createdAt,lastLogin' + where + ' ORDER BY id DESC LIMIT 10 OFFSET ?',
                              (query, (page - 1) * 10))
            result = []
            for row in rows:
                item = {key: row[key] for key in ('id', 'account', 'createdAt', 'lastLogin')}
                item['disabled'] = bool(row['disabled'])
                if bool(row['tester']):
                    item['tester'] = True
                result.append(item)
            return {'total': total, 'page': page, 'users': result}

    @app.post('/api/admin/users/{user_id}')
    def set_status(request: Request, user_id: RowId, data: UserStatus):
        with management(request) as db:
            changed = db.execute("UPDATE users SET disabled=? WHERE id=? AND role='user'", (data.disabled, user_id))
            if not changed.rowcount:
                raise HTTPException(404, '玩家不存在')
            if data.disabled:
                db.execute('DELETE FROM sessions WHERE user_id=?', (user_id,))
            audit(db, ('禁用' if data.disabled else '启用') + f'玩家 #{user_id}')
        return {'ok': True}

    @app.put('/api/admin/world')
    def update_world(request: Request, data: World):
        b = data.balance
        with management(request) as db:
            current = db.execute('SELECT * FROM world WHERE id=1').fetchone()
            values = {key: (getattr(b, key) if key in b.model_fields_set else current[key])
                      for key in ('xp', 'gold', 'tower', 'enemyHp', 'enemyAtk', 'enemyDef', 'enemySpeed', 'study')}
            db.execute('''UPDATE world SET maintenance=?,message=?,xp=?,gold=?,tower=?,enemyHp=?,enemyAtk=?,
                          enemyDef=?,enemySpeed=?,study=?,revision=revision+1 WHERE id=1''',
                       (data.maintenance, data.message.strip(), *(values[key] for key in
                        ('xp', 'gold', 'tower', 'enemyHp', 'enemyAtk', 'enemyDef', 'enemySpeed', 'study'))))
            audit(db, '更新世界设置（' + ('维护中' if data.maintenance else '已开放') + '）')
        return {'ok': True}

    def next_content_id(db):
        row = db.execute('SELECT nextId FROM content_sequence WHERE id=1').fetchone()
        content_id = int(row['nextId'])
        if content_id > CONTENT_ID_LIMIT:
            raise HTTPException(409, '服务端内容 ID 已用尽')
        db.execute('UPDATE content_sequence SET nextId=nextId+1 WHERE id=1')
        return content_id

    @app.get('/api/admin/content')
    def admin_content(request: Request):
        with management(request) as db:
            return {'content': all_content(db)}

    @app.post('/api/admin/content')
    def create_content(request: Request, data: ContentCreate):
        with management(request) as db:
            content_id = next_content_id(db)
            payload = content_payload(data)
            validate_content_relations(db, content_id, payload)
            db.execute('INSERT INTO content(id,kind,payload) VALUES(?,?,?)',
                       (content_id, payload['kind'], json.dumps(payload, ensure_ascii=False, separators=(',', ':'))))
            db.execute('UPDATE world SET revision=revision+1')
            audit(db, f'创建内容 #{content_id}')
        return {'ok': True, 'id': content_id}

    @app.put('/api/admin/content/{content_id}')
    def replace_content(request: Request, content_id: ContentId, data: ContentUpdate):
        with management(request) as db:
            row = db.execute('SELECT id,kind,payload FROM content WHERE id=?', (content_id,)).fetchone()
            if not row:
                raise HTTPException(404, '内容不存在')
            payload = content_payload(data)
            if data.id is not None and data.id != content_id:
                raise HTTPException(400, '内容 id 与路径不一致')
            old = json.loads(row['payload'])
            if payload['kind'] != old.get('kind'):
                raise HTTPException(400, '内容 kind 不可修改')
            if payload['kind'] in ('gear', 'artifact') and payload['slot'] != old.get('slot'):
                raise HTTPException(400, '装备 slot 不可修改')
            validate_content_relations(db, content_id, payload)
            db.execute('UPDATE content SET kind=?,payload=? WHERE id=?',
                       (payload['kind'], json.dumps(payload, ensure_ascii=False, separators=(',', ':')), content_id))
            db.execute('UPDATE world SET revision=revision+1')
            audit(db, f'修改内容 #{content_id}')
        return {'ok': True, 'id': content_id}

    @app.delete('/api/admin/content/{content_id}')
    def remove_content(request: Request, content_id: ContentId):
        with management(request) as db:
            row = db.execute('SELECT id,kind FROM content WHERE id=?', (content_id,)).fetchone()
            if not row:
                raise HTTPException(404, '内容不存在')
            refs = []
            if row['kind'] in ('gear', 'artifact'):
                for item in db.execute('SELECT id,payload FROM content'):
                    payload = json.loads(item['payload'])
                    if payload.get('kind') in ('boss', 'mob') and payload.get('drop') == content_id:
                        refs.append(item['id'])
            if refs:
                raise HTTPException(409, '装备或神器仍被怪物引用')
            db.execute('DELETE FROM content WHERE id=?', (content_id,))
            db.execute('UPDATE world SET revision=revision+1')
            audit(db, f'删除内容 #{content_id}')
        return {'ok': True, 'id': content_id}

    @app.post('/api/admin/notices')
    def publish(request: Request, data: Notice):
        with management(request) as db:
            if not data.title.strip() or not data.body.strip():
                raise HTTPException(400, '标题和内容不能为空')
            notice_id = db.execute('INSERT INTO notices(title,body,createdAt) VALUES(?,?,?)',
                                   (data.title.strip(), data.body.strip(), timestamp())).lastrowid
            db.execute('UPDATE world SET revision=revision+1')
            audit(db, f'发布公告 #{notice_id}')
        return {'ok': True, 'id': notice_id}

    @app.delete('/api/admin/notices/{notice_id}')
    def delete(request: Request, notice_id: RowId):
        with management(request) as db:
            if not db.execute('DELETE FROM notices WHERE id=?', (notice_id,)).rowcount:
                raise HTTPException(404, '公告不存在')
            db.execute('UPDATE world SET revision=revision+1')
            audit(db, f'删除公告 #{notice_id}')
        return {'ok': True}

    return app


def main():
    parser = argparse.ArgumentParser(description='江湖轮回录本地服务')
    parser.add_argument('command', nargs='?', choices=['init-admin', 'init-accounts'])
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8138)
    parser.add_argument('--db', type=Path, default=DEFAULT_DB)
    args = parser.parse_args()
    if args.command:
        init_admin(args.db, with_tester=args.command == 'init-accounts')
        return
    app = create_app(args.db)
    with database(args.db) as db:
        if not db.execute("SELECT 1 FROM users WHERE role='admin'").fetchone():
            print('未设置管理员。请在本机终端使用相同数据库运行 app.py init-admin。')
    uvicorn.run(app, host=args.host, port=args.port, access_log=False, proxy_headers=False)


if __name__ == '__main__':
    main()

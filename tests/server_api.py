"""python -I -X utf8 tests/server_api.py — 只访问进程内 ASGI 和临时 SQLite。"""

import base64
import importlib.util
import io
import secrets
import sys
import unittest
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import unquote
from zipfile import ZipFile

from fastapi.testclient import TestClient
from PIL import Image


sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('game_service', ROOT / 'server' / 'app.py')
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)


class APITest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / 'test.sqlite3'
        self.app = api.create_app(self.db)
        self.client = TestClient(self.app)
        self.addCleanup(self.client.close)
        self.password = secrets.token_urlsafe(18)
        self.account = 'player@example.test'
        self.owner = 'owner@example.test'

    def request(self, method, endpoint, token=None, body=None, expect=200, headers=None):
        headers = dict(headers or {})
        if token:
            headers['Authorization'] = 'Bearer ' + token
        r = self.client.request(method, '/api/' + endpoint, json=body, headers=headers)
        self.assertEqual(r.status_code, expect, endpoint)
        result = r.json()
        if expect >= 400:
            self.assertEqual(set(result), {'error'})
            self.assertRegex(result['error'], r'[\u4e00-\u9fff]')
        return result

    def init(self, account):
        with patch.object(sys.stdin, 'isatty', return_value=True), patch('builtins.input', return_value=account), \
                patch.object(api.getpass, 'getpass', return_value=self.password), patch('builtins.print'):
            api.init_admin(self.db)

    def credentials(self, account=None, password=None):
        # 仅测试中截取交给 PIL 绘制的数字；服务端没有调试接口或万能验证码。
        with patch.object(api, 'render_captcha', wraps=api.render_captcha) as render:
            captcha = self.request('GET', 'captcha')
        self.assertEqual(set(captcha), {'id', 'image'})
        self.assertTrue(captcha['image'].startswith('data:image/png;base64,'))
        with Image.open(io.BytesIO(base64.b64decode(captcha['image'].split(',')[1]))) as image:
            self.assertEqual(image.format, 'PNG')
            image.verify()
        return {'account': account or self.account, 'password': password or self.password,
                'captchaId': captcha['id'], 'captcha': render.call_args.args[0]}

    def login(self, endpoint='register', account=None, expect=200, password=None):
        return self.request('POST', endpoint, body=self.credentials(account, password), expect=expect)

    def admin(self):
        self.init(self.owner)
        result = self.login('admin/login', self.owner)
        self.assertEqual(result['user']['role'], 'admin')
        return result

    def test_setup_owner_and_tester(self):
        other = secrets.token_urlsafe(18)

        def setup(answers):
            with patch.object(sys.stdin, 'isatty', return_value=True), patch('builtins.input', return_value=''), \
                    patch.object(api.getpass, 'getpass', side_effect=answers), patch('builtins.print'):
                api.init_admin(self.db, with_tester=True)

        for answers in ([self.password] * 4, [self.password, self.password, other, ''],
                        [self.password, self.password, 'short', 'short']):
            with self.assertRaises(SystemExit):
                setup(answers)
            with api.database(self.db) as db:
                self.assertEqual(db.execute('SELECT COUNT(*) FROM users').fetchone()[0], 0)
        setup([self.password, self.password, other, other])
        with self.assertRaises(SystemExit):
            setup([])
        owner = self.login('admin/login', 'owner@jianghu.test')
        tester = self.login('login', 'play@jianghu.test', password=other)
        self.assertEqual(owner['user']['role'], 'admin')
        self.assertEqual(tester['user']['role'], 'user')
        self.assertIs(tester['user']['tester'], True)
        self.request('GET', 'admin/dashboard', tester['token'], expect=403)

    def test_game_pages_and_apk_download(self):
        game = ROOT / '江湖轮回录·玄机卷.html'
        apk = game.with_suffix('.apk')
        self.assertEqual(api.APK, apk)
        for page in ('/', '/index.html', '/jianghu/', '/jianghu/index.html'):
            with self.subTest(page=page):
                result = self.client.head(page)
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.headers['content-type'].split(';')[0], 'text/html')
                self.assertEqual(int(result.headers['content-length']), game.stat().st_size)
                result = self.client.get(page, headers={'Range': 'bytes=0-127'})
                self.assertEqual(result.status_code, 206)
                with game.open('rb') as f:
                    self.assertEqual(result.content, f.read(128))
        # 真实构建只读首段；无包部署也可通过下方临时包测试完整下载。
        if apk.is_file():
            for base in ('/', '/jianghu/'):
                with self.subTest(base=base):
                    url = base + apk.name
                    probe = self.client.head(url)
                    self.assertEqual(probe.status_code, 200)
                    self.assertEqual(probe.content, b'')
                    self.assertEqual(probe.headers['content-type'], 'application/vnd.android.package-archive')
                    self.assertEqual(int(probe.headers['content-length']), apk.stat().st_size)
                    result = self.client.get(url, headers={'Range': 'bytes=0-127'})
                    self.assertEqual(result.status_code, 206)
                    self.assertEqual(result.headers['content-range'], f'bytes 0-127/{apk.stat().st_size}')
                    with apk.open('rb') as f:
                        self.assertEqual(result.content, f.read(128))

    def test_apk_availability_and_replacement(self):
        url = '/jianghu/江湖轮回录·玄机卷.apk'
        package = self.db.parent / api.APK.name
        with patch.object(api, 'APK', package):
            for case in ('missing', 'empty', 'invalid', 'incomplete'):
                with self.subTest(case=case):
                    if case == 'empty':
                        package.write_bytes(b'')
                    elif case == 'invalid':
                        package.write_bytes(b'not a package')
                    elif case == 'incomplete':
                        with ZipFile(package, 'w') as z:
                            z.writestr('AndroidManifest.xml', b'manifest')
                    probe = self.client.head(url)
                    self.assertEqual(probe.status_code, 404)
                    self.assertEqual(probe.content, b'')
                    result = self.client.get(url)
                    self.assertEqual(result.status_code, 404)
                    self.assertIn('安卓安装包', result.text)
                    self.assertNotIn('content-disposition', result.headers)
                    self.assertEqual(result.headers['cache-control'], 'no-store')
                    self.assertEqual(self.client.head('/jianghu/').status_code, 200)
            with ZipFile(package, 'w') as z:
                for name in ('AndroidManifest.xml', 'classes.dex', 'assets/index.html'):
                    z.writestr(name, b'test')
            self.assertEqual(self.client.head(url).status_code, 200)
            result = self.client.get(url)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.content, package.read_bytes())
            self.assertEqual(result.headers['content-type'], 'application/vnd.android.package-archive')
            self.assertEqual(unquote(result.headers['content-disposition']), "attachment; filename*=utf-8''" + package.name)
            self.assertEqual(result.headers['x-content-type-options'], 'nosniff')
            self.assertEqual(result.headers['cache-control'], 'no-store')
            self.assertEqual(self.client.get(url, headers={'Origin': api.ANDROID}).status_code, 403)
            self.assertEqual(self.client.get('/jianghu/other.apk').status_code, 404)
            self.assertEqual(self.client.get('/jianghu/server/app.py').status_code, 404)
            package.unlink()
            self.assertEqual(self.client.get(url).status_code, 404)

    def test_files_json_and_origins(self):
        self.assertEqual(api.ADMIN, ROOT / 'server' / 'admin.html')
        with patch.object(api, 'ADMIN', self.db.parent / 'test-admin.html'):
            api.ADMIN.write_bytes(b'<!doctype html><title>test</title>')
            self.assertEqual(self.client.get('/admin').content, api.ADMIN.read_bytes())
        for path in ('/server/app.py', '/work/service/game.sqlite3', '/docs', '/openapi.json', '/api/admin/init'):
            self.assertEqual(self.client.get(path).status_code, 404)
        for method, url in [('POST', '/api/logout'), ('PUT', '/api/admin/world')]:
            r = self.client.request(method, url, content='{}', headers={'Content-Type': 'text/plain'})
            self.assertEqual(r.status_code, 415)
            self.assertIn('error', r.json())
        for content in [b'{', b'\xff']:
            r = self.client.post('/api/login', content=content, headers={'Content-Type': 'application/json'})
            self.assertEqual(r.status_code, 400)
            self.assertRegex(r.json()['error'], r'[\u4e00-\u9fff]')
        self.request('POST', 'login', body={'account': 'x' * 33000}, expect=413)
        self.request('GET', 'world', headers={'Origin': 'http://testserver'})
        for origin in ('null', 'https://other.example', api.ANDROID + '.example'):
            self.request('GET', 'world', headers={'Origin': origin}, expect=403)
        mobile = {'Origin': api.ANDROID, 'Access-Control-Request-Method': 'POST',
                  'Access-Control-Request-Headers': 'content-type,authorization'}
        for result in (self.client.options('/api/login', headers=mobile), self.client.get('/api/world', headers=mobile)):
            self.assertTrue(result.is_success)
            self.assertEqual(result.headers['Access-Control-Allow-Origin'], api.ANDROID)
        self.request('GET', 'admin/dashboard', headers=mobile, expect=403)

    def test_captcha_once_expiry_and_limit(self):
        data = self.credentials()
        self.request('POST', 'register', body={**data, 'captcha': '错误'}, expect=400)
        self.request('POST', 'register', body=data, expect=400)
        with patch.object(api, 'CAPTCHA_TTL', -1):
            data = self.credentials()
        self.request('POST', 'register', body=data, expect=400)
        data = self.credentials()
        self.request('POST', 'register', body=data)
        self.request('POST', 'login', body=data, expect=400)
        with patch.object(api, 'render_captcha', return_value=''):
            for _ in range(37):
                self.request('GET', 'captcha')
            self.request('GET', 'captcha', expect=429)

    def test_account_validation_and_credentials(self):
        for account in ['12345678901', '1380013800', 'x@invalid', 'x..y@example.test', 'x@example-.test', 'ab', 'bad name']:
            self.login(account=account, expect=400)
        self.login('login', 'root', expect=401)
        self.login('login', 'site_owner', expect=401)
        for password in ['x' * 7, 'x' * 73, ' ' * 8]:
            self.login(password=password, expect=400)
        first = self.login(account=' Player@EXAMPLE.TEST ')
        second = self.login(account='+86 13800138000')
        self.assertEqual(first['user']['account'], self.account)
        self.assertEqual(second['user']['account'], '13800138000')
        self.login(account='13800138000', expect=409)
        self.login('login', '13800138000', password=secrets.token_urlsafe(12), expect=401)
        again = self.login('login', '13800138000')
        self.assertNotEqual(again['token'], second['token'])
        self.assertEqual(again['user'], second['user'])
        with api.database(self.db) as db:
            rows = db.execute('SELECT salt,digest FROM users').fetchall()
            self.assertNotEqual(rows[0]['salt'], rows[1]['salt'])
            self.assertNotEqual(rows[0]['digest'], rows[1]['digest'])
        stored = self.db.read_bytes()
        self.assertNotIn(self.password.encode(), stored)
        self.assertNotIn(first['token'].encode(), stored)

    def test_admin_local_only_and_roles(self):
        self.request('POST', 'register', body={**self.credentials(), 'role': 'admin'}, expect=400)
        player = self.login()
        self.assertEqual(player['user']['role'], 'user')
        with self.assertRaises(SystemExit):
            self.init(self.account)
        with patch.object(sys.stdin, 'isatty', return_value=False), self.assertRaises(SystemExit):
            api.init_admin(self.db)
        admin = self.admin()
        with self.assertRaises(SystemExit):
            self.init('second@example.test')
        self.login('admin/login', self.account, 401)
        self.login('login', self.owner, 401)
        self.login('register', self.owner, 409)
        self.request('POST', 'admin/login', body={**self.credentials(self.owner), 'captcha': ''}, expect=400)
        self.request('GET', 'admin/dashboard', expect=401)
        self.request('GET', 'admin/users', player['token'], expect=403)
        self.request('POST', 'event', admin['token'], {'type': 'start', 'mode': 'open'}, 403)
        self.request('POST', 'admin/users/' + str(admin['user']['id']), admin['token'], {'disabled': True}, 404)
        self.assertEqual(self.request('GET', 'me', player['token'])['user'], player['user'])
        self.request('POST', 'logout', admin['token'], {})
        self.request('GET', 'admin/dashboard', admin['token'], expect=401)

    def test_statistics_disable_and_expiry(self):
        admin = self.admin()['token']
        player = self.login()
        token = player['token']
        other = self.login('login')['token']
        event = {'type': 'start', 'mode': 'open'}
        self.request('POST', 'event', body=event, expect=401)
        for bad in [{'mode': 'any'}, {'type': 'invalid'}, {'floor': 0}, {'floor': 101}, {'floor': True}, {'id': 1}]:
            self.request('POST', 'event', token, {**event, **bad}, 400)
        self.request('POST', 'event', token, {**event, 'floor': 50}, 400)
        self.request('POST', 'event', token, {'type': 'floor', 'mode': 'iron', 'floor': 30}, 400)
        self.request('POST', 'event', token, {'type': 'floor', 'mode': 'open'}, 400)
        for kind in ('start', 'win'):
            self.request('POST', 'event', token, {'type': kind, 'mode': 'iron'})
        self.request('POST', 'event', token, {'type': 'floor', 'mode': 'open', 'floor': 30})
        result = self.request('GET', 'admin/dashboard', admin)
        self.assertEqual([result[k] for k in ('users', 'today', 'active', 'starts', 'wins', 'topFloor')], [1, 1, 1, 1, 1, 30])
        self.assertEqual(len(result['series']), 7)
        today = datetime.now(api.CHINA).date().isoformat()
        self.assertEqual(result['series'][-1], {'date': today, 'registrations': 1, 'starts': 1, 'wins': 1})
        datetime.fromisoformat(result['audit'][0]['createdAt'])
        url = 'admin/users/' + str(player['user']['id'])
        self.request('POST', url, admin, {'disabled': True})
        self.request('GET', 'me', token, expect=401)
        self.request('POST', 'event', other, event, 401)
        self.assertEqual(self.request('GET', 'admin/dashboard', admin)['active'], 0)
        self.login('login', expect=403)
        self.request('POST', url, admin, {'disabled': False})
        self.request('GET', 'me', token, expect=401)
        with patch.dict(api.SESSION_TTL, user=-1):
            expired = self.login('login')['token']
        self.request('GET', 'me', expired, expect=401)
        fresh = self.login('login')['token']
        self.request('POST', 'logout', fresh, {})
        self.request('GET', 'me', fresh, expect=401)

    def test_world_and_notices(self):
        admin = self.admin()['token']
        player = self.login()['token']
        seed = {'maintenance': False, 'message': '倍率基线',
                'balance': {'xp': 100, 'gold': 100, 'tower': 100, 'enemyHp': 211,
                            'enemyAtk': 212, 'enemyDef': 213, 'enemySpeed': 214, 'study': 215}}
        self.request('PUT', 'admin/world', admin, seed)
        initial = self.request('GET', 'world')
        self.assertEqual(initial['balance'], seed['balance'])
        # 旧客户端只提交原三项时，新增倍率必须保留。
        settings = {'maintenance': True, 'message': '例行维护', 'balance': {'xp': 50, 'gold': 200, 'tower': 125}}
        for bad in [{'xp': 49}, {'gold': 201}, {'tower': 74}, {'tower': 126}, {'gold': 50.1}, {'xp': '100'}]:
            self.request('PUT', 'admin/world', admin, {**settings, 'balance': {**settings['balance'], **bad}}, 400)
        self.request('PUT', 'admin/world', player, settings, 403)
        self.request('PUT', 'admin/world', admin, settings)
        self.assertEqual(self.request('GET', 'me', player, expect=503)['error'], settings['message'])
        self.request('POST', 'event', player, {'type': 'start', 'mode': 'iron'}, 503)
        self.login('register', 'new@example.test', 503)
        self.login('login', expect=503)
        self.request('POST', 'logout', player, {})
        admin = self.login('admin/login', self.owner)['token']
        self.request('GET', 'admin/dashboard', admin)
        notice = {'title': '公告', 'body': '本地测试'}
        notice_id = self.request('POST', 'admin/notices', admin, notice)['id']
        world = self.request('GET', 'world')
        self.assertEqual(world['maintenance'], settings['maintenance'])
        self.assertEqual(world['message'], settings['message'])
        self.assertEqual({k: world['balance'][k] for k in settings['balance']}, settings['balance'])
        self.assertEqual({k: world['balance'][k] for k in ('enemyHp', 'enemyAtk', 'enemyDef', 'enemySpeed', 'study')},
                         {'enemyHp': 211, 'enemyAtk': 212, 'enemyDef': 213, 'enemySpeed': 214, 'study': 215})
        self.assertEqual(world['revision'], initial['revision'] + 2)
        self.assertEqual(world['notices'][0]['id'], notice_id)
        self.assertEqual(world['notices'][0]['body'], notice['body'])
        datetime.fromisoformat(world['notices'][0]['createdAt'])
        self.request('DELETE', f'admin/notices/{notice_id}', admin)
        self.request('PUT', 'admin/world', admin, {**settings, 'maintenance': False})
        self.assertEqual(self.request('GET', 'world')['notices'], [])
        self.login('login')

    def test_player_pages_and_search(self):
        admin = self.admin()['token']
        for i in range(11):
            self.login(account=f'player{i}@example.test')
        first = self.request('GET', 'admin/users', admin)
        second = self.request('GET', 'admin/users?page=2', admin)
        self.assertEqual((first['total'], len(first['users']), second['page'], len(second['users'])), (11, 10, 2, 1))
        user = self.request('GET', 'admin/users?q=PLAYER10', admin)['users'][0]
        self.assertEqual(set(user), {'id', 'account', 'createdAt', 'lastLogin', 'disabled'})
        self.assertIs(user['disabled'], False)
        datetime.fromisoformat(user['lastLogin'])
        self.assertEqual(self.request('GET', 'admin/users?q=owner', admin)['total'], 0)

    def test_tester_accounts_and_content_workshop(self):
        admin = self.admin()['token']
        tester_result = self.request('POST', 'admin/testers', admin,
                                     {'account': 'tester@example.test', 'password': self.password})
        tester_user = tester_result['user']
        self.assertEqual(tester_user['role'], 'user')
        self.assertIs(tester_user['tester'], True)
        self.request('POST', 'admin/testers', admin,
                     {'account': 'tester@example.test', 'password': self.password}, expect=409)
        self.login(account='tester@example.test', expect=409)
        # The tester follows the ordinary captcha login path and receives all workshop content.
        logged = self.login('login', 'tester@example.test')['token']
        self.request('GET', 'admin/content', logged, expect=403)
        self.request('POST', 'event', logged, {'type': 'start', 'mode': 'open'})
        admin_dashboard = self.request('GET', 'admin/dashboard', admin)
        self.assertEqual(admin_dashboard['users'], 0)
        self.assertEqual(admin_dashboard['starts'], 0)
        self.assertEqual(self.request('GET', 'admin/users', admin)['users'][0]['tester'], True)

        gear = {'kind': 'gear', 'name': '青锋', 'desc': '', 'published': False, 'color': '#123abc',
                'slot': 'weapon', 'family': 'sword', 'rank': '良', 'setTier': 1,
                'atk': 12, 'def': 3, 'maxHp': 4, 'maxMp': 5, 'spd': 6, 'crit': 7, 'price': 88}
        gear_id = self.request('POST', 'admin/content', admin, gear)['id']
        self.assertGreaterEqual(gear_id, 1)
        self.assertLess(gear_id, 1_000_000_000)
        monster = {'kind': 'mob', 'name': '山狼', 'desc': '不可含 < 标签', 'published': True, 'color': '#abcdef',
                   'look': 'wolf', 'node': 'n1', 'hp': 10, 'atk': 2, 'def': 0, 'spd': 3,
                   'exp': 4, 'gold': 5, 'realm': 0, 'poise': 1, 'drop': gear_id, 'chance': 50}
        self.request('POST', 'admin/content', admin, monster, expect=400)
        monster['desc'] = '可上架'
        self.request('POST', 'admin/content', admin, monster, expect=400)
        gear['published'] = True
        self.request('PUT', f'admin/content/{gear_id}', admin, {**gear, 'id': gear_id})
        monster_id = self.request('POST', 'admin/content', admin, monster)['id']
        draft = {**monster, 'name': '未上架', 'published': False, 'drop': gear_id}
        draft_id = self.request('POST', 'admin/content', admin, draft)['id']
        all_items = self.request('GET', 'admin/content', admin)['content']
        self.assertEqual([item['id'] for item in all_items], sorted(item['id'] for item in all_items))
        self.assertEqual([item['id'] for item in self.request('GET', 'world')['content']], [gear_id, monster_id])
        tester_all = self.request('GET', 'me', logged)['content']
        self.assertEqual([item['id'] for item in tester_all], [gear_id, monster_id, draft_id])
        self.request('GET', 'world')
        self.assertEqual(self.request('GET', 'me', logged)['user']['tester'], True)
        self.request('PUT', f'admin/content/{monster_id}', admin, {**monster, 'id': monster_id, 'kind': 'gear'}, expect=400)
        self.request('PUT', f'admin/content/{gear_id}', admin, {**gear, 'id': gear_id, 'slot': 'armor'}, expect=400)
        self.request('DELETE', f'admin/content/{gear_id}', admin, expect=409)
        self.request('DELETE', f'admin/content/{draft_id}', admin)
        self.request('DELETE', f'admin/content/{monster_id}', admin)
        self.request('DELETE', f'admin/content/{gear_id}', admin)
        self.assertEqual(self.request('GET', 'admin/content', admin)['content'], [])


if __name__ == '__main__':
    unittest.main(verbosity=2)

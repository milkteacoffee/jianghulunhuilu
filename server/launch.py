"""双击启动：首次设置私有管理员，随后只在本机开放游戏和后台。"""
import runpy
import socket
import webbrowser
from pathlib import Path
from threading import Timer


if __name__ == '__main__':
    service = runpy.run_path(str(Path(__file__).with_name('app.py')))
    address = ('127.0.0.1', 8148)
    with socket.socket() as probe:
        try:
            probe.bind(address)
        except OSError:
            raise SystemExit('端口 8148 已被占用，请先检查是否已经启动后台。')
    path = service['DEFAULT_DB']
    app = service['create_app'](path)
    with service['database'](path) as db:
        ready = db.execute("SELECT 1 FROM users WHERE role='admin'").fetchone()
    if not ready:
        print('第一次使用，请设置自己的管理员账号，密码输入时不会显示。')
        service['init_admin'](path)
    url = 'http://%s:%d/' % address
    print('游戏：' + url + '\n管理：' + url + 'admin\n关闭此窗口即停止服务。')
    Timer(1.0, webbrowser.open, args=(url + 'admin',)).start()
    service['uvicorn'].run(app, host=address[0], port=address[1], access_log=False, proxy_headers=False)

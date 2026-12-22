"""默认仅列出游戏短句，不联网。只有用户明确逐条允许本批费用后才可生成。

母带保存在 work/voice/minimax，PCM 为无头 32 kHz 单声道有符号 16 位小端。
本地导入示例：python -I -X utf8 tools/music/pack_score.py --voices voice_travel
认证只读 MINIMAX_API_KEY，禁止从 ZCode 模型配置、系统配置或聊天记录提取口令。
"""

import argparse
import binascii
import json
import os
from pathlib import Path
import re
import sys


ENDPOINT = "wss://api.minimax.cn/ws/v1/t2a_v2"
MODEL = "speech-2.8-hd"
VOICE_ID = "male-qn-qingse"
MAX_TRACKS = 4
MAX_CHARS = 80
OUTPUT = Path(__file__).resolve().parents[2] / "work" / "voice" / "minimax"

TRACKS = {
    "voice_opening": "江湖路远，愿此行仍有归处。",
    "voice_travel": "前路漫漫，且听风吟。",
    "voice_interior": "进来歇歇脚，茶还热着呢。",
    "voice_battle": "剑出如龙，守我山河。",
    "voice_rain": "雨落江湖，且借一盏灯。",
}


class VoiceProtocolError(RuntimeError):
    """The server response did not match the expected T2A websocket protocol."""


class MissingWebSocketClient(RuntimeError):
    """The optional websocket-client package is not installed."""


def validate_text(text):
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_CHARS:
        raise ValueError(f"每条文本须为 1–{MAX_CHARS} 个字符。")
    # The built-in catalogue is one short sentence per track; keep that limit
    # explicit so future additions cannot silently turn into a multi-sentence job.
    if len(re.findall(r"[。！？!?；;]", text)) > 1:
        raise ValueError("每条曲目最多一句。")


def validate_selection(tracks):
    if not tracks or len(tracks) > MAX_TRACKS:
        raise ValueError(f"一次需选择 1–{MAX_TRACKS} 条。")
    if len(set(tracks)) != len(tracks):
        raise ValueError("不能重复选择曲目。")
    for name in tracks:
        if name not in TRACKS:
            raise ValueError(f"未知曲目：{name}")
        validate_text(TRACKS[name])


def build_parser():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument(
        "--tracks", nargs="+", choices=tuple(TRACKS),
        help="默认预览全部五条；生成时必须显式选择一至四条",
    )
    parser.add_argument(
        "--format", choices=("mp3", "pcm"), default="mp3",
        help="输出格式（默认 mp3）",
    )
    parser.add_argument(
        "--model", choices=(MODEL,), default=MODEL,
        help=f"语音模型（仅允许 {MODEL}）",
    )
    parser.add_argument("--generate", action="store_true", help="允许执行真实付费语音生成")
    parser.add_argument(
        "--confirm-cost", action="store_true",
        help="确认本批可能产生费用；还必须逐条使用 --allow-cost-for",
    )
    parser.add_argument(
        "--confirm-paid-history", action="store_true",
        help="确认账号已有历史付费权限",
    )
    parser.add_argument(
        "--allow-cost-for", action="append", choices=tuple(TRACKS), default=[], metavar="TRACK",
        help="逐条明确允许该曲目产生费用；每个所选曲目都要单独指定",
    )
    return parser


def validate_authorization(args, parser):
    """Reject an incomplete batch before reading credentials or opening a socket."""
    if not args.generate:
        return False
    if not args.tracks:
        parser.error("生成必须用 --tracks 显式选择本批短句。")
    try:
        validate_selection(args.tracks)
    except ValueError as exc:
        parser.error(str(exc))
    if not (args.confirm_cost and args.confirm_paid_history):
        parser.error("真实生成必须同时指定 --generate、--confirm-cost 和 --confirm-paid-history。")
    allowed = args.allow_cost_for
    if len(allowed) != len(set(allowed)) or set(allowed) != set(args.tracks):
        parser.error("必须且只能对本批每条所选曲目分别指定 --allow-cost-for TRACK。")
    return True


def _load_websocket_client():
    try:
        import websocket
        if not callable(getattr(websocket, "create_connection", None)):
            raise ImportError("websocket-client")
    except ImportError as exc:
        raise MissingWebSocketClient(
            "缺少可选依赖 websocket-client。请在所用 Python 环境中自行安装；脚本不会自动安装或重试。"
        ) from exc
    return websocket


def _recv_json(ws):
    raw = ws.recv()
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8")
    try:
        message = json.loads(raw)
    except (TypeError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise VoiceProtocolError("收到无效的 JSON 帧。") from exc
    if not isinstance(message, dict):
        raise VoiceProtocolError("收到非对象协议帧。")
    base = message.get("base_resp")
    if base is not None:
        status = base.get("status_code") if isinstance(base, dict) else None
        if type(status) is not int or status != 0:
            raise VoiceProtocolError("服务端返回失败状态。")
    if message.get("event") in ("error", "task_failed"):
        raise VoiceProtocolError("服务端返回失败事件。")
    return message


def synthesize(text, api_key, output_format, websocket_module):
    """Generate one line and return its audio bytes; never persists the API key."""
    validate_text(text)
    if output_format not in ("mp3", "pcm"):
        raise ValueError("仅支持 mp3 或 pcm。")
    if not isinstance(api_key, str) or not api_key.strip():
        raise ValueError("缺少 API key。")
    ws = None
    chunks = []
    try:
        ws = websocket_module.create_connection(
            ENDPOINT,
            header=[f"Authorization: Bearer {api_key.strip()}"],
            timeout=30, redirect_limit=0,
        )
        connected = _recv_json(ws)
        if connected.get("event") != "connected_success":
            raise VoiceProtocolError("未收到 connected_success。")
        ws.send(json.dumps({
            "event": "task_start",
            "model": MODEL,
            "voice_setting": {"voice_id": VOICE_ID, "speed": 1, "vol": 1, "pitch": 0},
            "audio_setting": {
                "sample_rate": 32000,
                "format": output_format,
                "channel": 1,
                **({"bitrate": 128000} if output_format == "mp3" else {}),
            },
        }, ensure_ascii=False))
        started = _recv_json(ws)
        if started.get("event") != "task_started":
            raise VoiceProtocolError("未收到 task_started。")
        ws.send(json.dumps({"event": "task_continue", "text": text}, ensure_ascii=False))

        while True:
            message = _recv_json(ws)
            data = message.get("data")
            if isinstance(data, dict) and "audio" in data:
                payload = data["audio"]
                if not isinstance(payload, str):
                    raise VoiceProtocolError("音频 payload 不是十六进制字符串。")
                try:
                    chunks.append(binascii.unhexlify(payload))
                except (binascii.Error, ValueError) as exc:
                    raise VoiceProtocolError("音频 payload 不是有效十六进制。") from exc

            # The final frame can itself contain the last audio bytes. Consume
            # data.audio above before honoring either final marker.
            is_final = message.get("is_final") is True or (
                isinstance(data, dict) and data.get("is_final") is True
            )
            if is_final:
                ws.send(json.dumps({"event": "task_finish"}))
                break
            if message.get("event") == "task_finished":
                raise VoiceProtocolError("任务提前结束。")
        audio = b"".join(chunks)
        if not audio:
            raise VoiceProtocolError("未收到带音频数据的最终帧。")
        return audio
    finally:
        if ws is not None:
            try:
                ws.close()
            except Exception:
                pass


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    generating = validate_authorization(args, parser)
    for name in args.tracks or TRACKS:
        text = TRACKS[name]
        print(f"{name}: {text}（{len(text)} 字）")
    print(
        f"每批生成最多 {MAX_TRACKS} 条、每条最多 {MAX_CHARS} 字；模型 {MODEL}。"
        "默认仅预览。请先核对价格并取得本批逐条付费许可（--allow-cost-for）。"
    )
    if not generating:
        return

    if OUTPUT.resolve() != OUTPUT:
        sys.exit("输出目录不可重定向或经由符号链接访问。")
    suffix = args.format
    paths = [OUTPUT / f"{name}.{suffix}" for name in args.tracks]
    if any(path.exists() or path.is_symlink() for path in paths):
        sys.exit("所选短句已有母带，整批停止，不覆盖。")
    websocket_module = _load_websocket_client()
    api_key = os.environ.get("MINIMAX_API_KEY", "")
    if not api_key.strip():
        sys.exit("未设置标准环境变量 MINIMAX_API_KEY；不会从其他配置或聊天记录读取凭据。")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    if OUTPUT.resolve() != OUTPUT:
        sys.exit("输出目录不可重定向或经由符号链接访问。")

    # Reserve the whole batch exclusively before the first billable connection.
    pending = {}
    try:
        for path in paths:
            pending[path] = path.open("xb")
        for path in paths:
            with pending[path] as handle:
                handle.write(synthesize(TRACKS[path.stem], api_key, suffix, websocket_module))
            del pending[path]
            print(f"已保存 {path}", flush=True)
    finally:
        for path, handle in pending.items():
            handle.close()
            path.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        main()
    except MissingWebSocketClient as exc:
        sys.exit(str(exc))
    except KeyboardInterrupt:
        sys.exit("已中止，未自动重试；请先核对生成记录和费用。")
    except Exception as exc:
        # Do not display exception payloads: third-party errors can contain request details.
        sys.exit(f"生成失败（{type(exc).__name__}），已停止且未自动重试；请先核对生成记录和费用。")

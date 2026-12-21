"""预览或按曲目生成 MiniMax 纯器乐。付费选项见 --help。"""

import argparse
import binascii
import http.client
import json
import os
from pathlib import Path
import ssl
import sys


OUTPUT = Path(__file__).resolve().parents[2] / "work" / "score" / "minimax"
TRACKS = {
    "journey": "人间江湖：竹笛吹出洒脱的五声小调，琵琶与木鱼踏着轻快的马蹄节拍，温暖而有烟火气。",
    "cloud": "云海修仙：古琴泛音引出洞箫悠长上行的旋律，笙与疏落的编钟呼应，空灵辽阔。",
    "battle": "武侠战斗：急促的琵琶轮指与二胡短句交锋，堂鼓切分重击，凌厉紧凑如刀剑相接。",
    "cloudBattle": "仙家斗法：古筝急速扫弦，笙与高音唢呐交替奏出威严的上行主题，层叠大鼓如雷霆奔涌。",
}
STYLE = "原创国风游戏纯器乐，无人声、无歌词、无旁白。开篇直入主题，前30秒内呈现鲜明完整的主旋律。首尾同拍同调，无淡出，可无缝循环。"


def request_body(name):
    return json.dumps({
        "model": "music-3.0",
        "is_instrumental": True,
        "prompt": STYLE + TRACKS[name],
        "output_format": "hex",
        "audio_setting": {"format": "mp3", "sample_rate": 44100, "bitrate": 256000},
    }, ensure_ascii=False).encode("utf-8")


def decode_mp3(result):
    code = result["base_resp"]["status_code"]
    if type(code) is not int or code != 0:
        raise ValueError
    data = result["data"]
    if type(data["status"]) is not int or data["status"] != 2:
        raise ValueError
    audio = binascii.unhexlify(data["audio"])
    # 44.1 kHz MP3 的开头应为 ID3 标签或 MPEG-1 Layer III 帧。
    if len(audio) < 10 or not audio.startswith((b"ID3", b"\xff\xfb", b"\xff\xfa")):
        raise ValueError
    return audio


def generate(name, key):
    conn = http.client.HTTPSConnection("api.minimax.cn", timeout=180, context=ssl.create_default_context())
    try:
        conn.request("POST", "/v1/music_generation", body=request_body(name), headers={
            "Authorization": f"Bearer {key}", "Content-Type": "application/json",
        })
        with conn.getresponse() as response:
            if response.status != 200:  # 包括重定向，一律停止。
                raise ValueError
            return decode_mp3(json.loads(response.read()))
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--tracks", nargs="+", choices=TRACKS, default=list(TRACKS), help="默认全部四首")
    parser.add_argument("--generate", action="store_true", help="实际付费生成，默认仅预览")
    parser.add_argument("--confirm-cost", action="store_true", help="确认每首 1 元，本次不超过 4 元")
    parser.add_argument("--confirm-paid-history", action="store_true", help="确认账号已有历史付费权限")
    args = parser.parse_args()
    if len(args.tracks) > 4 or len(set(args.tracks)) != len(args.tracks):
        parser.error("一次最多四首，不能重复选择。")
    for name in args.tracks:
        print(f"{name}.mp3  {TRACKS[name]}")
    print(f"每首 1 元，本次共 {len(args.tracks)} 元，上限 4 元。需已有历史付费权限。")
    if not args.generate:
        return
    if not (args.confirm_cost and args.confirm_paid_history):
        parser.error("付费生成必须同时指定 --confirm-cost 和 --confirm-paid-history。")

    if OUTPUT.resolve() != OUTPUT:
        sys.exit("输出目录不可重定向。")
    paths = [OUTPUT / f"{name}.mp3" for name in args.tracks]
    if any(path.exists() or path.is_symlink() for path in paths):
        sys.exit("所选曲目已有输出，整批停止，不覆盖。")
    key = os.getenv("MINIMAX_API_KEY")
    if not key or not key.strip():
        sys.exit("未设置 MINIMAX_API_KEY。")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for path in paths:
        print(f"正在生成 {path.name}…", flush=True)
        # 发请求前独占创建，防止并发运行时重复付费。
        output = path.open("xb")
        try:
            with output:
                output.write(generate(path.stem, key.strip()))
        except (Exception, KeyboardInterrupt):
            path.unlink()
            raise
        print(f"已保存 {path}", flush=True)


if __name__ == "__main__":
    try:
        main()
    except (Exception, KeyboardInterrupt):
        sys.exit("已停止，未重试。请先核对生成记录和扣费情况。")

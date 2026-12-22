"""预览或按曲目生成 MiniMax 纯器乐。付费选项见 --help。

默认只预览四个通用主题；地图曲目必须显式用 ``--tracks n1 ...`` 选择。
每次最多选择四首，真正生成仍需要全部确认参数和 MINIMAX_API_KEY。
"""

import argparse
import binascii
import http.client
import json
import os
from pathlib import Path
import ssl
import sys


OUTPUT = Path(__file__).resolve().parents[2] / "work" / "score" / "minimax"

# Keep the four original, reusable themes and their public names unchanged.
THEME_TRACKS = {
    "journey": "人间江湖：竹笛吹出洒脱的五声小调，琵琶与木鱼踏着轻快的马蹄节拍，温暖而有烟火气。",
    "cloud": "云海修仙：古琴泛音引出洞箫悠长上行的旋律，笙与疏落的编钟呼应，空灵辽阔。",
    "battle": "武侠战斗：急促的琵琶轮指与二胡短句交锋，堂鼓切分重击，凌厉紧凑如刀剑相接。",
    "cloudBattle": "仙家斗法：古筝急速扫弦，笙与高音唢呐交替奏出威严的上行主题，层叠大鼓如雷霆奔涌。",
}

# One deliberately location-specific prompt per map node.  The genre marker is
# repeated in each value so a prompt remains self-contained when inspected or
# copied independently.  Do not collapse these into a category prompt: n1..n50
# are the independent recording keys consumed by MAP_SCORES.
MAP_TRACKS = {
    "n1": "武侠·落霞镇：山麓小镇与粉墙青瓦、晚霞照在客栈灯笼上；竹笛唱温暖五声小调，琵琶轻拨、市井木鱼作步点，古朴烟火与远山晚钟相映，舒展而有归途感。",
    "n2": "武侠·官道荒野：没膝枯草覆盖旧兵燹官道，旷野风吹残旗；低音阮与木鱼稳住赶路脉搏，竹笛吹出带尘土的短句，偶以远处战鼓回应，苍凉却不绝望。",
    "n3": "武侠·枫林驿站：丹红枫叶、木制驿亭和南来北往的马蹄；琵琶与竹笛轮流讲述旅人故事，轻快手鼓、酒盏木鱼点缀，秋日江湖温暖明亮，像落脚时的一盏灯。",
    "n4": "武侠·迷雾竹林：深竹夹着白雾，湿石与竹叶露珠遮住小径；洞箫幽微长音和古琴泛音交错，偶有清脆竹片如雾中脚步，旋律忽近忽远，清冷而带奇遇预兆。",
    "n5": "武侠·剑冢遗地：断剑如林插在荒土，风过剑锋发出旧日鸣响；古琴散音、二胡长弓与低沉编钟构成肃穆主题，间以金属擦弦般的短促亮音，悲壮、克制、敬畏兵魂。",
    "n6": "武侠·药王谷：药香溪流绕青石，花影和藤蔓铺满幽谷；箫、扬琴与古琴以清润五声旋律相答，水滴木鱼作细密节拍，温柔宁静又有医者济世的生机。",
    "n7": "武侠·废弃古刹：残墙、空殿、夜鸣古钟和殿后未知低吼；低音古琴持续空弦，洞箫拉出寒意，稀疏编钟与闷鼓制造回廊回声，幽暗庄严，不使用人声或恐怖音效。",
    "n8": "武侠·黑风山寨：险岭木寨、闭合寨门与黑风卷起的旌旗；急促琵琶拨弦配低音鼓和阮，竹笛以警戒短句穿过山口，粗粝紧张却保持传统江湖侠义气息。",
    "n9": "武侠·洛阳茶楼：古都茶楼、檐铃、茶烟与三教九流的喧静交错；古琴和琵琶细说半部江湖，笛子作茶盏间的俏皮答句，扬琴轻点如棋子落盘，雅致机敏、有人情味。",
    "n10": "武侠·断魂崖：千仞孤崖、罡风削面、云底传来怨灵般的回声；二胡长弓与洞箫低音描出悬空感，古筝拨弦如刀锋，间隔大鼓如山风撞壁，险绝悲凉而坚硬。",
    "n11": "武侠·血魔教坛：血雾锁住黑石祭坛，魔气压过荒山；低音堂鼓、古筝急促轮指和二胡尖锐短句形成压迫战栗，铜钹只作远处暗示，阴诡肃杀但仍是纯传统器乐。",
    "n12": "武侠·落雁渡：江畔古渡、芦苇、篙声和雁影落入晚潮；洞箫宽阔旋律与琵琶水纹般的分解和弦交织，木鱼如船板节拍，既有商旅烟火也有水匪将近的警醒。",
    "n13": "武侠·天山雪道：终年积雪的高山窄道，冰壁反射孤独风啸；洞箫高音与古琴泛音留出大片寒空，低音鼓极少出现，二胡以长线旋律守住前行意志，冷峻辽阔。",
    "n14": "武侠·幻境竹海：竹影层层如幻，雾中似有异人和仙影；笛子泛音、古琴滑音与清脆编钟组成不断变形的五声主题，轻微手鼓像竹叶触衣，迷离清雅而不失江湖感。",
    "n15": "武侠·崖底秘境：断崖下的洞天、潮湿石壁和藏着古卷的暗室；古琴低音探路，箫声在石穴回荡，扬琴以稀疏星点回应，旋律从幽暗逐渐开阔，神秘而含旧传承。",
    "n16": "武侠·无名古墓：荒草掩住机关墓道，石门后不知葬着何人；埙、低音古琴和远钟构成缓慢步伐，琵琶拨弦如机关咬合，幽深克制，保留一线寻宝与怀古意境。",
    "n17": "武侠·鬼市：不见天日的棚巷、纸灯、奇珍假货和压低的脚步；琵琶跳弦、扬琴碎音与小锣轻击组成诡谲市声，古琴低音藏在后景，机巧、暧昧、带危险交易的传统夜色。",
    "n18": "武侠·听风坡：野草没膝的高坡，风从草梢穿过像在说话；竹笛以长短气息描摹风语，阮与木鱼给出轻快行旅节拍，偶有远钟回声，开阔自在又略带侠客孤身感。",
    "n19": "武侠·寒潭渡：幽寒深潭、废弃木渡和水下掠过的黑影；低音箫与古琴泛音制造冰冷水面，琵琶以拨弦涟漪回应，稀疏鼓点像心跳，悬疑、静谧而暗藏危机。",
    "n20": "武侠·药王旧圃：荒芜药圃、残篱和泥土里未散的药香；古琴与箫奏出带旧日回忆的温柔旋律，扬琴如露珠，低音阮缓慢托底，荒凉中仍有医者留下的善意。",
    "n21": "武侠·乱葬岗：错落荒坟、夜磷火和风吹墓纸如低泣；埙与低音二胡拉出阴冷长线，极轻木鱼作远处脚步，偶有古钟回响，肃穆哀伤而不喧闹，不使用人声。",
    "n22": "武侠·黑水泽：终年不散的湿雾、淤黑水面和水下巨影；低音笙持续如沼气，洞箫吹出狭长旋律，古筝拨弦像水滴落泥，缓慢闷鼓提示巨物靠近，阴湿、神秘、危险。",
    "n23": "武侠·落星涧：深山涧在夜里被流萤点成坠星；古琴泛音与竹笛清亮高音编织星光，琵琶作细碎水声，偶有编钟如远星落石，幽静浪漫，带宗师境奇缘的期待。",
    "n24": "武侠·襄阳城：南北通衢的城墙、烽火、城头榜文与市井人流；堂鼓稳住守城脉搏，琵琶和笛子唱出昂扬主旋律，古琴在副歌加入忠义长音，热烈、坚毅、守土护民。",
    "n25": "武侠·少林藏经阁：古刹钟深、万卷经书和木构阁楼的尘光；木鱼、编钟、低音古琴与箫构成端庄缓慢的禅意主题，偶有鼓点如僧院晨课，克制厚重，表现武学与戒律。",
    "n26": "武侠·武当山：云海之上的道观、古松、石阶与剑鸣相和；古琴泛音和箫的上行旋律随山风展开，低音阮如太极呼吸，稀疏编钟点出道门清寂，圆融高远。",
    "n27": "武侠·华山云台：削壁、绝顶云台和迎面如剑的山风；二胡短弓与古筝扫弦交锋，琵琶轮指模拟踏石登峰，堂鼓在句末重击，凌厉高绝，带论剑前的肃杀。",
    "n28": "武侠·峨眉山：青山如黛、杜鹃满道、金顶佛光越过云层；箫与古琴清润相答，扬琴点出花影，编钟在高处展开佛光般的和声，柔美端庄又有女侠坚韧的内劲。",
    "n29": "武侠·听潮岛：碧海潮生、潮石成阵、孤岛亭台被海风包围；琵琶快速分解如浪，洞箫拉出海天长线，古筝和木鱼组成潮汐循环，神秘开阔，隐含试剑亭的锋芒。",
    "n30": "武侠·杏花林：杏花如雪，树影间藏着丐帮暗号与竹杖轻响；竹笛俏皮主旋律配琵琶和木鱼，阮作流浪步点，偶有短促口弦般的器乐装饰，清新诙谐而有江湖机变。",
    "n31": "武侠·长安城：古都坊巷、朱门灯影、车马与奇人异士汇聚；琵琶、扬琴和笛子织出繁华五声旋律，低音鼓稳住城门脉搏，编钟点亮宫阙气象，热闹端正而藏故事。",
    "n32": "武侠·玉门关：关外黄沙、残垒、驼铃和马贼在远处掠过；低音阮与堂鼓模拟长途风沙，竹笛吹出苍凉边塞主题，琵琶以短促拨弦表现警戒，雄浑、孤远、带生死关口感。",
    "n33": "武侠·终南玄墓：终南山下清冷玄墓、松影石阶和一段旧日情缘；古琴与箫以哀而不伤的长旋律相依，埙和远钟烘托墓门回声，低音阮轻托，静穆、含蓄、宿命感深。",
    "n34": "武侠·赤霞峰：西域赤霞映照高峰，圣火不灭，群雄曾在此会盟；高音笛与琵琶奏出炽烈上行主题，堂鼓和低音阮形成旷野脉搏，编钟如火星飞散，豪迈、神圣、热烈。",
    "n35": "武侠·墨崖：千仞黑崖上的棋阁、墨色云海和行踪莫测的主人；古琴以棋局般疏密的拨弦推进，箫声在崖壁回返，扬琴落子般点染，冷峻机锋、深不可测、留白充足。",
    "n36": "武侠·苍山：苍山剑潭映月，水面浮着流动剑影；古琴泛音和二胡长弓描出月光，琵琶偶作剑锋亮响，极轻编钟落入潭心，清寂锋利，像有缘者悟剑的一刻。",
    "n37": "武侠·云海仙门：云海之上半掩天门，武破虚空者在山巅寻仙；洞箫、古琴和编钟从低处层层上行，琵琶以坚定节拍托住飞升前的决意，宏阔庄严，仍保留武侠人间根脉。",
    "n38": "修仙·蓬莱坊：云海浮岛的仙家坊市，丹炉热气与剑铺寒光并立；笙、古琴、扬琴和疏落编钟组成明净市集旋律，轻快琵琶如御剑穿巷，灵动富贵、仙尘相融、不可出现人声。",
    "n39": "修仙·丹霞谷：赤色丹霞照灵草与药炉，云气像炉烟从谷底升起；笙的长和声托住箫与古琴泛音，编钟如丹火微闪，旋律温润上行，表现炼丹、灵植与霞光交织的仙境。",
    "n40": "修仙·剑仙冢：万剑插云、残留剑仙意志在冢中回鸣；古琴急促泛音、二胡凌厉长弓和高音笛交错，低音大鼓如剑阵开启，肃杀壮阔，带渡劫后遗留的孤绝仙气。",
    "n41": "修仙·雷泽：墨黑雷水、云中游走电光和无常灵物；笙与低音鼓形成压低的雷云脉动，古筝快速刮奏如电弧，洞箫在缝隙中上行，危险宏大，传统器乐表现天威。",
    "n42": "修仙·星陨台：陨星砸成高台，石面星图在深夜传来天外回声；古琴泛音、编钟和玻璃音色般的清亮打击构成星轨，箫吹出遥远上行主题，空旷神秘，像观天悟道。",
    "n43": "修仙·太虚渡：无舟无桥，一线云路横在虚空渡口，行者有去无回；洞箫与笙铺开无边云海，古琴稀疏拨弦如脚步，低音编钟在远处回应，空灵庄严、渡劫般的悬念。",
    "n44": "修仙·太虚天门：高悬天门隔着云层，门后是仙是劫无人知晓；古筝和古琴由低向高展开双重门扉主题，笙作天穹和声，沉重大鼓只在高潮出现，神圣、审判感强而克制。",
    "n45": "修仙·云海仙墟：云海深处的旧墟没有宫阙，残台偶有仙缘降临；洞箫、扬琴和古琴以稀疏旋律描摹云中废墟，编钟如远处遗响，清寂温柔、带不期而遇的仙缘。",
    "n46": "修仙·云梦泽：大泽水汽化霞，沉睡旧龙藏在雾下；笙的宽阔持续音和箫的水波旋律交织，古筝低音如龙息，深鼓缓慢起伏，潮湿梦幻、古老而蕴含巨灵威压。",
    "n47": "修仙·白玉京：云上十二楼五城，仙人不语，只留一炉清茶；古琴、编钟和笙演奏极简高雅主题，扬琴如茶汤涟漪，留足玉石空间感，清贵超然、安静却不可凡俗。",
    "n48": "修仙·落仙湖：镜面湖水接住偶然坠落的仙影，岸边无字石碑沉默；古琴泛音与洞箫长线倒映湖光，玻璃般编钟轻点水面，旋律循环如镜中倒影，空寂柔美、含失落仙缘。",
    "n49": "修仙·天工炉：云中不熄巨炉照亮前朝兵器，炉火把雷云染成金红；低音鼓与古筝扫弦模拟锻造节拍，笙和铜编钟堆叠火光，二胡奏出兵器成形的主旋律，炽烈雄浑、神工气象。",
    "n50": "修仙·归墟海：万水归墟，海上无风却有三尺浪，传说仙舟从深处升起；洞箫与笙铺展无边海天，古琴低音像深渊回响，编钟和大鼓逐层推进到仙舟主题，终极、苍茫、庄严而不喧。",
}

TRACKS = {**THEME_TRACKS, **MAP_TRACKS}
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
    parser.add_argument(
        "--tracks", nargs="+", choices=TRACKS, default=list(THEME_TRACKS),
        help="选择通用主题或独立地图 key；默认仅预览四个通用主题",
    )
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

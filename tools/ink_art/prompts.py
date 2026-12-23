#!/usr/bin/env python3
"""从项目 ART_PROMPTS.md 现场编任务。只用 Python 3.10+ 标准库，不连接 ComfyUI。

在项目根目录运行（输出目录须已存在；绝不覆盖）：
  python tools/ink_art/prompts.py --first -o first.jsonl
  python tools/ink_art/prompts.py 'node/*' --kind 地标 -o nodes.jsonl
  python tools/ink_art/prompts.py town/n1 room/inn local/n2
  python tools/ink_art/prompts.py node/n1 --kind 地标 --english --workflow sample.json
  python tools/ink_art/prompts.py --all -o all.jsonl

JSONL 每行一个画种任务。只复制 positive / negative 两个独立字段，
key/usage/master/brief 是编目和交付说明，不参与图像提示词。
一键多画种会分行；同一行的拆件、姿态与分层仍要画师逐张选取、锁镜头。
--workflow 要求恰好一个任务。拖入本机 ComfyUI，在加载器选择已有的完整
SDXL checkpoint（含 CLIP、VAE），手动排单张；显存紧可用 --lowvram 启动
ComfyUI 或下调空潜空间的宽高（8 的倍数）。普通 SDXL 推荐 --english 小样，
其余中文任务用支持中文的模型或手译后替换两个文本框。底色需人工抠去；
另存审定稿，再用 ink.py 检查。此脚本不生成图片，也不下载模型。
"""
import argparse
import fnmatch
import json
import re
import sys
from pathlib import Path

BOOK = Path(__file__).resolve().parents[2] / 'ART_PROMPTS.md'
FIRST = ('front/river', 'hero/adult', 'cast/lu', 'cast/yan', 'foe/wolf',
         'node/n1', 'town/n1', 'room/inn', 'local/n2', 'school/*', 'school_*')


def handbook():
    rows, styles, phrases = {}, {}, {}
    text = BOOK.read_text(encoding='utf-8-sig')
    for line in text.splitlines():
        if line.startswith('> '):
            name, _, words = line[2:].partition('：')
            phrases[name] = words
        elif line.startswith('| '):
            name, purpose, brief = (s.strip() for s in line.strip('|').split('|'))
            if name.startswith('`'):
                if not re.fullmatch(r'`[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*`', name):
                    raise ValueError(f'异常编号 {name}')
                key = name[1:-1]
                if key in rows or not brief:
                    raise ValueError(f'重复编号或空提示词：{key}')
                category = purpose.split('·')[0].strip()
                kinds = category.split('＋')
                if key.startswith('foe/'):
                    kinds = ['演', '像']
                elif key.startswith('node/'):
                    kinds = ['地标', '景']
                rows[key] = (purpose, kinds, brief)
            elif name in '景演像物纹技效框' and len(name) == 1:
                styles[name] = (purpose, brief)
    counts = re.search(r'(\d+) 个资源编号.*?(\d+) 个任务', text)
    jobs = sum(len(kinds) for _, kinds, _ in rows.values())
    if not rows or len(styles) != 8:
        raise ValueError('请核对资源表头及 8 个画种')
    if not counts or (len(rows), jobs) != tuple(map(int, counts.groups())):
        raise ValueError(f'请核对手册总数：{len(rows)} 个资源编号，{jobs} 个任务')
    styles['地标'] = ('独立地图地标，提取近景轮廓，三分之二微俯视，高低受光面分明，'
                    '四周留净空，单色底便于抠图，无道路、光圈、迷雾、脚印、文字。',
                    '由 3:2 图志提取，交透明底，24/32/48 像素试读')
    return rows, styles, phrases['总提示词'], phrases['负面词'].split('若模型')[0]


# 普通 SDXL 的 CLIP 更适合短英文，手译优先试画的几张；不拿英文编号当主体。
EN = {
    ('node/n1', '地标'): 'isolated miniature riverside town, old locust tree arching over a tiled ceremonial gateway, horizontal wooden flood clapper hung by two ropes on a gatepost, whitewashed houses, three-quarter view, whole silhouette centered, flat solid backdrop, margins',
    ('town/n1', '景'): 'empty riverside market at dawn, wooden flood clapper on the gatepost under an old locust tree, tiled roofs, raised awnings, flood marks on stone steps, open flagstone street at center, slightly elevated wide view',
    ('room/inn', '景'): 'empty riverside inn, bare wooden tags under beams, long carrying bench beside the door, slanting river view, warm lantern on counter, stairs to upper right, quiet open center',
    ('local/n2', '景'): 'old imperial track through knee high dry grass, twin wheel ruts, leaning milestone with two empty bolt holes, old scorch marks, eye level, soft near corner, quiet open center',
    ('front/river', '景'): 'dawn river mouth, timber weir on clouds above dark green hills to left, thin rain falling from diagonal braces, stone steps and mooring post to right, tiny empty covered boat with one lamp, open pale sky upper right',
}


def task(key, row, kind, styles, positive, negative, english):
    usage, _, brief = row
    style, master = styles[kind]
    group = key.split('/')[0]
    subject = brief
    shape = {'景': (896, 504), '地标': (768, 512), '演': (576, 768), '框': (768, 512)}.get(kind, (640, 640))
    if group == 'node':
        shape = (768, 512)
        subject = brief.split('提取近景轮廓')[0]
        master = '3:2 图志小景' if kind == '景' else master
        if kind == '地标':
            negative += '道路、光圈、雾、脚印、字、边框、裁切。'
        else:
            subject += '远景压成三层，三比二图志，无路线、光圈、脚印、文字。'
    elif group in ('town', 'lane', 'room', 'local'):
        subject = re.split(r'(?:独立街景件|独立小景|小景|拆件)（', brief)[0]
        subject = re.sub(r'沿用 n\d+ 的地貌，', '', subject)
        subject += '只交无人物净景，不画互动热点、文字和界面。'
        negative += '人物、按钮、图标。'
        if key == 'room/inn':
            subject += '房牌留空。'
    elif group == 'foe':
        # 换相另交，不把两个形态拼成一张；器灵取结构近像，不强加人体。
        subject = re.sub(r'换相时[^。]*。', '', brief)
        if kind == '演':
            subject = subject.split('近像')[0] + '朝左，保留完整外形与活动接缝。'
        else:
            subject += '朝左，按本体结构近裁。'
    elif group in ('hero', 'cast') and kind == '像':
        subject += '朝右的胸像，保留脸、下颌和身份物件。'
    elif group in ('hero', 'cast') and kind == '演':
        subject += '朝右，脚底锚点横向百分之五十、纵向百分之九十二。'
    elif group == 'tale':
        subject = brief.partition('按人分稿：')[0]
        if kind == '景':
            shape = (768, 512)
            master = '3:2 无字事件画'
    elif key == 'front/portrait':
        shape = (504, 896)
        style = style.replace('横向', '竖向')
    elif key in ('front/jade', 'front/cloud'):
        shape = (896, 448)
        style = '横向二比一，左右无缝衔接。'
    positive += style + subject
    if english:
        if (key, kind) not in EN:
            raise ValueError(f'{key} {kind} 无手译小样，请去掉 --english')
        positive = EN[key, kind] + ', original ancient Chinese ink landscape, fine brushwork, mineral blues, pine green, antique gold, warm upper left light, crisp silhouettes'
        negative = 'people, lettering, watermark, logo, UI, modern objects, neon, collage, white outline, checkerboard, blur, blown highlights'
        if kind == '地标':
            negative += ', roads, paths, fog, halo, footprints, frame, cropped, cast shadow'
    return dict(key=key, kind=kind, usage=usage, master=master, brief=brief,
                width=shape[0], height=shape[1], positive=positive, negative=negative)


def workflow(job, model, seed):
    """ComfyUI 前端 0.4 图，全部为内置节点；由同一份接线表填写两端。"""
    nodes, links = [], []

    def node(name, pos, size, values, outputs=(), title=None):
        ports = [dict(name=t, type=t, slot_index=i, links=[]) for i, t in enumerate(outputs)]
        item = dict(id=len(nodes)+1, type=name, pos=pos, size=size, flags={}, order=len(nodes),
                    mode=0, inputs=[], outputs=ports, widgets_values=values,
                    properties={'Node name for S&R': name})
        if title:
            item['title'] = title
        nodes.append(item)
        return item

    def wire(src, port, dest, name):
        lid = len(links)+1
        out = src['outputs'][port]
        ins = dest['inputs']
        links.append([lid, src['id'], port, dest['id'], len(ins), out['type']])
        out['links'].append(lid)
        ins.append(dict(name=name, type=out['type'], link=lid))

    ckpt = node('CheckpointLoaderSimple', [20, 200], [310, 110], [model], ['MODEL', 'CLIP', 'VAE'])
    pos = node('CLIPTextEncode', [380, 20], [390, 220], [job['positive']], ['CONDITIONING'], '正向 · '+job['key'])
    neg = node('CLIPTextEncode', [380, 300], [390, 180], [job['negative']], ['CONDITIONING'], '负向')
    latent = node('EmptyLatentImage', [380, 550], [310, 115], [job['width'], job['height'], 1], ['LATENT'])
    sampler = node('KSampler', [830, 90], [300, 275], [seed, 'fixed', 24, 5.5, 'dpmpp_2m', 'karras', 1.0], ['LATENT'])
    decode = node('VAEDecodeTiled', [1190, 90], [280, 170], [256, 64, 64, 8], ['IMAGE'])
    save = node('SaveImage', [1520, 90], [340, 360], ['draft_'+job['key'].replace('/', '_')])
    wire(ckpt, 1, pos, 'clip')
    wire(ckpt, 1, neg, 'clip')
    wire(ckpt, 0, sampler, 'model')
    wire(pos, 0, sampler, 'positive')
    wire(neg, 0, sampler, 'negative')
    wire(latent, 0, sampler, 'latent_image')
    wire(sampler, 0, decode, 'samples')
    wire(ckpt, 2, decode, 'vae')
    wire(decode, 0, save, 'images')
    return dict(last_node_id=len(nodes), last_link_id=len(links), nodes=nodes, links=links,
                groups=[], config={}, extra={'ds': {'scale': 0.67, 'offset': [40, 60]}}, version=0.4)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('keys', nargs='*', help='手册编号，可用引号括起通配符')
    choose = p.add_mutually_exclusive_group()
    choose.add_argument('--first', action='store_true', help='首批选样')
    choose.add_argument('--all', action='store_true', help='全册')
    p.add_argument('--kind', help='仅选一个画种，如 地标、景、像、演')
    p.add_argument('--english', action='store_true', help='使用内置的五个 SDXL 手译样稿之一')
    dest = p.add_mutually_exclusive_group()
    dest.add_argument('--workflow', type=Path, help='输出可导入的本地节点图')
    dest.add_argument('-o', '--output', type=Path, help='输出 JSONL；默认标准输出')
    p.add_argument('--ckpt', default='sd_xl_base_1.0.safetensors', help='现有本地模型文件名')
    p.add_argument('--seed', type=int, default=21807)
    args = p.parse_args()
    if bool(args.keys) == (args.first or args.all):
        p.error('指定编号、--first、--all 三选一')
    if not 0 <= args.seed < 2**53:
        p.error('种子应在 0 到 2^53-1 之间')
    rows, styles, pos, neg = handbook()
    patterns = FIRST if args.first else ['*'] if args.all else args.keys
    matches = set()
    for pattern in patterns:
        hits = fnmatch.filter(list(rows), pattern) if pattern == '*' else [k for k in rows if fnmatch.fnmatchcase(k, pattern)]
        if not hits and not args.first:
            p.error('手册查无编号：'+pattern)
        matches.update(hits)
    jobs = [task(k, row, kind, styles, pos, neg, args.english) for k, row in rows.items()
            if k in matches for kind in row[1] if not args.kind or kind == args.kind]
    if not jobs:
        p.error('没有符合条件的画种任务')
    if args.workflow:
        if len(jobs) != 1:
            p.error('节点图一次一张，请用编号和 --kind 选定一个任务')
        data = json.dumps(workflow(jobs[0], args.ckpt, args.seed), indent=2, ensure_ascii=False)+'\n'
    else:
        data = ''.join(json.dumps(j, ensure_ascii=False)+'\n' for j in jobs)
    target = args.workflow or args.output
    if target:
        with target.open('x', encoding='utf-8', newline='\n') as f:
            f.write(data)
        print(f'{len(jobs)} 任务 → {target}')
    else:
        sys.stdout.buffer.write(data.encode('utf-8'))


if __name__ == '__main__':
    try:
        main()
    except (KeyError, ValueError, OSError) as error:
        sys.exit(f'提示词：{error}')

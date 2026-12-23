"""Render the original offline score to work/score/local. No account or network needed.

python -I -X utf8 tools/music/local_score.py    # numpy, scipy, soundfile
"""
from pathlib import Path
import math
import numpy as np
import soundfile as sf
from scipy import signal

OUT = Path(__file__).resolve().parents[2] / 'work' / 'score' / 'local'
RATE = 24000
# Pentatonic degrees. Each character lasts half a beat; '-' holds and '.' rests.
# The second line of each theme answers the first. Each has its own bass progression.
GONG = (0, 2, 4, 7, 9)
YU = (0, 3, 5, 7, 10)
ZHI = (0, 2, 5, 7, 9)
# Battle suites: two eight-bar statements, a contrasting bridge, then a recast
# first statement with a new turnaround. One digit per eighth note. The bass
# moves independently; its figures and the drum parts are scored below.
BATTLES = {
    # 刀光照胆: short, dry cut-and-thrust in D, then the string section answers.
    'battle': ('battle', 146, 62, YU, 'pipa', '00420143' '12403243' '22041433' '00420143',
        '03.305-3 2-10.013 4-33.421 2--.3212 5-035-63 6-535621 43.24321 3--.0123 '
        '6-5-3-56 7--65321 4-.34643 5-3-10.. 3-58-653 2-356-53 4-32.142 3---.310 '
        '2---.230 2-5-7-65 3--1.013 4--3.412 6-15.632 4-63.421 3-33.535 8--.8653 '
        '03.305-3 2-10.035 4-33.421 2--.3212 5-356-85 9-865653 4-324321 3-13.310'),
    # 孤锋决: a low unison challenge, 3+3+2 strokes against a square pulse.
    'boss': ('boss', 128, 55, YU, 'fiddle', '00412043' '11420343' '00224143' '00412043',
        '5--3--05 5-.310.. 4--1--34 6---531- 7--5--32 5-350-13 4-.64321 3---..35 '
        '6---8-65 6--51356 9--8--64 7---.532 5-358--6 8-.53865 4-6-9-86 8---.353 '
        '0--.03.1 0--.03.5 2--.25.3 2--.2567 9--6--43 6--5--31 4-431-21 3--33-35 '
        '5--3--05 8-.653.. 9--6--34 6---531- 7-57--65 8-653-10 4-14-321 3--.3103'),
    # 飞剑凌虚: six eighths; the flute arcs in three while drums regroup in two.
    'cloudBattle': ('cloudBattle', 132, 62, ZHI, 'dizi', '03140213' '42103413' '00124323' '03140213',
        '3-5698 6--.53 1-356- 9-86-5 3-5653 2-1356 5-31.2 3--.13 '
        '9--865 7-65-3 6-531- 5---35 8-5356 9--986 6-5132 3-5-68 '
        '5---.3 0--.35 6---56 7-6532 4-6531 3--.35 2-32.1 3-1356 '
        '3-5698 6--.53 1-356- 9-86-5 8-6535 7-6568 6-5312 3--.53'),
    # 太虚渡劫: long, descending calls broken by a fast five-finger reply.
    'cloudBoss': ('cloudBoss', 116, 57, YU, 'fiddle', '04230143' '14203423' '00442133' '04230143',
        '8---53.5 9--8654- 7---.532 3--.1353 5--68-53 6---.356 9-864-31 3---.358 '
        '6---1356 9--.9864 7-523-21 5---.035 8-658-35 9---.864 7-657-65 8--.5313 '
        '0---..35 5--3.105 4---..46 9--8.654 2-257-53 1-136-53 3-.33.53 8--68-98 '
        '8---53.5 9--8654- 7---.532 3--.1353 5-358-65 6--58-96 9-864321 3---.358'),
}

# key, tempo, tonic (MIDI), mode, lead, bass degrees, melody
SCORES = [
    ('opening', 76, 57, YU, 'bell', '03143020',
     '5--.8-76 3---..35 6-8-9--- 8--.6--- 5-356-8- 9---.876 3--.2-1- 0-----..'),
    ('journey', 88, 55, GONG, 'flute', '03421340',
     '3-565-32 1--.3-12 3-56-853 2---.123 5-8-9-86 5-3-2-13 5--6321- 0---..12'),
    ('road', 100, 57, YU, 'lute', '00230432',
     '0-33.532 0..12-35 6-56-853 2-31.123 55.68986 3-25-3.1 2-32.10- 3--.2--.'),
    ('valley', 72, 60, ZHI, 'flute', '02413030',
     '3---56 8-6-5- 3-.223 1---.. 2-356- 8--963 2-.31- 0-----'),
    ('sect', 68, 53, ZHI, 'qin', '03024230',
     '0---3-5- 8-----65 3-.2--1- 0--.3--- 6-5-3-21 2--.5-63 1--.3-2- 0-------'),
    ('interior', 81, 57, GONG, 'qin', '02412030',
     '2-3-53 1--.12 4-5-43 2---.. 6-553- 2-.312 3-2-1- 0---..'),
    ('dungeon', 73, 50, YU, 'xiao', '00410240',
     '0----.13 4--.3--- ..5-4-3- 1-----.. 2---.431 0--.3--4 1----.21 0---....'),
    BATTLES['battle'], BATTLES['boss'],
    ('cloud', 60, 62, GONG, 'flute', '04321430',
     '5---89 6----. 3--565 2----- .3568- 9--.86 5---32 3---..'),
    ('cloudCity', 74, 60, GONG, 'glass', '02340430',
     '2--356 8-9-86 5--.32 3----- 6-89-8 5---62 3--.15 0---..'),
    ('cloudRuin', 66, 54, ZHI, 'glass', '04023410',
     '8---3--- .2-5--6- 9-----86 5--.1--- 3---..53 6--.8985 4-.32--- 0-----..'),
    BATTLES['cloudBattle'], BATTLES['cloudBoss'],
    ('night', 82, 52, YU, 'xiao', '01042340',
     '3---21 0--.35 4-3-2- 1--.01 3---54 8--.65 3-21-3 0---..'),
    ('spire', 90, 55, ZHI, 'bell', '02041320',
     '0-3-6-5- .8-56-31 2--35-8- 9---.865 3-5368-5 1-321-35 3---.123 0---..31'),
]


def note(voice, freq, duration, rng):
    """Plucked strings, winds, bowed layers and struck bronze, with independent attacks."""
    t = np.arange(round(RATE * duration)) / RATE
    attack, release = .006, .11
    phase = 2 * np.pi * freq * t
    if voice in ('war', 'skin', 'rim'):
        # Membrane, shell and stick: the pitch falls fastest just after impact.
        attack, release = .0012, .026
        decay = {'war': 5.7, 'skin': 10, 'rim': 32}[voice]
        bent = phase + (freq * .087) * (1 - np.exp(-t * 49))
        sample = np.sin(bent) + .54*np.sin(1.589*bent+.17)*np.exp(-3*t)
        sample += .38*np.sin(2.126*bent+.52)*np.exp(-8*t) + .18*np.sin(2.92*bent)*np.exp(-15*t)
        stick = signal.lfilter([.6, -.42], [1, -.25], rng.normal(size=len(t)))
        sample += stick * ((.75 if voice == 'rim' else .39)*np.exp(-t*74) + .105*np.exp(-t*11))
        sample *= np.exp(-t*decay)
    elif voice in ('clapper', 'oar'):
        # Two hollow wooden resonances. The paddle trails a filtered wash.
        paddle = voice == 'oar'
        attack, release = .003, .04
        phase += .7 * (1 - np.exp(-t*63))
        sample = np.sin(phase) * np.exp(-t*(10 if paddle else 15))
        sample += .52*np.sin(phase*2.37) * np.exp(-t*27)
        sample += .28*np.sin(phase*3.91) * np.exp(-t*53)
        if paddle:
            wash = signal.lfilter([.085], [1, -.915], rng.normal(size=len(t)))
            sample += .86*wash * (1 - np.exp(-t*14)) * np.exp(-t*3.8)
    elif voice == 'qing':
        # A stone struck with a soft mallet: close modes beat on the open stroke.
        attack, release = .012, min(.31, duration*.38)
        sample = (.79*np.sin(phase) + .21*np.sin(phase*1.0023)) * np.exp(-t*.83)
        sample += .23*np.sin(phase*2.028) * np.exp(-t*2.1)
        sample += .095*np.sin(phase*3.27) * np.exp(-t*4.6)
    elif voice == 'pipa':
        attack, release = .0016, .04
        # Pick position, bridge buzz and slight inharmonicity change from finger to finger.
        strike = rng.uniform(.105, .19)
        phase += freq * rng.uniform(.0026, .0041) * (1-np.exp(-t*44))
        sample = np.zeros_like(t)
        for h in range(1, min(16, int(.44*RATE/freq)+1)):
            amp = np.sin(np.pi*strike*h) * (1.86/h**.84)
            sample += amp * np.sin(phase*h*(1+.000055*h*h)+h*.25) * np.exp(-t*(4.5+h*1.5))
        sample += .14*rng.normal(size=len(t))*np.exp(-t*116)
    elif voice in ('cello', 'fiddle', 'dizi'):
        # Articulation changes with bow length. The wind has a brighter dimo buzz
        # and a narrower, delayed vibrato rather than sharing the bowed spectrum.
        wind = voice == 'dizi'
        attack, release = min(duration*.23, .022 if wind else .043), min(duration*.34, .085)
        phase += freq*(.017*np.exp(-30*t)+.0011*np.sin(t*rng.uniform(28,35))*(1-np.exp(-6*t)))
        partials = {'dizi': (1,.32,.19,.12,.052,.028),
                    'fiddle': (.88,.59,.43,.3,.21,.14,.12,.08,.052,.041),
                    'cello': (.82,.72,.55,.45,.32,.24,.21,.16,.13,.11,.073,.06,.049,.04)}[voice]
        sample = np.zeros_like(t)
        for h, level in enumerate(partials, 1):
            if h*freq > .43*RATE: break
            sample += level*np.sin(phase*h+.33*h+.15*np.sin(t*(6+h)))
        if not wind:
            sample = .72*sample + .28*(np.sin(.997*phase+.4)+.58*np.sin(2.007*phase))
        air = signal.lfilter([.36, -.36], [1, -.51], rng.normal(size=len(t)))
        sample += (.057+.24*np.exp(-44*t))*air
        sample *= .83 + .13*np.sin(t*5.25) + .17*np.exp(-t*11)
    elif voice in ('gong', 'chime'):
        attack, release = .003, .18
        # Dispersive bronze compared with high, paired caravan bells.
        ratios = (1,1.48,2.12,2.67,3.96,5.63,7.91,9.32) if voice=='gong' else (1,2.014,2.59,4.07,5.92,7.11)
        phase += freq*.023*np.exp(-t*11)
        sample = sum(np.sin(phase*r)*np.exp(-t*(1.55+.55*i))/(1+.45*i)
                     for i,r in enumerate(ratios) if freq*r < .44*RATE)
    elif voice in ('flute', 'xiao', 'bow'):
        wind = voice != 'bow'
        attack, release = (.052, .10) if wind else (.14, .20)
        # A short rising portamento; the vibrato blooms after the attack.
        phase += freq * (.011 * np.exp(-t * 20) + .00082 * np.sin(t * 31) * (1 - np.exp(-t * 5)))
        harmonics = (.17, .078, .03) if wind else (.32, .235, .14, .072, .04, .026)
        sample = np.sin(phase)
        for i, gain in enumerate(harmonics, 2):
            sample += gain * np.sin(phase * i + .13 * i)
        if wind:
            breath = signal.lfilter([.28, -.28], [1, -.65], rng.normal(size=len(t)))
            sample += (.066 + .12 * np.exp(-t * 25)) * breath
        sample *= .87 + .11 * np.sin(t * 4.8) + .02 * np.sin(t * 32)
    elif voice in ('qin', 'lute', 'bass'):
        decay = {'qin': 1.8, 'lute': 3.6, 'bass': 1.28}[voice]
        phase += freq * .0038 * (1 - np.exp(-t * 27))
        sample = np.sin(phase)
        for i, gain in enumerate((.53, .36, .24, .15, .085, .047), 2):
            if freq * i < RATE * .43:
                sample += gain * np.exp(-t * (i - 1) * decay * .8) * np.sin(phase * i * (1 + i*i*.00004) + .45*i)
        sample = (sample + .064 * rng.normal(size=len(t)) * np.exp(-t * 90)) * np.exp(-t * decay)
    elif voice in ('bell', 'glass'):
        attack, release = .012, .35
        sample = np.zeros_like(t)
        ratios = (1, 2.008, 2.76, 4.13, 5.42) if voice == 'bell' else (1, 1.997, 3.002, 4.96, 6.04)
        for i, (ratio, gain) in enumerate(zip(ratios, (1, .45, .17, .096, .049))):
            sample += gain * np.sin(phase * ratio) * np.exp(-t * (.94 + i * .58))
    elif voice == 'pad':
        attack, release = duration*.29, duration*.36
        sample = .52*np.sin(phase*.998) + .48*np.sin(phase*1.002) + .16*np.sin(phase*2.001)
    else:
        attack = .002
        # Skin and shell decay separately. The quiet woody tap marks the offbeat.
        drum = voice == 'drum'
        sample = np.sin(phase + (11 if drum else 3) * (1 - np.exp(-t * 32)))
        sample += .35*np.sin(phase*1.54) + .145*rng.normal(size=len(t))*np.exp(-t*48)
        sample *= np.exp(-t*(7.5 if drum else 31))
    envelope = np.minimum(1, t/attack) * np.minimum(1, (duration-t)/release)
    return sample * np.sin(.5*np.pi*envelope)**2


# 大昭借雨: A B E | D——, heard from a different tonal centre at each stop.
# The four parts are through-composed; one character is still an eighth note.
RAIN_MAPS = (1, 11, 12, 38)

# The map suites have independent opening and answering phrases, not transpositions
# of a shared recording. The closing four bars develop the answer over a cadence.
MAP_THEMES = [
    # name, tempo, tonic, scale, lead, bass, 4-bar motif
    ('百家接梆',94,50,GONG,'flute','0243' '0030' '1433' '0430',
     '3465---. 2-3.5-32 1234--32 1---.013 '
     '3465--65 8-65.32- 2131--01 0---..35 '
     '6--.8653 4-246--. 5686-532 3---.235 '
     '3465---- 8-6-53.2 1231--.3 0-----..'),
    ('荒草行',102,57,YU,'lute','00230432','0-33.532 0..12-35 6-56-853 2-31.123'),
    ('驿窗红叶',78,57,GONG,'qin','02412030','2-3-53 1--.12 4-5-43 2---..'),
    ('雾锁青篁',71,60,ZHI,'flute','02413030','3---56 8-6-5- 3-.223 1---..'),
    ('剑埋黄土',69,50,YU,'bow','04010341','0--3..41 3---.201 0-45-3-- 1--..210'),
    ('药谷春溪',82,57,GONG,'flute','02310430','2-135- 6-5-32 1-2.53 5---..'),
    ('残钟过岭',63,52,ZHI,'bell','03401030','0-----.. 3--.5-63 2-3-1--- 0---.31-'),
    ('黑风寨旗',109,55,YU,'lute','02010432','03.123.5 4-321-01 3-303-35 66.5321-'),
    ('洛水烹茶',84,60,GONG,'qin','20341030','6-3532 3-1-02 3-5685 3-.2--'),
    ('孤崖望月',68,53,YU,'xiao','01430140','5---.31- 4-.31--- 0-23-4-5 3----.21'),
    ('击鼓借雨',78,52,YU,'bow','4030' '4123' '2443' '4210',
     '2354---. 3--.21-- 0-33.421 0-----.. '
     '2354--35 6---5-43 2-1.235- 3---..10 '
     '2.3.5... 4----.34 5-768-75 3---.532 '
     '2354---- 5--.321- 1-320--- 0----...'),
    ('隔江回桨',76,55,GONG,'xiao','3013' '3420' '4103' '3410',
     '1243-- 2--.10 1-32-1 3---.0 '
     '1243-- 4-654- 2--.32 0---.3 '
     '4564-- 6-531- 2-3-56 8--.53 '
     '6798-- 6-54-3 1-321- 0----.'),
    ('雪线回风',73,57,ZHI,'xiao','01403230','0--.52 3--.65 8---96 5--3--'),
    ('竹海浮梦',80,61,GONG,'glass','02310420','8--.65 3-568- 6--953 2-.3--'),
    ('石隙流光',65,54,ZHI,'qin','03140210','3-0-1--- 5--.312- 3--5-21- 0-----..'),
    ('墓道烛影',67,48,YU,'xiao','04012040','1---0-.. 3-10..13 4---.310 0---.14-'),
    ('鬼市夜灯',91,55,YU,'lute','04120430','4-.303 1-04-3 5-431- 3--.40'),
    ('听风短歌',90,57,ZHI,'flute','02340310','2-3-53.2 1--02-35 3-56.853 5--.32--'),
    ('寒潭旧舟',66,50,ZHI,'bow','04310230','0---5- 4-.321 3---25 1--.0-'),
    ('百草露',87,62,GONG,'qin','03142340','3-5.32 4-3.21 3-245- 6--.35'),
    ('荒冢磷火',70,49,YU,'bell','01040240','0-.14- 3---.1 0--.31 4--.10'),
    ('泽深夜雨',74,52,YU,'xiao','04120410','1-430--- 0--.31-0 4--.5-31 3---..04'),
    ('落星萤火',69,59,GONG,'glass','02341030','3-658- 9---65 3-.235 6-8---'),
    ('襄阳城头',98,53,ZHI,'bow','00230430','0-3-5--6 8-65-32- 3-12-356 5---.320'),
    ('经楼听钟',70,50,ZHI,'bell','03040230','0--.3--- 2-105--- 3--.2-13 0---.5--'),
    ('紫霄松涛',68,55,ZHI,'qin','03024230','0---3-5- 8-----65 3-.2--1- 0--.3---'),
    ('云台悬索',101,57,YU,'lute','03102430','3.536-53 21.033-5 8-656853 2-130-..'),
    ('金顶杜鹃',81,62,ZHI,'flute','02143030','6-8-65 3--235 8--653 1--.2-'),
    ('日照盐镜',76,53,GONG,'qin','02340210','2-0-3-56 5--.3265 3-.125-3 1----.03'),
    ('槐市长桌',96,55,GONG,'lute','03210430','3-53.1 235-65 3-21.3 0--.12'),
    ('长安上元',104,60,GONG,'flute','03420310','0-235-65 8-.653.2 3568-986 5--3521-'),
    ('关外驼铃',94,52,YU,'bow','01042340','0--13- 4-310- 3--5-4 1--.03'),
    ('冰窖藏春',64,53,YU,'qin','04102040','4--.3--- 0-1--.34 5--314-- 1---..30'),
    ('赤霞窑变',110,55,ZHI,'lute','03240130','03.56532 5-36.853 2-103-12 3-5-6--5'),
    ('墨崖水尺',85,51,YU,'qin','01402340','0-.143 1-.013 4-51.4 3--.10'),
    ('苍山分水',76,57,ZHI,'xiao','03042130','3-56.853 2---3-15 6-85.321 3--.20--'),
    ('半扇天门',69,54,GONG,'bow','04320340','0---2-35 6--.8532 5--68-96 8-----..'),
    ('云磬答人间',80,62,ZHI,'qing','0243' '0413' '2104' '0310',
     '3465-- 2--.32 4-56-4 3---.1 '
     '3465-- 6-8-64 1-46-5 3----. '
     '2-32.1 1--.34 5-653- 4--.65 '
     '3465-- 3-1-34 6-5-31 0----.'),
    ('丹霞入炉',72,60,GONG,'flute','04231030','6--.85 3---56 8-65-3 2--.15'),
    ('万剑浮云',76,52,YU,'bell','04302130','3--.158- 6--.4135 8---.615 3----.40'),
    ('雷泽引电',89,54,YU,'bow','04130210','0--.458- 3-146-53 5--498-6 4--.310-'),
    ('星陨天音',67,59,ZHI,'glass','04023410','8---3--- .2-5--6- 9-----86 5--.1---'),
    ('太虚无舟',60,62,GONG,'flute','04321430','5---89 6----. 3--565 2-----'),
    ('天门叩道',70,55,ZHI,'bow','03024030','0--3-68- 9---.853 6--.856- 3----.12'),
    ('墟中旧梦',64,57,GONG,'xiao','04302140','5---32 1--.53 6---85 3--.21'),
    ('云梦眠龙',73,55,ZHI,'qin','02431040','0-32..65 8--.6-53 2-.35-86 5---3---'),
    ('玉京十二楼',80,64,GONG,'glass','03240310','3-5689 8--.53 5-68-5 2---31'),
    ('仙湖照影',65,61,GONG,'flute','04231020','8---6- 5--.32 3--658 5-3---'),
    ('天工铸星',95,53,ZHI,'bell','00321430','03.538.6 5-321-03 5.68-965 3--.5-31'),
    ('归墟夜潮',61,51,YU,'xiao','04120340','0---4--5 6--.831- 3---.541 0-----..'),
]


def map_score(i, theme):
    name, bpm, root, mode, lead, bass, motif = theme
    if i in RAIN_MAPS:
        return (f'n{i}', bpm, root, mode, lead, bass, motif)
    a, b, c, d = motif.split()
    assert len({len(x) for x in (a,b,c,d)}) == 1, name
    def answer(bar, delta):
        return ''.join(str(max(0, min(9, int(x)+delta))) if x.isdigit() else x for x in bar)
    close = ('3--210--' if mode == YU else '2-1-0---') if len(a)==8 else '3-10--'
    reprise = (answer(c,1),answer(a,2),answer(b,-1),close)
    return (f'n{i}',bpm,root,mode,lead,bass,' '.join((a,b,c,d,*reprise)))


# Sixteenths: D = deep stroke, M/m = alternating heads, x = rim, . = rest.
DRUMS = {
    'battle': ('D..mM.x.D.m.M..x', 'D.x.M..m..D.M.m.', 'D.m.D.x.M..mD.x.', 'D...M.m.D.x.Mmmm'),
    'boss': ('D..M..D..M..D.x.', 'D..M..D.m.M.D..m', 'D.mM..D..M.mD.M.', 'D..M..D.D.m.MmMm'),
    'cloudBattle': ('D.x.M.D..mx.', 'D..mM.D.x.M.', 'D.m.M.x.D.m.', 'D.x.D.M.Mmmm'),
    'cloudBoss': ('D...m.M.D..m..M.', 'D..m..D.M..mD.x.', 'D.m.D.M.D..M..Mm', 'D...D.m.MmDmMmMm'),
}


def play_battle(add, title, bars, bass, lead, beats, beat):
    sky = title.startswith('cloud')
    boss = title in ('boss', 'cloudBoss')
    # Melodic hand-offs leave gaps for the countermelody, rather than doubling
    # every lead note. The bridge reduces to a heartbeat, then rebuilds.
    solos = (lead, 'dizi' if lead != 'dizi' else 'fiddle', 'pipa', lead)
    low = {'battle': (0, .75, 1.5, 2, 2.75, 3.5), 'boss': (0, .75, 1.5, 2.25, 3),
           'cloudBattle': (0, .5, 1.5, 2.5), 'cloudBoss': (0, 1, 1.5, 2, 2.75, 3.5)}[title]
    for bar, text in enumerate(bars):
        part, i = divmod(bar, 8)
        at, base = bar*beats, int(bass[bar])-10
        thin = part == 2 and i < 4
        solo = solos[part]
        if part == 3 and i >= 4: solo = 'fiddle' if lead == 'pipa' else 'dizi'
        rhythm = DRUMS[title][3 if i in (3,7) else (bar+part)%3]
        assert len(rhythm) == beats*4
        for j, hit in enumerate(rhythm):
            if hit == '.' or (thin and j not in (0,6,8,12)): continue
            drum, hz, amp = {'D': ('war', 53 if boss else 67, .51 if boss else .43),
                             'M': ('skin', 103, .32), 'm': ('skin', 142, .205),
                             'x': ('rim', 287, .14)}[hit]
            t = at+j*.25
            add(drum, hz, t, .78/beat if hit=='D' else .36/beat, amp, 0 if hit=='D' else (-.29 if j%2 else .23))
            if hit == 'D' and (j == 0 or (boss and part==3)):
                add('skin', 121, t+.035, .52, .26, -.16)
        if i == 7:
            for j in range(4): add('skin', 168, at+beats-1+(j+.5)*.25, .29, .085+.023*j, .34)
        if boss and i in (0,4): add('gong', base+3, at+.04, 4, .104, -.28)
        for j, pos in enumerate(low):
            if thin and j: continue
            step = 3 if j==len(low)-1 else 5 if j==2 and i%2 else 0
            add('cello', base+step, at+pos, beats*.86 if thin else (.58 if j==0 else .36),
                .255 if j==0 else .174, -.1)
        if not thin:
            add('fiddle', base+8, at+.04, beats*.82, .092 if sky else .084, .33)
            if part in (1,3): add('cello', base+5, at+beats/2, beats*.48, .103, -.37)
        if sky:
            add('pad', base+10, at-.46, beats+1, .113, -.39)
            for j in ((0,1.5,2.5) if beats==3 else (0,.75,2.5,3.25)):
                add('glass', base+(15 if j==0 else 18 if j<2 else 13), at+j, 1.4, .074, .55 if i%2 else -.53)
        # A five-finger wheel is a burst, not metronomic tremolo on every note.
        def wheel(degree, t, length, level):
            count = max(3, round(length*beat*12.6))
            for finger in range(count):
                amp = (1,.69,.76,.66,.87)[finger%5]
                add('pipa', degree, t+finger*length/count, .22, amp*level, -.29)
        if solo != 'pipa':
            wheel(base+8 if i%2 else base+10, at+(beats-1 if i%2 else .5), .94, .124 if not thin else .082)
            add('pipa', base+5, at, .65, .166, -.32)
        elif not thin:
            add('fiddle', base+10, at+.3, beats-.38, .132, .25)
        for j, sym in enumerate(text):
            if not sym.isdigit(): continue
            size = 1
            while j+size<len(text) and text[j+size]=='-': size+=1
            degree = int(sym) + (5 if solo=='dizi' and title=='boss' else 0)
            t = at+j*.5
            if solo=='pipa' and size>=2:
                wheel(degree, t, size*.49, .225)
            else:
                if size>=3 and i in (2,4,6): add('pipa', degree-1, t-.13, .15, .154, -.32)
                add(solo, degree, t, size*.495, .258 if solo=='pipa' else .221, .09)


def play_rain(add, place, bars, bass, lead, beats):
    # The signal returns after four bars and after the bridge. On the terrace
    # the bridge separates the knocks, withholding D until the next downbeat.
    for i, text in enumerate(bars):
        at, base = i*beats, int(bass[i])-5
        call = i in (0, 4, 12)
        side = -.38 if i % 2 == 0 else .38
        add('pad', base, at-.42, beats+.94, .105, -.23)
        add('pad', base+3, at-.26, beats+.67, .068, .29)
        if place == 1:
            # Neighbours pass three knocks across the street; a flute finishes.
            add('bass', base, at, 2.8, .134)
            if not call:
                for pos, step in ((.5, 3), (2, 5), (2.5, 8 if i%2 else 7)):
                    add('qin', base+step, at+pos, .72, .087, side)
                if i%4 == 3:
                    add('clapper', 3, at+3, .36, .105, -side)
            solo = 'qin' if 5 <= i <= 7 else lead
        elif place == 12:
            # In 6/8 the fourth note is the pull of the opposite oar.
            for j, pos in enumerate((0, 1.5)):
                add('oar', base+(3 if j else 0), at+pos, 1.3, .154, .43 if j else -.43)
                add('qin', base+(5 if j else 0), at+pos, 1.24, .115, -side)
            if not call:
                add('qin', base+3, at+1, .72, .08, side)
                add('qin', base+(7 if i%2 else 8), at+2.5, .87, .068, side)
            solo = 'qin' if 8 <= i <= 10 else lead
        elif place == 11:
            add('pad', -5, at-.57, beats+1.2, .083)
            if not call and i not in (8, 9):
                add('war', 62, at, 1.3, .169)
                if i%2 == 0:
                    add('skin', 108, at+2.75, .6, .115, -.24)
                add('qin', base+3, at+2, 1.75, .109, side)
            solo = 'xiao' if 8 <= i <= 11 else lead
        else:  # 蓬莱坊: leave space around the stone, then answer an octave below.
            add('pad', base+5, at-.35, beats+.9, .057, .42)
            add('qin', base, at, 1.75, .126, -.24)
            if not call:
                add('qin', base+3, at+1, .9, .082, side)
                add('qing', base+5, at+2.5, 1.52, .068, -side)
            solo = 'flute' if 5 <= i <= 11 else lead

        for j, digit in enumerate(text):
            if not digit.isdigit(): continue
            size = 1
            while j+size < len(text) and text[j+size] == '-': size += 1
            degree, when = int(digit), at+j*.5
            short = (call and j < 3) or (place == 11 and i == 8)
            answer = (call and j == 3) or (place == 11 and i == 9 and j == 0)
            voice, length, pan = solo, size*.485, .11
            if short:
                length = .34
                if place == 1:
                    add('clapper', degree+5, when, .4, .217, (-.48, .39, -.22)[j])
                    voice = 'lute'
                elif place == 12 and j:
                    add('oar', degree-5, when, .45, .164, -.35)
                elif place == 11:
                    add('skin', degree*12+78, when, .46, .226, side*.6)
                elif place == 38:
                    pan = (.46, 0, -.46)[j]
            if answer:
                if place == 11:
                    add('war', 67, when, 1.56, .294)
                    add('gong', degree-5, when+.03, 3.4, .088, -.29)
                elif place == 38:
                    add('flute', degree-5, when+.07, length, .13, -.29)
                    length += 1.1
                elif i == 12:
                    add('bow', degree-5, when+.06, length, .093, -.32)
            add(voice, degree, when, length, .224 if answer else .198, pan)


def render(index, title, bpm, root, mode, lead, bass, melody, *, out=OUT):
    rng = np.random.default_rng(81221 + 37*index)
    place = int(title[1:]) if title[1:].isdigit() else 0
    cloud = title.startswith('cloud') or place >= 38
    battle = title in BATTLES
    rain = place in RAIN_MAPS
    if place == 34: mode, lead = (0,1,4,7,10), 'pipa'
    if place == 24: lead = 'fiddle'
    if place == 41: lead = 'fiddle'
    dark = title in ('night', 'dungeon', 'cloudRuin', 'spire') or place in (5,7,10,11,15,16,17,21,22,33,40,41,42,50)
    bars = melody.split()
    assert len(bars) == len(bass) and len(set(map(len,bars))) == 1, title
    beats = len(bars[0]) / 2
    beat = 60 / bpm
    rounds = 1 if battle or rain else (2 if place else 3)
    n = round(RATE * len(bars) * beats * beat * rounds)
    mix = np.zeros((n,2))

    def add(voice, degree, when, length, level, pan=0):
        octave, step = divmod(degree, 5)
        frequency = 440 * 2 ** ((root + mode[step] + 12*octave - 69) / 12)
        if voice in ('drum','war','skin','rim'): frequency = degree
        if voice == 'wood': frequency = 580 + 21*degree
        if voice in ('glass', 'bell'): length += 1.8 / beat
        if voice in ('qin', 'bass', 'lute'): length += .46 / beat
        if voice == 'pipa': length += .22 / beat
        wave = note(voice, frequency, length*beat, rng)
        jitter = .003 if battle else .012
        start = round(RATE * (when*beat + rng.uniform(-jitter,jitter) + (.009 if battle else 0))) % n
        gain = level * rng.uniform(.9,1.04) * np.sqrt([1-pan,1+pan])
        m = min(n-start,len(wave))
        mix[start:start+m] += wave[:m,None] * gain
        if m < len(wave): mix[:len(wave)-m] += wave[m:,None] * gain

    if title in BATTLES:
        if len(bars) != len(bass) or len(bars) not in (24,32) or len(set(map(len,bars))) != 1:
            raise ValueError(f'{title}: a complete, paired 3+1 or 4+1 battle suite is required')
        play_battle(add, title, bars, bass, lead, beats, beat)
    elif rain:
        play_rain(add, place, bars, bass, lead, beats)

    for section in range(rounds) if not (battle or rain) else ():
        for i, text in enumerate(bars):
            start = (section*len(bars)+i)*beats
            base = int(bass[i])-5
            strong = i in (0,4)
            # Low strings and open fifths. The celestial ensemble floats above the pulse.
            add('pad',base,start-.68,beats+1.45,.123 if cloud else .078,-.25)
            add('pad',base+3,start-.32,beats+1.25,.093 if cloud else .057,.32)
            if cloud:
                add('pad',base+7,start-.22,beats+1.05,.064,-.46)
                if not battle and i%2==0: add('glass',base+15,start+.125,2.4,.064,.55)
            if not cloud:
                add('bass',base,start,beats*.92,.17,-.05)
            # Local rhythms replace the generic accompaniment, not the music player.
            if place == 32:  # 玉门关: paired caravan bells and a swaying hoof pattern
                add('chime',base+12,start+.08,1.45,.105,-.36)
                add('chime',base+15,start+1.6,1.24,.076,.31)
                for pos in (0,.33,1.5,1.86): add('wood',-6,start+pos,.29,.074,.1)
            elif place == 34:  # 赤霞峰: western border frame drum, 3+3+2
                for pos in (0,1.5,3):
                    add('skin',112,start+pos,.64,.19 if pos==0 else .12,-.2)
                    add('rim',245,start+pos+.5,.27,.065,.38)
            elif place == 41:  # 雷泽: uneven kettledrum rolls under the electric strings
                for j in range(5 if i%2 else 2):
                    add('war',52+j*4,start+.18*j,1.25,.22-.024*j,.12)
            elif place == 49:  # 天工炉: alternated heavy and light bronze strikes
                add('gong',base,start,2.4,.145,-.3)
                for pos in (1,2.5,3): add('rim',347,start+pos,.43,.102,.33)
            elif place == 24:  # 襄阳城: measured garrison march
                for pos in (0,2,2.75,3.5): add('skin',89,start+pos,.95,.18 if pos==0 else .104,.08)
            elif place == 25:  # 少林藏经阁: antiphonal temple blocks
                add('wood',-9,start+1,.4,.084,-.33)
                if i%2==0: add('gong',base,start,3.9,.095,.27)
            elif title in ('journey','road') or place in (2,3,8,18,27,30,31):
                add('drum',88,start,1,.145,0)
                add('wood',i%3,start+1,.48,.062,.3)
                if i%2: add('wood',3,start+3.5,.35,.049,.45)
            elif title in ('night','spire','dungeon') and i%2==0:
                add('drum',56,start,1.7,.25,0)
                add('wood',-2,start+.75,.5,.041,-.47)

            # Counter-figure, then a single answering instrument at the phrase break.
            strings = 'glass' if cloud else 'lute' if battle or title=='road' else 'qin'
            fig = (0,3,5,7,8,5,3,5) if section%2==0 else (5,3,7,5,8,7,5,3)
            for j in range(len(text)):
                if not battle and j%2 and (dark or section!=1): continue
                if cloud and not battle and j not in (0,3,5,7): continue
                if dark and j not in (0,4,6): continue
                when=start+j*.5
                add(strings,base+fig[j]+(5 if cloud else 0),when,.84,.061 if cloud else .122,.47 if i%2 else -.44)
            if strong or i==6:
                add('bell' if cloud else 'qin',base+10,start+.04,1.82,.116,.48)
            if i%2==1:
                add('glass' if cloud else 'qin',base+8,start+beats-.75,1.65,.085,-.54)
                add('glass' if cloud else 'qin',base+10,start+beats-.5,1.8,.082,-.48)
            # Alternating solo and response, with grace notes only at the top of a phrase.
            solo=lead
            if section==1 and i<4:
                solo='glass' if cloud and lead!='glass' else 'flute' if cloud else 'qin' if lead!='qin' else 'xiao'
            if section==2 and i>=4 and lead in ('lute','qin','bell'): solo='bow' if battle else 'flute'
            for j, symbol in enumerate(text):
                if not symbol.isdigit(): continue
                size=1
                while j+size<len(text) and text[j+size]=='-': size+=1
                degree=int(symbol)+(5 if solo=='flute' and root<=55 else 0)
                at=start+j*.5
                if j==0 and i in (2,6) and not dark:
                    add('qin',degree-1,at-.115,.22,.12,-.19)
                add(solo,degree,at,size*.485,.265 if battle else .205,-.12 if section%2==0 else .14)
                if section==rounds-1 and i<6 and size>=2:
                    add('glass' if cloud else 'qin',degree+5,at+.058,1.35,.058,.36)
                if solo=='lute' and size>=3:
                    for r in range(1,size*2): add(solo,degree,at+r*.25,.35,.092,.1)

    # Circular room response: late reflections from the last bar feed the opening bar.
    tail = 2.85 if cloud else 1.85 if dark else 1.18
    dry=mix.copy()
    for ch in (0,1):
        size=round(tail*RATE)
        t=np.arange(size)/RATE
        impulse=rng.normal(size=size)*np.exp(-6*t/tail)
        impulse[:round(.028*RATE)]=0
        impulse=signal.lfilter([.26],[1,-.74],impulse)
        impulse*= (.34 if cloud else .19)/np.linalg.norm(impulse)
        reflection=signal.fftconvolve(dry[:,ch]*.68+dry[:,1-ch]*.32,impulse)
        mix[:,ch]+=reflection[:n]
        mix[:len(reflection)-n,ch]+=reflection[n:]
    mix+=np.roll(dry[:,::-1],round(beat*.75*RATE),axis=0)*(.165 if cloud else .079)
    if battle:
        # A linked, circular 180 ms bus envelope keeps the skin transients but
        # reduces large jumps between the bridge and full ensemble. No hard clip.
        from scipy.ndimage import uniform_filter1d
        power = np.mean(mix*mix, axis=1)
        body = uniform_filter1d(power, round(.18*RATE), mode='wrap')
        mix *= (np.mean(power)/(.25*np.mean(power)+body[:,None]))**.18
        mix = .806*np.tanh(mix * (.235 / np.sqrt(np.mean(mix**2))))
    else:
        mix=np.tanh(mix * (.158 / np.sqrt(np.mean(mix**2))))
    if rain:
        # Soften stick/breath noise without resetting the filter at the loop.
        lowpass = signal.butter(4, 3200, fs=RATE, output='sos')
        wrapped = np.pad(mix, ((128,128), (0,0)), mode='wrap')
        mix = signal.sosfiltfilt(lowpass, wrapped, axis=0)[128:-128]
    mix*=min(1,.82/np.abs(mix).max())
    # Suppress short Vorbis boundary transients without adding silent bars.
    if rain:
        # Cut in the last rest, before the first knock and the player's fade-in.
        mix = np.roll(mix, round(.18*RATE), axis=0)
    edge=np.sin(np.linspace(0,np.pi/2,384 if rain else 120))**2
    mix[:len(edge)]*=edge[:,None];mix[-len(edge):]*=edge[::-1,None]
    dest=out/(title+'.ogg')
    # Bound the encoder's working buffer on Windows, even for long loops.
    with sf.SoundFile(dest,'w',RATE,2,format='OGG',subtype='VORBIS',compression_level=.55) as ogg:
        for first in range(0,n,8192):
            ogg.write(mix[first:first+8192])
    print('%-13s %5.1fs  %5d KiB' % (title,n/RATE,dest.stat().st_size//1024),flush=True)


if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--maps-only', action='store_true', help='只制作五十处地图的独立配乐')
    args = parser.parse_args()
    if not args.maps_only:
        for index, score in enumerate(SCORES):
            render(index,*score)
    assert len(MAP_THEMES) == len({row[-1] for row in MAP_THEMES}) == 50
    for i, theme in enumerate(MAP_THEMES, 1):
        render(100+i, *map_score(i, theme))

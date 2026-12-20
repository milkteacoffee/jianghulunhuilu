#!/usr/bin/env python3
"""node/n1 · 落霞镇。原创矢量笔形在本机栅格化，固定种子，透明底，无外部素材。
python -B tools/ink_art/luoxia.py new_master.png  # 只新建，不覆盖
"""
import argparse
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

S = 6
INK = '#0c2022'
GOLD = '#d6af67'
PAPER = '#fff1c9'
rng = random.Random(907)
canvas = Image.new('RGBA', (384*S, 256*S))
brush = ImageDraw.Draw(canvas)


def coords(points):
    return [(round(x*S), round(y*S)) for x, y in points]


def line(points, col=INK, width=1):
    brush.line(coords(points), fill=col, width=round(width*S), joint='curve')


def fill(points, col, edge=None, width=1):
    brush.polygon(coords(points), fill=col)
    if edge:
        line(points+[points[0]], edge, width)


def oval(x, y, rx, ry, col):
    brush.ellipse(coords([(x-rx, y-ry), (x+rx, y+ry)]), fill=col)


def mix(a, b, t):
    return tuple(i+(j-i)*t for i, j in zip(a, b))


def arc(a, control, b):
    return [mix(mix(a, control, t/16), mix(control, b, t/16), t/16) for t in range(17)]


# 石青皴面。每座峰单独分阳面、折面与背阴，轮廓用短锋破开。
def peak(x, y, w, h, tones):
    def p(u, v):
        return x+w*u, y+h*v
    profile = [(-.98, 1), (-.83,.75), (-.73,.72), (-.54,.39), (-.40,.35),
               (-.26,.12), (-.1,.09), (0,0), (.11,.035), (.23,.27), (.43,.38),
               (.58,.66), (.73,.7), (1,1)]
    rim = [p(*uv) for uv in profile]
    fill(rim, tones[1], INK, 1.5)
    fold = [(0,0), (-.04,.22), (.05,.33), (-.16,.59), (-.2,1)]
    fill([p(*uv) for uv in profile[7:]+fold[:0:-1]], tones[2])
    for points, color in [([(-.98,1),(-.54,.39),(-.26,.12),(0,0),(-.39,.62)], 0),
                          ([(0,0),(.11,.035),(.43,.38),(.35,.66),(.2,.41)], 1),
                          ([(-.73,.72),(-.40,.35),(-.52,.77)], 1),
                          ([(-.04,.22),(-.23,.37),(-.38,.66)], 0),
                          ([(.05,.33),(.28,.69),(-.16,.59)], 1)]:
        fill([p(*uv) for uv in points], tones[color])
    for a, b in zip(rim[:7], rim[1:8]):
        line([a, b], '#e8cf8b', .85)
        for _ in range(8):
            xx, yy = mix(a, b, rng.random())
            length = rng.uniform(.03, .22)*h
            line([(xx, yy), (xx-length*.33, yy+length*.64), (xx-length*.63, yy+length)],
                 rng.choice((tones[1], tones[0], '#afbb86')), rng.uniform(.3, 1))
    for u, v in [(.1,.06), (.19,.35), (.37,.41), (-.26,.32), (.49,.61)]:
        for j in range(4):
            line([p(u+j*.018, v+j*.016), p(u+j*.015-.03,v+.11), p(u+j*.02-.09,v+.20)],
                 tones[2], .64)


def bough(x, y, size, autumn=False):
    colors = ('#693f27','#a5512c','#dd8b38','#f6c862') if autumn else ('#0c2727','#19443c','#467353','#94a45b')
    for i in range(3):
        dx = x + (i-1)*size*.55
        dy = y + abs(i-1)*size*.13
        oval(dx, dy, size*.58, size*.32, colors[0])
        for _ in range(28):
            xx = dx+rng.uniform(-.58,.58)*size
            yy = dy+rng.uniform(-.4,.18)*size
            tint = colors[min(3, max(0, int(1.2-5*(yy-dy)/size)))]
            line([(xx,yy), (xx+size*rng.uniform(.04,.24),yy-rng.uniform(0,.13)*size)], tint, size*.095)


def pine(x, y, s, d=1):
    def p(u,v):
        return x+u*s*d, y+v*s
    fill([p(u,v) for u,v in [(-3,0),(2,-15),(-6,-24),(-3,-42),(-2,-25),(6,-15),(3,0)]], INK)
    line([p(-2,0),p(3,-15),p(-4,-24),p(-3,-36)], '#b0894d', s)
    for a,b,u,v,r in [(3,-14,18,-20,12),(-3,-23,-18,-23,11),(-4,-29,9,-35,10),(-4,-35,-11,-38,8),(-3,-42,-3,-45,8)]:
        line([p(a,b), p(u,v+4), p(u,v)], INK, 2*s)
        bough(*p(u,v),r*s)


# 建筑的正面向右下倾，侧墙向右上退。檐口的瓦垄从脊线向外扇开。
def roof(x, y, w, hero=False):
    def p(u,v):
        return x+u*w, y+(v+.095*u)*w
    def ridge(t):
        u = 2*t-1
        return p(.075+.285*u, -.234-.042*u**6)
    def eave(t):
        u = 2*t-1
        return p(.5*u, -.038*u*u-.071*u**8)
    def tile(t, f):
        a,b = mix(ridge(t),eave(t),f)
        return a, b+w*.025*math.sin(math.pi*f)
    def across(f):
        return [tile(i/60, f) for i in range(61)]
    front = across(1)
    back = p(.595,-.167)
    edge = [*front,back]
    depth = .040*w
    fill(edge+[(a,b+depth) for a,b in edge[::-1]], '#3a201b', INK, .014*w)
    line([(a,b+depth*.7) for a,b in edge], '#b26635', .008*w)
    for j in range(1,20):
        a,b = eave(j/20)
        line([(a,b), (a-1,b+depth*.76)], '#e79949', .012*w)
    fill(across(0)+front[::-1], '#20535b', INK, .015*w)
    fill([ridge(1),back,eave(1)], '#112e35', INK, .015*w)
    fill([ridge(0),eave(0),p(-.18,-.10)], '#5d9188')
    fill(across(.53)+front[::-1], '#123940')
    line(across(.11), '#6b9e91', .024*w)
    line(across(.41), '#437c7d', .040*w)
    count = 34 if hero else 18
    for j in range(1,count):
        t = j/count
        points = [tile(t, i/8) for i in range(9)]
        line(points, '#0f3035', w*.008)
        line([(a-w*.004,b) for a,b in points[1:]], rng.choice(['#467b79','#65968a','#376268']), w*.005)
        oval(*eave(t), w*.008,w*.008, '#81a485')
    for j in range(6):
        line([ridge(1),mix(eave(1),back,j/6)], '#335d61', w*.005)
    line(edge, INK, .017*w)
    line(front, '#d8aa5f', .008*w)
    line([ridge(0),eave(0)], '#b7b583', .012*w)
    line([ridge(1),eave(1)], '#73a092', .011*w)
    line(across(0), INK, .029*w)
    line(across(0), '#c19150', .014*w)
    line([(a,b-.007*w) for a,b in across(0)], PAPER, .006*w)
    for t, d in [(0,-1),(1,1)]:
        for a,b in [ridge(t),eave(t)]:
            tip = [(a-d*.02*w,b+.017*w), (a+d*.024*w,b-.035*w), (a+d*.012*w,b+.012*w)]
            fill(tip, GOLD, INK, w*.008)
            line(tip[:2], PAPER, w*.006)


def wall(x, y, w, h, depth, color, shade):
    def p(u,v):
        return x+u, y+v+.095*u
    a,b,c,d = p(-w/2,-h),p(w/2,-h),p(w/2,0),p(-w/2,0)
    fill([a,b,c,d],color,INK,1.6)
    fill([b,(b[0]+depth,b[1]-.48*depth),(c[0]+depth,c[1]-.48*depth),c],shade,INK,1.6)
    return p


def house(x, y, w):
    p = wall(x,y,.75*w,.39*w,.22*w,'#f6dcaa','#698478')
    for j in (-.25,-.055,.155):
        fill([p(j*w,-.24*w),p((j+.097)*w,-.24*w),p((j+.097)*w,-.095*w),p(j*w,-.095*w)], INK)
        line([p((j+.032)*w,-.227*w),p((j+.032)*w,-.12*w)], '#f4b259',.027*w)
    line([p(-.37*w,-.29*w),p(.37*w,-.29*w)], '#975134',.048*w)
    line([p(-.37*w,-.025*w),p(.37*w,-.025*w)], '#746745',.05*w)
    roof(x,y-.35*w,w)


def lantern(x,y,r):
    line([(x,y-2.7*r),(x,y+2*r)], '#65291b', .26*r)
    line([(x,y+r),(x,y+2.3*r)], '#cb4120', .18*r)
    for f in [-1,1]:
        line([(x-.58*r,y+r*f),(x+.58*r,y+r*f)], INK, .46*r)
        line([(x-.52*r,y+r*f),(x+.52*r,y+r*f)], '#ffcd57', .22*r)
    oval(x,y,1.16*r,1.06*r, INK)
    oval(x,y,r,.99*r,'#a2261e')
    oval(x-r*.12,y-r*.055,r*.82,.94*r,'#ed4020')
    oval(x-r*.23,y-r*.12,r*.46,.79*r,'#ff812d')
    oval(x-r*.38,y-r*.29,r*.17,.46*r,'#ffdd78')


def gate():
    p = wall(193,225,121,74,31,'#f5d39c','#4b625c')
    for i in range(105):
        u,v = rng.uniform(-59,51),rng.randint(-10,-1)*5
        line([p(u,v),p(u+7,v)], rng.choice(('#dda86e','#ffe7b1','#edbd84')), .65)
    for j in range(5):
        line([p(62+j*5,-53-j*2),p(62+j*5,-3-j*2.9)], '#374f4e',1.5)
    for s in [-1,1]:
        u = s*56
        line([p(u,-58),p(u,-5)],'#7d4531',6)
        line([p(u-2,-58),p(u-2,-6)], '#ce703d',1.8)
        line([p(s*26,-4),p(s*60,-4)], '#685744',7.2)
        line([p(s*26,-8),p(s*60,-8)], '#b88652',1.4)
    for radius, shift, color in [(28,0,'#925639'),(25.7,0,'#ffecab'),(23.7,0,'#442822'),(20,3,INK)]:
        top = [p(shift-radius*math.cos(j*math.pi/36),-22-radius*math.sin(j*math.pi/36)) for j in range(37)]
        fill([p(shift-radius,0),*top,p(shift+radius,0)],color)
    for i in range(11):
        a = math.pi*i/10
        line([p(r*math.cos(a),-22-r*math.sin(a)) for r in [24,28]],'#9c693e',1)
    line([p(-60,-58),p(60,-58)], '#8e3822', 12)
    line([p(-60,-53),p(60,-53)], '#633324', 3)
    line([p(-60,-55),p(60,-55)], GOLD, 1.4)
    q = wall(196,128,94,44,18,'#742d20','#40231c')
    for u in (-36,-12,12,36):
        fill([q(u-8,-30),q(u+8,-30),q(u+8,-4),q(u-8,-4)], '#ffcd69', INK,2)
        for i in [-5,0,5]:
            line([q(u+i,-30),q(u+i,-4)],'#7e3e25',1.5)
        line([q(u-8,-19),q(u+8,-19)], '#8e3e20',1.5)
    for u in [-47,-24,0,24,47]:
        line([q(u,-29),q(u,0)],'#cc542b',3)
        line([q(u-1,-29),q(u-1,0)],GOLD,1)
    roof(196,99,143,True)
    roof(193,156,177,True)
    for u in (-42,42):
        lantern(*p(u,-36),10)
    # 门额只留菱形铜饰，绝无题字。
    fill([p(0,-64),p(7,-58),p(0,-52),p(-7,-58)],'#824124',GOLD,1.7)
    oval(*p(0,-58),1.7,1.7,PAPER)


def rock(x,y,w,h):
    def p(u,v):
        return x+u*w,y+v*h
    a,b,c,d,e,f,g = [p(*uv) for uv in [(0,.3),(.25,.03),(.78,0),(1,.3),(.86,.84),(.38,1),(.08,.65)]]
    m = p(.43,.4)
    fill([a,b,c,d,e,f,g], '#193b39', INK,1.4)
    fill([a,b,c,d,m], '#9b9e6b')
    fill([a,m,f,g], '#577267')
    fill([m,d,p(.67,.5),f], '#315552')
    line([a,b,c], '#ecc57b',1.1)
    line([a,m,d], '#bda669',1)
    for i in range(4):
        t = rng.random()
        line([mix(a,m,t),mix(g,f,t*.8)],'#35514d',.63)


def paint():
    peak(199,39,91,92,('#bad297','#79a68b','#447978'))
    peak(297,56,56,91,('#98b686','#558c7f','#2b6063'))
    peak(130,15,81,126,('#a6ba76','#5b9481','#245761'))
    peak(91,53,70,110,('#91aa6a','#477e69','#1c4948'))
    peak(316,86,47,86,('#719666','#367064','#1a4744'))
    fill([(18,177),(57,133),(251,102),(361,157),(351,188),(268,217),(162,223),(54,199)],'#153934')
    for i in range(16):
        bough(60+17*i,133+rng.uniform(-8,8),17,i in (3,12,14))
    house(116,148,76)
    house(283,156,87)
    pine(47,176,1.12,-1)
    pine(334,168,1.36)
    house(59,185,64)
    house(107,197,83)
    house(310,190,72)
    for x,y,w,h in [(18,174,60,24),(55,187,74,30),(90,200,87,28),(266,182,77,30),(320,168,49,25)]:
        rock(x,y,w,h)
    wall(92,203,100,20,18,'#e5bf82','#527166')
    roof(92,185,103)
    wall(289,208,90,23,15,'#ad9a6c','#52655b')
    roof(289,186,100)
    for x,y in [(38,174),(78,180),(312,171),(339,172)]:
        bough(x,y,18,True)
    gate()
    pine(100,210,.92,-1)
    pine(298,212,.76)
    for x,y,w,h in [(21,182,48,24),(66,201,59,19),(110,213,55,19),(247,218,49,22),(282,203,57,21),(317,182,45,24)]:
        rock(x,y,w,h)
        bough(x+w*.35,y-1,w*.29)
    for x,y in [(40,192),(71,210),(119,215),(275,221),(321,200),(340,194)]:
        bough(x,y,9,True)
    for x,y,w,h in [(132,223,29,10),(147,227,16,9),(225,231,38,11),(267,235,14,6),(64,218,16,7),(313,214,13,6)]:
        rock(x,y,w,h)
    # 独立的干笔砂粒，只落在已绘制的颜料上，透明区没有底纹。
    im = canvas.resize((1152,768),Image.Resampling.LANCZOS)
    grain = Image.frombytes('L', im.size, rng.randbytes(im.width*im.height)).point(lambda n: 119+n//15)
    rgb = ImageChops.add(im.convert('RGB'), Image.merge('RGB',(grain,grain,grain)), offset=-127)
    rgb.putalpha(im.getchannel('A'))
    return rgb


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    if args.output.suffix.lower() != '.png' or args.output.exists():
        parser.error('请指定新 PNG 文件名')
    pic = paint()
    with args.output.open('xb') as f:
        pic.save(f,'PNG', optimize=True)

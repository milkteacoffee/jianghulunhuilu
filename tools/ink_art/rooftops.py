#!/usr/bin/env python3
"""水畔人家 · 斜投影建筑小景。python -B tools/ink_art/rooftops.py"""
import base64
import itertools
import json
import math
import random
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter


OUT = Path(__file__).resolve().parents[2] / 'work' / 'watersidelife'
SIZE = (240, 210)
S = 5
INK, BLACK = '#152629', '#101e23'
PAPER, GOLD, BRASS = '#fff0bd', '#edb95c', '#ad6d32'
OAK, WOOD, BARK, DARK = '#d48a47', '#944729', '#572c24', '#321f22'
RED, LAC, VERM = '#c13622', '#751e24', '#fb6331'
JADE, MINT, PINE = '#218173', '#84c4a1', '#123f3c'
STONE, LIME, SHADOW = '#8b9788', '#e4d6ac', '#435858'
TILES = ('#122e39', '#235160', '#377777', '#76a79a', '#c4d5af')
CELADON = ('#0e3436', '#145651', '#278475', '#6eb495', '#d5dfab')
SLATE = ('#192532', '#263b49', '#435f6c', '#829b9b', '#d7cca8')
RUSH = ('#59301f', '#874626', '#ba7533', '#e4a94f', '#ffe191')
TIMBER = (BARK, OAK, WOOD)
CINNABAR = (LAC, VERM, RED)
MARBLE = (SHADOW, PAPER, '#c3b99b')
BAMBOO = ('#544021', '#ffe28c', '#c48e3b')
STEEL = ('#26333e', '#b5c8c1', '#566975')
rng = random.Random()


# 正面共用一组平行线。深度向量 (d, -.64d) 作用在纸面切变之前。
def xy(x, y):
    return round((x + 65)*S), round((y + 90 + .105*(x-110))*S)


def line(ps, c=INK, w=1):
    pen.line([xy(*p) for p in ps], c, max(1, round(w*S)), joint='curve')


def poly(ps, c, edge=INK, w=1.45):
    ps = list(ps)
    pen.polygon([xy(*p) for p in ps], c)
    if edge:
        line(ps + ps[:1], edge, w)


def rect(x, y, a, b, c, edge=INK, w=1.3):
    poly([(x,y), (a,y), (a,b), (x,b)], c, edge, w)


def oval(x, y, a, b, c, edge=None, w=1):
    u, v = xy(x,y)
    pen.ellipse((round(u-a*S), round(v-b*S), round(u+a*S), round(v+b*S)),
                fill=c, outline=edge, width=max(1, round(w*S)))


def mix(a, b, t):
    return tuple(i+(j-i)*t for i,j in zip(a,b))


def arc(a, m, b, n=14):
    return [mix(mix(a,m,i/n), mix(m,b,i/n), i/n) for i in range(n+1)]


def bend(a, m, b, c=INK, w=1):
    line(arc(a,m,b), c, w)


def shift(ps, x=0, y=0):
    return [(a+x,b+y) for a,b in ps]


def tone(a, b, t):
    return tuple(round(v) for v in mix(ImageColor.getrgb(a), ImageColor.getrgb(b), t))


def wash(x, y, a, b, top, bottom):
    for j in range(16):
        rect(x,y+(b-y)*j/16,a,y+(b-y)*(j+1)/16, tone(top,bottom,j/15), None)


def glow(x, y, radius, color='#ff921a', strength=75):
    lights.append((xy(x,y), round(radius*S), color, strength))


def beam(a, b, w, wood=TIMBER):
    # 深色勾边，窄阳棱，宽阴面。
    line([a,b], INK, w+1.6)
    line([a,b], wood[0], w)
    dx,dy = b[0]-a[0], b[1]-a[1]
    u,v = (-.17*w,0) if abs(dx)<abs(dy) else (0,-.17*w)
    line(shift([a,b],u,v), wood[2], w*.62)
    line(shift([a,b],u*2,v*2), wood[1], max(.55,w*.17))


def block(x, a, y, h, d, face=STONE, top=LIME, side=SHADOW):
    z = .64*d
    poly([(a,y),(a+d,y-z),(a+d,y+h-z),(a,y+h)], side)
    rect(x,y,a,y+h,face)
    poly([(x,y),(x+d,y-z),(a+d,y-z),(a,y)],top)
    line([(x+.3,y+.35),(a-.2,y+.35)], PAPER if top==LIME else GOLD, 1)


def steps(x, y, w, n=3, s=5, dx=6):
    for j in range(n):
        a=x-w/2-j*dx-2*j
        b=x+w/2-j*dx+2*j
        v=y+(j+1)*(.64*dx+s)-s
        block(a,b,v,s,dx)
        for k in range(2):
            u=rng.uniform(a+4,b-5)
            line([(u,v+s-.5),(u+.6,v+1),(u+4,v-2)],SHADOW,.65)
        line([(a+2,v+1.4),(a+w*.32,v+1.4)],'#bcbda1',.9)


def pillar(x, y, b, r=4, wood=TIMBER, foot=True):
    beam((x,y),(x,b),r*2,wood)
    for v in [y+3,b-8]:
        rect(x-r-.6,v,x+r+.6,v+2.6,wood[0],INK,.8)
        line([(x-r,v+.5),(x+r-.3,v+.5)],GOLD,1)
    if foot:
        block(x-r-1.5,x+r+1.5,b-4.6,5,2.4)
        rect(x-r-.4,b-6.6,x+r+.4,b-4.5,SHADOW,INK,.8)
        line([(x-r,b-6),(x+.5*r,b-6)],LIME,.9)


def rail(x, a, y, h=13, n=5, wood=TIMBER, rise=0):
    def p(t,v=0): return (x+(a-x)*t, y+t*rise+v)
    for v in (-h*.36,-h):
        beam(p(0,v),p(1,v),max(1.8,h*.22),wood)
    for i in range(n+1):
        t=i/n
        beam(p(t,1),p(t,-h-3),h*.26,wood)
        u,v=p(t,-h-3)
        oval(u,v,.19*h,.17*h,wood[1],INK,.85)
        if i<n:
            for dt in (.32,.68):
                line([p((i+dt)/n,-h+.6),p((i+dt)/n,-2)],wood[0],1.5)


def wall(x, a, y, b, d, face='#f1d599', side='#637b70', frame=TIMBER):
    block(x,a,y,b-y,d,face,face,side)
    z=.64*d
    poly([(x,y),(a,y),(a,y+17),(x+16,y+10),(x,y+20)],'#68422f' if face==WOOD else '#a27c55',None)
    poly([(a,y),(a+d,y-z),(a+d,y-z+18),(a,y+25)],'#283b3a',None)
    for i in range(1,int(d/6)):
        t=i*6
        line([(a+t,y-t*.64+14),(a+t,b-t*.64-2)],SHADOW,1.1)
    for v in (y+5,b-5):
        beam((a,v),(a+d,v-z),4,frame)
        beam((x,v),(a,v),5,frame)
    for u,v in [(a+d,-z),(x,0),(a,0)]:
        pillar(u,y+v,b+v,3.3,frame)


def window(x, y, w, h, n=3, lit=True):
    rect(x-2,y-1,x+w+2,y+h+2,DARK,INK,1.7)
    wash(x,y+1,x+w,y+h,'#ab431f' if lit else '#15272c','#ffdf7c' if lit else '#61867a')
    for i in range(n):
        u=x+(i+.5)*w/n
        line([(u,y+.5),(u,y+h)],BARK if lit else INK,.9)
        if lit:
            line([(u-1.4,y+h*.47),(u-1.4,y+h-2)],PAPER,1.1)
        if i:
            beam((x+i*w/n,y),(x+i*w/n,y+h),1.7)
    for v in (y+h*.34,y+h*.78):
        line([(x,v),(x+w,v)],DARK,1.4)
    beam((x-3,y+h+1),(x+w+3,y+h+1),3.2)
    if lit:
        glow(x+w*.47,y+h*.7,max(w,h)*.72,strength=35)


def doorway(x, y, b, w, closed=False):
    a=x-w/2
    rect(a,y,a+w,b,BLACK)
    if closed:
        wash(a,y+1,a+w,b,'#4c1920','#ac3622')
        for i in range(7):
            u=a+w*(i+.5)/7
            line([(u,y+2),(u,b-2)],'#792424',.84)
            for v in (y+6,b-8):
                oval(u,v,1.25,1.25,GOLD,DARK,.55)
        line([(x,y),(x,b)],DARK,2.4)
        for d in (-1,1):
            u=x+d*w*.18
            v=y+(b-y)*.51
            oval(u,v,4.5,4.6,BRASS,DARK,1.1)
            oval(u,v-1,2,2,GOLD)
            oval(u,v+3.5,3,3.8,DARK,GOLD,1.3)
    else:
        window(a+w*.28,y+5,.54*w,b-y-10,2)
        poly([(a,y),(a+w*.27,y+5),(a+w*.27,b-6),(a,b)],WOOD)
        line([(a+w*.21,y+6),(a+w*.21,b-5)],GOLD,1.1)
        rect(a+w*.77,y,a+w,b,BARK)
        oval(a+w*.18,(y+b)*.5,1.6,1.6,GOLD)
    for u in [a-2,a+w+2]:
        pillar(u,y-4,b,3.9,CINNABAR)
    beam((a-7,y-2),(a+w+7,y-2),6,CINNABAR)
    beam((a-3,b),(a+w+3,b),3.5)


def beast(x, y, s, d):
    def p(u,v): return (x+u*s*d,y+v*s)
    body=[(-6,0),(-1,-3),(-3,-7),(0,-5),(4,-6),(4,-3),(7,-5),(6,-9),(10,-12),(9,-5),(5,1),(-2,2)]
    poly([p(*q) for q in body],BRASS,INK,1.55)
    line([p(-4,-.4),p(0,-2.5),p(4,-1),p(8,-6),p(9,-10)],GOLD,1.1)
    oval(*p(1,-4),1*s,1*s,PAPER)


def bell(x,y,s=1):
    line([(x,y),(x,y+13*s)],INK,1.3*s)
    poly([(x-2*s,y+3*s),(x+2*s,y+3*s),(x+3.7*s,y+9*s),(x-3.7*s,y+9*s)],GOLD,INK,1.2)
    oval(x,y+9*s,3.7*s,1.4*s,BARK,INK,.7)
    line([(x-1*s,y+4*s),(x-1.6*s,y+8*s)],PAPER,1*s)
    line([(x,y+12*s),(x-.6*s,y+17*s)],RED,1.9*s)


# 曲面上的横向瓦当、径向筒瓦和垂脊分别取样，侧坡再单独压暗。
def roof(x, y, w, h, d, colors=TILES, ridge=.57, lift=.31, ornate=1):
    straw=colors==RUSH
    dark,shade,body,light,glint=colors
    thick=max(4.2,min(w*.055,8))
    def point(t,f):
        u=2*t-1
        a=(x+d*.54+ridge*w*.5*u,y-h-h*.12*u**6*(ridge>.1))
        b=(x+w*.5*u,y-h*lift*(.39*u*u+.61*u**8))
        X,Y=mix(a,b,f)
        return X,Y+h*.119*math.sin(math.pi*f)*(1-.32*abs(u))
    def course(f): return [point(i/48,f) for i in range(49)]
    left,right=point(0,1),point(1,1)
    back=(right[0]+d,right[1]-.62*d)
    peak=point(1,0)
    flank=arc(right,(right[0]+d*.6,right[1]-.05*d),back)
    edge=course(1)+flank[1:]
    poly(edge+shift(edge[::-1],y=thick),DARK,INK,2.1)
    line(shift(edge,y=thick*.79),WOOD,1.6)
    for i in range(1,int(w/5)):
        u,v=point(i/int(w/5),1)
        line([(u,v+1),(u+.5,v+thick*.8)], OAK if i%3 else GOLD,thick*.32)
    side=arc(peak,mix(peak,back,.54),back)
    poly(side+flank[::-1]+[point(1,i/12) for i in range(12,-1,-1)],dark,INK,2)
    for p in flank[1::2]:
        bend(peak,mix(peak,(p[0]-4,p[1]+3),.5),p,body,1)
    line(side,light,1.9)
    poly(course(0)+course(1)[::-1],body,INK,2)
    for j,c in enumerate((light,body,body,shade,shade,dark,dark)):
        poly(course(j/7)+course((j+1)/7)[::-1],c,None)
    for f in (.14,.36,.57,.76,.91):
        line(course(f),shade if f<.4 else dark,1)
        line(course(f+.026),light if f<.4 else body,.75)
    count=max(12,round(w/(2.3 if straw else 5.2)))
    for j in range(count+1):
        t=j/count
        f0=rng.uniform(.0,.48) if straw else 0
        f1=rng.uniform(.96,1.12) if straw else 1
        pts=[point(t,f0+(f1-f0)*k/10) for k in range(11)]
        line(pts,dark,2.5 if not straw else 1.9)
        color=rng.choice([light,body,light,glint if straw else body])
        line(shift(pts,x=-.76),color,rng.uniform(.9,1.7))
        i=rng.randint(1,6)
        line(shift(pts[i:i+2],x=-.92),glint if j%3==1 else light,.91)
        if not straw:
            u,v=point(t,1)
            oval(u,v,2.15,1.85,light,INK,.7)
            oval(u-.4,v-.2,.69,.7,glint)
    if not straw:
        line(shift(edge,y=-1.25),INK,1.2)
        line(shift(edge,y=2.25),GOLD,1.22)
    else:
        for f in (.21,.64):
            line(course(f),BARK,2.4)
            line(course(f-.018),GOLD,1)
    for i,k in ((0,-1),(1,1)):
        side=[point(i,j/16) for j in range(17)]
        line(side,INK,4.1)
        line(side,BRASS if ornate>1 else light,2.65)
        line(shift(side,y=-.8),PAPER if i==0 else glint,1)
        u,v=side[-1]
        if ornate:
            poly([(u-k*5,v+1),(u+k*1,v-2),(u+k*4,v-8),(u+k*4.6,v-2),(u+k*1,v+2)],GOLD,INK,1.25)
            if ornate>1:
                for f in (.76,.86):
                    a,b=point(i,f)
                    oval(a,b-2.5,1.75,2.25,GOLD,INK,.77)
                bell(u-k*2,v+thick,.77)
    if ridge>.1:
        crest=course(0)
        line(crest,INK,5.9)
        line(crest,BRASS if ornate else shade,3.75)
        line(shift(crest,y=-1),PAPER if ornate else light,1.45)
        if ornate:
            for i,k in ((0,-1),(1,1)):
                beast(*point(i,0),min(w/150,1.08)*(.86 if ornate==1 else 1.12),k)
    else:
        finial(*peak, .82 if w<130 else 1.1)


def finial(x,y,s):
    for i,(a,b) in enumerate(((7,2),(5,3),(3,2),(4,4),(2,2))):
        oval(x,y-i*s*3,a*s,b*s,BRASS if i%2==0 else GOLD,INK,1.1)
        oval(x-a*s*.24,y-i*s*3-1,a*s*.42,b*s*.43,PAPER)
    line([(x,y-11*s),(x,y-19*s)],INK,2.5)
    line([(x,y-12*s),(x,y-18*s)],GOLD,1.1)


def lamp(x,y,r,cord=9,amber=False):
    line([(x,y-r-cord),(x,y+2.14*r)],DARK,1.9)
    for k in [-1,1]:
        rect(x-.55*r,y+k*r-1.65,x+.55*r,y+k*r+1.65,BRASS,INK,1)
    for j in range(3):
        line([(x+j-1,y+1.27*r),(x+j-1.6,y+2*r+rng.random()*2)],RED if j!=1 else GOLD,1.3)
    oval(x,y,r*1.08,r*1.08,LAC,DARK,1.6)
    oval(x-r*.14,y,r*.86,r*.96,'#f2511f' if amber else '#ed2817')
    oval(x-r*.19,y-r*.07,r*.62,r*.85,'#ffad30' if amber else '#ff681b')
    oval(x-r*.27,y-r*.1,r*.32,r*.61,PAPER if amber else '#ffce4a')
    for k in (-1,1):
        bend((x,y-r),(x+k*1.16*r,y),(x,y+r),GOLD if k==-1 else '#b43016',.74)
    line([(x-r*.43,y-r*.96),(x+r*.43,y-r*.96)],PAPER,1.1)
    glow(x,y,r*2.2,strength=66)


def pennant(x,y,b,d=1,s=1):
    def p(a,v): return x+d*a*s,y+v*s
    beam((x,y+2),(x,b),3.6)
    poly([p(-3,2),p(0,-9),p(3,2)],GOLD,INK,1.2)
    poly([p(1,4),p(13,0),p(27,1),p(41,-6),p(33,6),p(41,11),p(24,18),p(13,17),p(1,22)],RED,INK,1.75)
    poly([p(15,2),p(27,2),p(24,17),p(18,16)],LAC,None)
    line([p(3,6),p(14,3),p(27,4),p(36,-1)],GOLD,1.55)
    line([p(4,18),p(14,14),p(24,15),p(35,10)],GOLD,1)
    line([p(1,25),p(13,21),p(27,22),p(33,18)],LAC,3)
    line([p(2,24),p(13,20),p(25,21)],VERM,1.25)


def canopy(x,a,y,h,d,n=6,green=True):
    cols=('#16695c','#319782','#62bf91','#bce6a1') if green else ('#213a56','#315d80','#5995a9','#d0dcc7')
    poly([(a,y),(a+d,y-h),(a+d,y+5),(a,y+9)],cols[0])
    beam((a,y+8),(a+d,y+5),2.4)
    for i in range(n):
        u=x+(a-x)*i/n
        w=(a-x)/n
        pts=arc((u+d,y-h),(u+.72*d,y-2),(u,y))
        poly(pts+shift(pts[::-1],w),cols[1+i%2],PINE,1.16)
        line(shift(pts,1.25),cols[3],1.3)
        edge=arc((u,y+7),(u+w*.5,y+15),(u+w,y+7))
        poly([(u,y),(u+w,y)]+edge[::-1], cols[i%2],INK,1.1)
        line(shift(edge,y=-1.4),GOLD,1.4)
    line([(x,y),(a,y)],PAPER,1.7)
    beam((x+d,y-h),(a+d,y-h),3.3)


def jar(x,y,r,blue=False):
    def p(a,b): return (x+a*r,y+b*r)
    path=[(-.64,0),(-1,-.86),(-.93,-1.28),(-.5,-1.58),(-.48,-1.86),(.5,-1.86),(.52,-1.58),(.91,-1.3),(1,-.88),(.61,0)]
    poly([p(*v) for v in path],PINE if blue else DARK,INK,1.45)
    oval(*p(-.2,-.89),.67*r,.72*r,JADE if blue else '#743028')
    oval(*p(-.42,-1.04),.39*r,.51*r,'#79baa3' if blue else '#ab5331')
    oval(*p(-.55,-1.17),.16*r,.19*r,PAPER)
    oval(*p(0,-1.8),.66*r,.23*r,BRASS if blue else RED,INK,.9)
    line([p(-.5,-1.89),p(.19,-1.89)],GOLD,1.1)
    if not blue:
        poly([p(-.65,-1.71),p(.54,-1.7),p(.77,-1.38),p(.13,-1.51),p(-.01,-1.24)],RED,LAC,.77)
        line([p(-.49,-1.68),p(.6,-1.68)],GOLD,1.2)


def leaf(x,y,u,v,c,h=2.5):
    m=(x+u*.38,y+v*.71)
    l=max(1,math.hypot(u,v))
    a=h*v/l
    b=-h*u/l
    poly([(x,y),(m[0]+a,m[1]+b),(x+u,y+v),(m[0]-a,m[1]-b)],c,None)


def herbs(x,y,r,flip=-1):
    for i in range(22):
        u=rng.uniform(-r,r)
        v=rng.uniform(.34,1.42)*r*flip
        leaf(x,y,u,v,rng.choice((PINE,'#306344','#5c9145') if i<12 else ('#99b644','#d0c752','#78a342')),r*.18)
    for i in (-1,0,1):
        u=x+i*.41*r
        v=y+flip*(1.56-abs(i)*.32)*r
        line([(x,y),(u,v)],PINE,1)
        for k in range(5):
            oval(u+i*k*.28,v+k*1.5,1.75,1.33,'#ee8b34' if k%2 else '#f4d469')


def basket(x,y,r,crop=True):
    poly([(x-r,y-r),(x+r,y-r),(x+.71*r,y),(x-.71*r,y)],BRASS,INK,1.6)
    for i in range(-3,4):
        line([(x+.23*r*i,y-r),(x+.17*r*i,y)],BARK,1.2)
    for i in range(3):
        line([(x-r*.69,y-(i+1)*r*.24),(x+r*.71,y-(i+1)*r*.24)],GOLD,1.2)
    oval(x,y-r,r*1.08,.32*r,BARK,INK,1)
    if crop: herbs(x,y-.95*r,r*1.15)
    bend((x-r,y-r),(x,y-r*.51),(x+r,y-r),GOLD,2.5)


def pine(x,y,s,autumn=False):
    def p(a,b): return x+a*s,y+b*s
    poly([p(a,b) for a,b in [(-8,2),(-2,-18),(-8,-41),(-2,-55),(12,-62),(7,-80),(15,-92),(11,-77),(17,-60),(2,-48),(-1,-40),(5,-18),(5,0)]],DARK,INK,1.9)
    line([p(-4,0),p(1,-17),p(-5,-39),p(0,-51),p(13,-61)],OAK,1.9)
    cols=(BARK,'#9b3d20','#d86825','#ffb83e') if autumn else (INK,'#19443b','#366a46','#8ca34b')
    for a,b,u,v,r in [(-4,-32,-22,-49,16),(0,-49,23,-49,12),(11,-62,-14,-71,20),(10,-78,31,-78,15),(14,-89,9,-97,22)]:
        line([p(a,b),p(u,v+10),p(u+3,v)],DARK,3.4*s)
        for k in (-.72,0,.72):
            m,n=p(u+r*k,v+abs(k)*r*.21)
            t=r*s
            oval(m,n,t*.69,t*.32,cols[0])
            for j in range(30):
                e=m+t*rng.uniform(-.66,.46)
                f=n+t*rng.uniform(-.43,.21)
                tint=max(0,min(3,int((n-f)/t*5+1.2)))
                leaf(e,f,t*.37,-rng.uniform(0,.24)*t,cols[tint],.13*t)


def inn():
    wall(69,166,54,109,27)
    for u in (78,109,140):
        window(u,65,19,24,2)
    block(55,174,99,6,30,BARK,OAK,DARK)
    rail(174,204,99,13,2,rise=-19)
    rail(55,174,99,13,7)
    for u in (63,103,134,170):
        pillar(u,55,98,2.75,CINNABAR,False)
    roof(116,55,144,43,31)
    lamp(67,72,7)
    lamp(167,73,7)
    wall(56,182,123,181,30)
    for u in (64,144):
        window(u,139,29,28)
    doorway(119,140,181,32)
    steps(119,181,44)
    rail(53,90,181,12,2)
    rail(150,186,181,12,2)
    for u in [53,184]:
        pillar(u,123,183,4.3,CINNABAR)
    roof(118,126,164,26,31,SLATE,.69,.28)
    for u in (79,158):
        lamp(u,146,11.5)
    for u,v,r in ((48,184,11),(65,189,9),(178,190,10)):
        jar(u,v,r)
    # 酒幌上用葫芦剪影，不落字。
    pillar(40,51,189,2.7)
    beam((-10,52),(46,52),4.2)
    oval(40,46,3.7,4.9,GOLD,INK,1.3)
    for u in (-2,26):
        beam((u,52),(u,61),2)
    flag=[(-7,58),(30,58),(28,83),(21,100),(22,118),(4,108),(-13,117),(-9,93),(-3,78)]
    poly(flag,RED,INK,2.2)
    poly([(-5,60),(0,76),(-6,94),(-10,111),(-2,100),(4,87),(4,59)],LAC,None)
    line([(25,62),(24,82),(17,100),(18,111),(4,104),(-8,111),(-4,94),(2,77),(-3,62),(25,62)],GOLD,1.72)
    oval(11,76,5.6,6.4,PAPER,LAC,.85)
    oval(8,89,9.2,9.2,PAPER,LAC,.85)
    line([(11,72),(13,67)],GOLD,3.7)
    line([(4,80),(17,82),(19,87)],LAC,1.95)
    for u in (-10,21):
        bend((u,115),(u-6,124),(u-4,132),LAC,3.2)
        line([(u,115),(u-2,126)],VERM,1.4)


def arch(x,y,r,squash=1):
    return [(x-r*math.cos(i*math.pi/32),y-r*squash*math.sin(i*math.pi/32)) for i in range(33)]


def voussoirs(x,y,r,thick,n):
    for i in range(n):
        def ring(t,a): return x-math.cos(math.pi*t/n)*a,y-math.sin(math.pi*t/n)*a
        h=thick+(2 if i==n//2 else 0)
        pts=[ring(i,r),ring(i,r+h),ring(i+.5,r+h),ring(i+1,r+h),ring(i+1,r),ring(i+.5,r)]
        poly(pts,('#7a8275','#b7ac8c','#999c89')[i%3],INK,1)
        line(pts[1:4],LIME,1.1)


def forge():
    # 炉身在屋外，锻台探出檐下。
    for j in range(3):
        u=179+j*9
        v=27-j*11
        poly(arc((u-10,v+10),(u-24,v-4),(u+13,v-8))+arc((u+13,v-8),(u+4,v-5),(u+5,v+10)),(51,68,70,190-j*39),None)
    wall(23,132,98,176,32,WOOD,'#394642')
    rect(28,104,127,173,DARK)
    for u in (36,54,72,90,108,122):
        beam((u,102),(u,171),2.8)
    for v in (116,143):
        beam((28,v),(127,v),4)
    for u in (39,60,80):
        a=u+8
        beam((u,106),(a,125),3,CINNABAR)
        poly([(a-2,124),(a+4,124),(a+13,153),(a+9,162)],'#809492',INK,1.7)
        line([(a+2,125),(a+10,155)],PAPER,1.8)
        beam((a-7,126),(a+8,122),3,BAMBOO)
    roof(75,96,152,36,31,SLATE,.64,.23)
    pillar(17,99,179,4)
    lamp(27,121,7,10,True)
    poly([(119,180),(130,115),(148,81),(157,32),(196,32),(203,85),(218,115),(221,170),(203,184)],'#465155',INK,2.7)
    poly([(121,180),(130,113),(148,82),(157,32),(182,32),(182,81),(200,114),(204,183)],'#847466',INK,1.6)
    poly([(124,173),(131,116),(149,84),(158,34),(164,34),(159,86),(147,119),(138,176)],'#bf8d5e',None)
    for j in range(12):
        v=42+j*10
        l=max(124,156-(v-36)*.28-max(0,v-82)*.22)
        r=182+max(0,v-82)*.31
        line([(l,v),(r,v),(r+14,v-8)],DARK,1)
        for u in range(round(l+6+j%2*8),round(r),17):
            line([(u,v),(u+1,v-9)],DARK,.85)
            line([(u+1,v+1),(min(u+9,r),v+1)],'#cda075',1)
    for x,a,v,h in [(151,186,29,10),(145,187,74,8),(127,200,108,8),(117,205,174,10)]:
        block(x,a,v,h,15,'#425054','#a89c7d','#222933')
        for u in range(x+5,a-2,14):
            oval(u,v+4,1.9,1.8,GOLD,INK,.85)
    poly([(134,174)]+arch(161,151,27)+[(188,174)],BLACK,INK,3)
    voussoirs(161,151,27,8,9)
    for u in (130,192):
        rect(u-3,151,u+4,174,'#776b5e')
    for j,c in enumerate(('#ba2714','#ff4810','#ff9e14','#ffed60','#fffbd8')):
        r=24-3*j
        pts=[(161-r,173)]
        for k in range(5):
            x=161-r+2*r*k/5
            v=169-rng.random()*5
            h=rng.uniform(.6,1.38)*r+(10 if k==2 else 0)
            pts+=arc((x,v),(x+r*.27,v-h*.42),(x+r*.21-5,v-h),6)+[(x+.36*r,v-.32*r)]
        poly(pts+[(161+r,173)],c,None)
    for _ in range(32):
        u,v=rng.uniform(125,195),rng.uniform(77,167)
        line([(u,v),(u+1,v-rng.uniform(1,4))],rng.choice((VERM,GOLD,PAPER)),1.35)
    glow(161,159,58,'#ff5a0e',117)
    glow(161,164,29,'#ffe126',88)
    beam((132,174),(190,174),4,STEEL)
    line([(136,172),(188,172)],'#ffb523',2.3)
    block(43,87,172,23,11,WOOD,OAK,BARK)
    for v in (177,188):
        beam((43,v),(87,v),3.6,STEEL)
    poly([(18,146),(40,148),(43,144),(97,144),(96,154),(81,157),(77,164),(89,172),(44,172),(54,163),(48,158),(32,156)],'#38424b',INK,2.6)
    poly([(18,146),(39,148),(43,144),(97,144),(106,138),(52,138),(43,141)],'#a6b8af',INK,1.6)
    line([(21,147),(42,150),(94,147)],PAPER,2.1)
    beam((69,142),(107,108),6)
    poly([(88,110),(100,100),(123,121),(112,131)],'#485a64',INK,2.1)
    line([(90,111),(100,102),(121,121)],'#d6d9bb',2.6)
    line([(116,126),(123,120)],VERM,2)


def herb():
    wall(81,190,62,174,32,'#f8e5ae','#739584')
    for u in (91,125,158):
        window(u,74,23,26,3,False)
    roof(135,62,140,43,32,CELADON,.53,.36)
    rect(87,108,186,169,PINE)
    for i in range(6):
        for j in range(3):
            x,y=91+i*15,127+j*9
            rect(x,y,x+14,y+8,WOOD,BARK,1)
            oval(x+7,y+4,1.7,1.25,GOLD)
    block(77,181,157,23,11,WOOD,OAK,BARK)
    for i in range(5):
        u=79+i*20
        rect(u,160,u+19,178,BARK,OAK,1.2)
        rect(u+3,162,u+16,175,WOOD,None)
    for u,r in [(94,7),(111,6),(143,8),(163,7)]:
        jar(u,155,r,True)
    for u in (76,184):
        pillar(u,103,181,3.45)
    canopy(68,191,110,23,21,7)
    for u in (95,123,151,174):
        line([(u,120),(u,132)],BARK,1.4)
        herbs(u,125,9,1)
        beam((u-3,126),(u+3,126),2,CINNABAR)
    lamp(79,132,7,6,True)
    # 三层竹匾及晒架的斜撑。
    for x in (12,68):
        beam((x+7,76),(x+29,172),4.1,BAMBOO)
        beam((x-6,188),(x+9,74),4.5,BAMBOO)
    beam((9,81),(88,81),5,BAMBOO)
    for u in (21,43,66):
        herbs(u,84,13,1)
        rect(u-3,82,u+3,87,LAC,GOLD,.86)
    for j,col in enumerate((('#355733','#93a434','#dce05a'),('#842520','#dc3922','#f58530'),('#93481e','#d4872e','#ffe167'))):
        x,y=8-j*3,115+j*26
        block(x,x+67,y,6,14,BRASS,'#e4bb70',BARK)
        for k in range(52):
            u=x+6+rng.random()*55
            v=y-rng.random()*9
            oval(u,v,3.5,2.7,col[0])
            oval(u-.8,v-1.6,2.7,1.8,col[1+k%2])
        beam((x-2,y+1),(x+68,y+1),4.5,BAMBOO)
        for u in (x+3,x+60):
            line([(u,y-2),(u+2,y+4)],DARK,2.2)
    basket(199,173,15)
    basket(175,188,13)
    basket(75,190,12)


def deck(x,a,y,d,piles):
    for u in piles:
        pillar(u,y-3,y+23,4.1,TIMBER,False)
        for v,w in ((y+20,11),(y+25,6)):
            bend((u-w,v),(u-2,v+3),(u+w,v-1),'#408582',1.9)
            line([(u-w+2,v),(u,v+1)],'#c0e9c5',.95)
    block(x,a,y,8,d,WOOD,'#d59a54',BARK)
    for j in range(1,round(d/7)):
        t=j*7
        line([(x+t,y-.64*t),(a+t,y-.64*t)],BARK,1.3)
        line([(x+t+1,y-.64*t-1.2),(a+t-1,y-.64*t-1.2)],'#f2be6b',.88)
    for u in range(x+4,a-1,11):
        line([(u,y+2),(u+2,y+6)],BARK,1)
        oval(u+3,y+4,.96,1,INK)


def tea():
    deck(15,179,169,48,[26,73,129,172])
    rail(60,213,141,15,8)
    for u in (64,145):
        pillar(u,69,141,3.7)
    for u in (32,119):
        pillar(u,80,163,4)
    beam((28,84),(57,114),4)
    beam((120,86),(96,112),4)
    for u,k in ((31,1),(119,-1)):
        poly([(u-4*k,85),(u+39*k,85),(u+33*k,101),(u+6*k,120),(u+12*k,154),(u-4*k,149)],JADE,INK,1.75)
        bend((u+33*k,91),(u+28*k,105),(u+2*k,116),MINT,4)
        line([(u+5*k,92),(u+2*k,116),(u+6*k,149)],MINT,2.7)
        beam((u-6,118),(u+7,118),4,BAMBOO)
    roof(75,82,144,62,41,CELADON,0,.32,2)
    lamp(54,106,8,12,True)
    lamp(101,104,7,12,True)
    rail(17,47,166,17,2)
    rail(181,218,168,15,3,rise=-24)
    # 油纸伞转向临水的一边。
    beam((171,152),(180,72),4.2,BAMBOO)
    for i in range(10):
        u=128+i*10
        v=102-.0037*(u-176)**2
        v2=102-.0037*(u+10-176)**2
        poly([(180,64),(u,v),(u+5,v+2),(u+10,v2)],('#d25724','#ed8231','#ffaa43','#f5b94d','#ffd673')[min(i,9-i)],BARK,.92)
        line([(180,65),(u+1,v)],'#ffdb7a',.91)
    oval(180,64,3.9,4.4,GOLD,BARK,1.5)
    for x in (61,138):
        for u in (x-10,x+10):
            beam((u,141),(u,159),3.2)
        block(x-13,x+13,141,4,7,WOOD,OAK,BARK)
    pillar(102,127,156,6,TIMBER,False)
    oval(102,129,32,9,BARK,INK,2)
    oval(102,125,32,8,'#e1a359',INK,1.7)
    # 白瓷提梁壶、壶嘴与茶盏。
    bend((95,117),(97,95),(111,115),BARK,3.1)
    poly([(96,115),(84,112),(87,117),(98,123)],PAPER,INK,1.4)
    oval(103,119,11,8.4,'#9ab597',INK,1.8)
    oval(100,117,7,5,PAPER)
    oval(103,112,7.4,2.6,JADE,INK,1.1)
    oval(103,109,2,2,GOLD,INK,.7)
    for x in (81,122):
        oval(x,125,4.8,3.4,PAPER,INK,.9)
        oval(x,123,4.6,1.9,WOOD,PAPER,.9)
    herbs(20,181,12)


def horse():
    # 两对错开的腿、鬃尾、胸前缰绳与鞍毯。
    for x,dx in ((73,14),(126,10),(67,-12),(139,-7)):
        far=dx>0
        pts=[(x-8,143),(x+8,146),(x+dx*.6+4,168),(x+dx+2,184),(x+dx+4,191),(x+dx-5,191),(x+dx-4,182),(x+dx*.45-4,168)]
        poly(pts,'#522724' if far else '#994124',INK,2.15)
        line(pts[6:8],OAK,2)
        line([(x+dx-4,189),(x+dx+4,189)],BLACK,5)
        line([(x+dx-3,183),(x+dx+2,183)],LIME,3.8)
    poly(arc((135,117),(168,110),(163,147))+[(172,171),(160,165),(155,174),(146,146)],DARK,INK,2)
    bend((141,120),(160,120),(158,149),WOOD,2.5)
    body=arc((47,95),(72,86),(89,119))+arc((89,119),(109,123),(126,114))+arc((126,114),(160,108),(150,147))+arc((150,147),(146,162),(124,153))+arc((124,153),(106,165),(77,156))+arc((77,156),(51,161),(54,134))+[(49,110)]
    poly(body,'#8b351f',INK,2.25)
    poly(arc((47,96),(71,88),(88,121))+[(128,117),(142,118),(127,133),(98,144),(63,151),(55,130)],'#bc5826',None)
    oval(135,130,12,12,'#c56428')
    bend((123,121),(139,112),(146,128),'#f6ac55',2.6)
    bend((54,108),(53,146),(64,150),'#ffd383',3)
    poly([(43,95),(38,78),(49,87),(54,78),(57,94),(58,110),(46,117),(29,136),(17,133),(15,125),(26,105),(30,98)],'#ad4925',INK,2.2)
    poly([(39,98),(42,107),(31,114),(23,130),(16,127),(26,105)],'#f8d692',None)
    oval(23,129,9,6,DARK,INK,1.2)
    oval(21,127,2.4,1.5,WOOD)
    poly([(29,99),(37,90),(57,86),(72,91),(84,104),(88,118),(79,114),(79,121),(68,111),(64,115),(56,100),(41,95)],DARK,INK,1.6)
    bend((37,93),(59,81),(79,107),'#b76633',1.8)
    oval(38,105,3.75,3.1,BLACK,GOLD,.85)
    oval(37,104,1.18,1.1,PAPER)
    line([(25,112),(38,125),(52,97)],LAC,4.6)
    line([(24,112),(37,123),(51,96)],GOLD,1.5)
    bend((35,122),(57,165),(88,119),DARK,3.3)
    bend((35,121),(57,164),(88,118),GOLD,1.3)
    poly([(82,115),(118,114),(127,124),(120,148),(89,147),(83,136)],PINE,INK,2.2)
    line([(85,120),(91,143),(117,144),(123,124)],GOLD,2.4)
    poly([(76,108),(84,107),(92,115),(111,115),(119,105),(126,109),(122,125),(88,127),(80,120)],RED,DARK,2.2)
    line([(79,109),(87,118),(112,119),(121,108)],VERM,3)
    beam((101,124),(103,143),3.3)
    oval(103,144,5,6,None,GOLD,1.9)


def stable():
    wall(36,187,86,159,32,WOOD,BARK)
    for x in range(45,182,13):
        beam((x,84),(x,156),6)
    for u,v in ((36,81),(187,81)):
        beam((u,124),(v+(57 if u>100 else 0),86),6)
    for j in range(4):
        x=150+j*15
        oval(x,145,18,22,BRASS,BARK,1.2)
        for _ in range(30):
            u=x+rng.uniform(-13,13)
            v=rng.uniform(127,153)
            line([(u,v),(u-6,v+10)],rng.choice((GOLD,'#c6882e','#f8cf65')),1.3)
    for x in (22,195):
        pillar(x,78,172,4.5)
    roof(110,79,202,52,30,RUSH,.77,.145,0)
    # 马蹄铁悬在横木上。
    oval(110,86,17,16,BARK,INK,2)
    for c,w in [(BLACK,8),('#9ea994',5),(PAPER,1.2)]:
        line([(101,78),(101,87)]+arc((101,87),(110,104),(119,87))+[(119,78)],c,w)
    for x in (102,118):
        oval(x,82,1.5,1.55,INK)
    lamp(185,107,8,13,True)
    horse()
    for v in (145,165):
        beam((150,v),(211,v-5),5)
    for x in (157,205):
        pillar(x,135,181,3.7)
        line([(x-4,140),(x+4,142)],PAPER,1.65)
    block(170,210,157,15,9,WOOD,OAK,BARK)
    for _ in range(24):
        u=rng.uniform(172,211)
        leaf(u,157,rng.uniform(-13,12),-rng.uniform(4,17),rng.choice((GOLD,BRASS,'#efa941')),1.5)


def gate():
    for u,k in ((41,-1),(176,1)):
        pennant(u,37,118,k,1)
    wall(56,153,61,113,31,RED,LAC,CINNABAR)
    for x in (64,97,130):
        window(x,73,16,25,2)
    for x in (52,87,120,156):
        pillar(x,58,109,4.4,CINNABAR)
    roof(104,61,151,43,34,SLATE,.56,.37,2)
    rail(39,170,110,13,9,CINNABAR)
    lamp(52,81,6.3)
    lamp(154,81,6.3)
    # 门洞不铺底，内壁仅在左侧现出厚度。
    poly([(70,190),(98,172),(98,125),(70,142)],'#263639',INK,2)
    poly([(74,184),(91,172),(91,129),(74,142)],LAC,INK,2)
    for u in (78,85):
        for v in range(148,177,9):
            oval(u,v-(u-78)*.6,1.35,1.4,GOLD)
    poly([(124,138),(124,174),(139,186),(139,147)],LAC,INK,1.8)
    for v in range(146,177,9):
        oval(130,v,1.3,1.4,GOLD)
    poly([(188,107),(227,83),(232,168),(195,192)],SHADOW,INK,2.3)
    for j in range(8):
        v=114+j*10
        line([(192,v),(228,v-23)],INK,1.3)
        for u in (197+j%2*8,216+j%2*8):
            line([(u,v-(u-192)*.64),(u,v-(u-192)*.64-9)],INK,1)
    outer=[(8,192),(15,107),(189,107),(196,192),(137,192)]+arch(103,155,34)[::-1]+[(69,192)]
    poly(outer,'#829289',INK,2.25)
    for i in range(8):
        v=114+i*10
        for l,r in [(16-i,62 if i>1 else 78),(144 if i>1 else 128,188+i)]:
            line([(l,v),(r,v)],'#43554f',1.4)
            for u in range(l+i%2*11,r-5,21):
                line([(u,v),(u,v-9)],SHADOW,1)
                line([(u+1,v+1),(min(u+13,r),v+1)],'#b6ba98',1.4)
    voussoirs(103,155,34,10,13)
    for u in (59,137):
        for i in range(3):
            rect(u,155+12*i,u+10,167+12*i,'#a7a990',INK,1.1)
            line([(u+.5,156+12*i),(u+9,156+12*i)],LIME,1)
    for u in (7,137):
        block(u,u+60,185,8,2,SHADOW,STONE,INK)
    block(11,193,107,7,37,SHADOW,LIME,INK)
    for i in range(3):
        block(192+11*i,198+11*i,98-7*i,10,9)
    for i in range(9):
        u=12+21*i
        block(u,u+13,97,10,7,STONE,LIME,SHADOW)
    for u in (27,179):
        rect(u-6,119,u+6,175,SHADOW,INK,.9)
        for v in (129,153):
            rect(u-2,v,u+2,v+10,BLACK,None)
        lamp(u,140,6,9)


def drum(x,y):
    for d in (-1,1):
        beam((x+d*14,y+28),(x-d*11,y+7),3.6,CINNABAR)
    beam((x-16,y+13),(x+16,y+13),4.4,CINNABAR)
    oval(x+9,y-5,16,16,LAC,INK,1.8)
    oval(x+4,y-2,16,16,RED,INK,1)
    oval(x,y,16,16,'#e9b362',BARK,2.25)
    oval(x,y,11.8,11.8,'#fae1a0',BRASS,1)
    for i in range(14):
        a=i*math.tau/14
        oval(x+13.4*math.cos(a),y+13.4*math.sin(a),1.02,1.07,DARK)
    bend((x-5,y+3),(x+3,y-9),(x+6,y+4),BRASS,1.45)


def city():
    for x in (24,172):
        wall(x-22,x+28,103,164,27,RED,LAC,CINNABAR)
        window(x-15,117,28,32,3,False)
        roof(x,103,76,25,25,CELADON,.62,.3,1)
    block(28,183,158,17,30,STONE,LIME,SHADOW)
    wall(54,158,78,158,29,RED,LAC,CINNABAR)
    wall(69,146,38,76,28,RED,LAC,CINNABAR)
    for u in (76,103,130):
        window(u,47,13,17,2)
    roof(107,40,116,24,29,CELADON,.49,.41,2)
    doorway(107,99,158,39,True)
    for u in (60,136):
        window(u,103,18,37,2,False)
    for u in (48,82,133,166):
        pillar(u,80,160,5.6,CINNABAR)
        for j in range(3):
            beam((u-10+j*2,85+j*4),(u+10-j*2,85+j*4),3.4,BAMBOO if j==1 else CINNABAR)
    roof(107,78,164,29,33,CELADON,.63,.27,2)
    for d in (-1,1):
        u=107+56*d
        for t,c in [(7,LAC),(4,RED),(1,GOLD)]:
            bend((107,88),(107+29*d,113),(u,84),c,t)
        lamp(u+d*1,109,8,12)
    rect(91,82,123,99,PINE,DARK,2)
    rect(93,84,121,97,PINE,GOLD,1.4)
    oval(107,90,5.2,5.4,GOLD,BRASS,.9)
    line([(97,91),(102,91),(106,94),(112,91),(117,91)],PAPER,1.1)
    steps(112,160,61,4,5.2,6)
    for d in (-1,1):
        u=112+d*35
        v=88+d*44
        beam((u,151),(v,189),7,MARBLE)
        for a,b in ((u,159),(v,196)):
            pillar(a,b-15,b,4,MARBLE)
            oval(a,b-16,5.6,5.4,LIME,INK,1.4)
    drum(33,152)
    rail(149,191,166,12,3,MARBLE)
    rail(191,214,166,12,2,MARBLE,-15)


def shrine():
    pine(23,166,1.21)
    for x in (31,172):
        for u in (x-23,x+22):
            pillar(u+16,77,167,4.1,CINNABAR)
            pillar(u,83,179,5,CINNABAR)
            block(u-9,u+8,166,14,8)
        for v in (83,99):
            beam((x-25,v),(x+27,v),6,CINNABAR)
        roof(x,78,74,28,19,TILES,.41,.37,2)
        bell(x,102,1.44)
    for u in (62,142):
        pillar(u+20,48,167,6,CINNABAR)
        for v in (56,90,161):
            beam((u,v),(u+20,v-13),6,CINNABAR)
        block(u-13,u+14,169,17,15,STONE,LIME,SHADOW)
        block(u-10,u+11,159,10,10,SHADOW,LIME,INK)
        pillar(u,41,160,7,CINNABAR)
        for i in range(4):
            beam((u-16+i*2,46+i*5),(u+16-i*2,46+i*5),4.3,BAMBOO if i%2 else CINNABAR)
    beam((50,47),(154,47),11,CINNABAR)
    beam((50,70),(154,70),7,CINNABAR)
    for u in range(73,140,10):
        beam((u,49),(u,69),3.4,CINNABAR)
    rect(84,47,120,71,PINE,INK,2)
    rect(87,50,117,68,PINE,GOLD,1.1)
    for d in (-1,1):
        poly([(102,65),(102+d*13,56),(102+d*6,65)],GOLD,None)
    poly([(102,51),(107,59),(102,65),(97,59)],PAPER,BRASS,.7)
    roof(102,39,126,33,25,TILES,.49,.4,2)
    for u,k in ((75,1),(129,-1)):
        poly([(u-6,74),(u+7,74),(u+6,102),(u+11*k,131),(u+k,122),(u-4*k,129),(u-5,107)],RED,LAC,1.8)
        bend((u-2,78),(u-5,108),(u+6*k,124),GOLD,1.5)
        oval(u,79,7.4,7.3,VERM,LAC,2)
        oval(u-1,78,3.5,3.7,GOLD)
    # 双耳铜香炉。
    for k in (-1,1):
        beam((102+11*k,179),(102+15*k,192),5,STEEL)
        oval(102+21*k,161,7,10,None,INK,5.4)
        oval(102+21*k,161,7,10,None,GOLD,2.3)
    oval(102,170,22,14,'#225452',INK,2.2)
    oval(102,164,23,6,BRASS,INK,1.7)
    oval(102,163,19,4,BARK,GOLD,1.3)
    for i in (-1,0,1):
        beam((102+i*5,163),(102+i*8,139),1.8,CINNABAR)
        oval(102+i*8,139,1.6,1.8,GOLD)
    oval(102,175,5,5,GOLD,INK,1)
    bend((100,135),(86,123),(102,109),(187,194,160,195),2)


def pagoda():
    pine(45,222,.88)
    pine(173,220,.59,True)
    block(56,151,219,11,27)
    steps(106,218,44,3,4,5)
    for i in range(5):
        w=145-i*15
        d=w*.20
        y=179-i*36
        a=103-.31*w
        b=103+.31*w
        floor=y+(40 if not i else 30)
        wall(a,b,y-3,floor,d,RED,LAC,CINNABAR)
        for u in (a+6,b-6):
            pillar(u,y+1,floor,2.8,CINNABAR,False)
        if not i:
            doorway(103,190,219,24)
            for u in (73,133):
                lamp(u,199,6.4)
        else:
            for u in (103-w*.137,103,103+w*.137):
                window(u-w*.044,y+7,w*.088,15,1)
            rail(a-6,b+6,floor-4,8.5,6,CINNABAR)
            rail(b+6,b+6+d,floor-4,8.5,2,CINNABAR,-.64*d)
        roof(103,y,w,26 if i<4 else 40,d,TILES,0 if i==4 else .21,.48 if i<4 else .32,2)
    x=103+85*.2*.54
    line([(x,-45),(x,-11)],INK,4.2)
    line([(x,-45),(x,-11)],GOLD,2)
    for i in range(5):
        oval(x,-15-i*5,9-i*1.2,2,GOLD,INK,1.1)
    oval(x,-41,3.6,4.5,GOLD,INK,1.4)


def post():
    pine(47,169,1.43,True)
    for u in (67,147):
        pillar(u,75,153,3.7)
    rail(61,148,143,16,4)
    for u in (53,121):
        beam((u,137),(u,165),4.6)
    block(41,129,137,6,14,WOOD,OAK,BARK)
    for u,k in ((30,1),(126,-1)):
        pillar(u,82,174,4.6)
        beam((u,116),(u+k*28,85),5)
        block(u-9,u+9,167,11,6)
    beam((27,86),(129,86),7)
    roof(79,82,144,62,32,RUSH,.13,.24,0)
    beam((98,15),(98,33),4.4)
    lamp(55,107,9,11,True)
    jar(108,135,8.4,True)
    steps(83,166,50,2,5,5)
    # 空白木箭。上、下两面顺着不同方向斫出缺口。
    beam((175,52),(170,188),8.4)
    for v,k in ((79,1),(111,-1)):
        def p(a,b): return 174+k*a,v+b-k*.13*a
        pts=[p(-32,-10),p(26,-10),p(26,-17),p(52,0),p(26,17),p(26,10),p(-33,10),p(-28,3)]
        poly(shift(pts,3,4),BARK,INK,2.3)
        poly(pts,'#da9448' if k==1 else '#b77436',INK,2.3)
        line([p(-29,-8),p(28,-8),p(28,-14),p(49,0)],PAPER,1.76)
        for j in range(7):
            a=rng.uniform(-27,17)
            b=rng.uniform(-7,7)
            line([p(a,b),p(a+rng.uniform(4,18),b+.5)],BRASS if j%2 else GOLD,.86)
        for u in (-4,4):
            oval(*p(u,0),2.1,2.1,INK)
    oval(175,51,6,6,VERM,LAC,2)
    poly([(176,48),(191,47),(203,35),(224,34),(211,41),(216,44),(203,44),(192,55),(177,54)],RED,LAC,1.5)
    line([(176,50),(192,50),(204,38),(216,36)],GOLD,1.2)
    for u,v,r in ((28,180,11),(135,177,14),(176,190,16),(195,191,8)):
        herbs(u,v,r)


def wheel(x,y,r):
    def p(t,f=1): return x+r*f*.86*math.cos(t),y+r*f*math.sin(t)
    for dx,dy in ((12,-7),(0,0)):
        for f,c,w in [(1,INK,10),(1,WOOD,6),(1,GOLD,1.7),(.72,DARK,6),(.72,OAK,2.5)]:
            line(shift([p(i*math.pi/48,f) for i in range(97)],dx,dy),c,w)
        for i in range(12):
            t=i*math.tau/12
            beam(*shift([(x,y),p(t,1.04)],dx,dy),5)
            if not dx:
                a,b=p(t)
                oval(a,b,2,2,GOLD,DARK,.8)
                pts=[p(t-.085,1.02),p(t+.085,1.02)]
                poly(pts+shift(pts[::-1],16,-9),OAK,INK,1.4)
                line([pts[0],shift(pts,16,-9)[0]],PAPER,1.15)
    oval(x,y,12,13,WOOD,INK,2.5)
    oval(x-1,y,7,8,GOLD,DARK,1.6)
    oval(x-2,y,4,5,SHADOW,INK,1.2)


def mill():
    wall(26,134,63,172,34,'#ffe2a2','#749186')
    for u in (37,72,107):
        window(u,75,16,22,2)
    roof(79,58,147,41,37,SLATE,.64,.22)
    doorway(61,123,172,27,True)
    steps(61,172,36,2)
    roof(67,108,111,20,25,TILES,.72,.19,0)
    lamp(34,133,7.5)
    rail(14,36,176,14,2)
    for u in (138,206):
        pillar(u,60,149,4.5)
    block(134,213,64,12,20,WOOD,'#70bdb6',BARK)
    beam((135,62),(212,62),4.7)
    for u in (149,204):
        beam((u,60),(u,79),3.6,STEEL)
    wheel(158,129,58)
    for u in (129,183):
        beam((u,181),(158,131),6.4)
    oval(158,130,6,6,STEEL[1],INK,1.9)
    for j in range(22):
        u=rng.uniform(197,225)
        v=rng.uniform(85,166)
        bend((u,v),(u+4,v+5),(u+2,v+13),rng.choice(('#589b9b','#b0e0c6',PAPER)),1.95)
    basket(94,179,11)


def dock():
    deck(9,129,171,47,[21,60,114])
    for u in (25,83):
        pillar(u+32,87,139,3.7)
        pillar(u,98,169,3.2)
    rail(46,112,147,18,4)
    canopy(10,98,98,36,27,5,False)
    roof(70,68,96,24,25,SLATE,.55,.24,1)
    lamp(34,126,8,11)
    basket(62,164,11,False)
    for u in (12,122):
        pillar(u,125,180,3.9)
        for v in (130,134,138):
            line([(u-4,v),(u+5,v+1)],GOLD,1.75)
    bend((12,135),(62,182),(122,135),BARK,3.4)
    bend((12,134),(62,181),(122,134),GOLD,1.5)
    # 竹骨帆收向桅尾，船帮紧靠栈桩。
    pennant(170,15,146,1,.88)
    beam((170,26),(170,150),5)
    for j in range(6):
        v=36+j*14
        a=145-24*math.sin(j*.29)
        b=183+j*5
        l=145-24*math.sin((j+1)*.29)
        pts=[(a,v+8),(b,v-8),(b+7,v-3),(b+5,v+6),(l,v+22),(l-5,v+18)]
        poly(pts,'#eec47c' if j%2 else '#f6da97',BARK,1.6)
        line([(a-1,v+9),(b+3,v-7)],WOOD,2.4)
        line([(a+1,v+11),(b+2,v-5)],PAPER,1.4)
    line([(169,33),(175,114)],BRASS,2.5)
    line([(172,25),(221,132)],DARK,1.1)
    poly([(88,143),(113,148),(201,141),(236,121),(226,148),(207,165),(125,174),(101,165)],BARK,INK,2.6)
    poly([(88,143),(127,142),(205,133),(236,121),(208,146),(124,155)],OAK,INK,1.7)
    line([(98,150),(124,159),(210,150),(232,132)],GOLD,2.7)
    line([(111,160),(128,166),(206,159),(222,147)],RED,3.4)
    beam((119,139),(67,191),3.3)
    poly([(77,176),(85,181),(64,202),(56,196)],OAK,INK,2.2)
    for u in (136,169,204):
        bend((u-14,175),(u,176),(u+14,169),'#65aba2',2.1)


ART = (inn, forge, herb, tea, stable, gate, city, shrine, pagoda, post, mill, dock)
PREFIX = 'data:image/webp;base64,'


def render(paint):
    global canvas, pen, lights
    rng.seed('dazhao/rooftops/'+paint.__name__)
    canvas=Image.new('RGBA',(390*S,390*S))
    pen=ImageDraw.Draw(canvas)
    lights=[]
    paint()
    for (u,v),r,c,strength in lights:
        brush=Image.radial_gradient('L').resize((2*r,2*r)).point(lambda p: round(strength*(1-p/255)**2))
        box=(u-r,v-r,u+r,v+r)
        region=canvas.crop(box)
        hot=Image.new('RGBA',region.size,c)
        hot.putalpha(region.getchannel('A'))
        canvas.paste(Image.composite(hot,region,brush),box)
    box=canvas.getbbox()
    assert min(*box[:2],canvas.width-box[2],canvas.height-box[3])>S, paint.__name__
    crop=canvas.crop(box)
    # 预乘透明通道缩小，防止瓦檐和细绳出现黑色毛边。
    k=min((SIZE[0]-14)/crop.width,(SIZE[1]-14)/crop.height)
    size=tuple(round(t*k) for t in crop.size)
    art=crop.convert('RGBa').resize(size,Image.Resampling.LANCZOS).convert('RGBA')
    final=Image.new('RGBA',SIZE)
    final.paste(art,tuple((a-b)//2 for a,b in zip(SIZE,size)))
    # 仅在外缘补半透明的绢色反光，暗色地形也能看清最外圈墨线。
    rim=Image.new('RGBA',SIZE,'#ffe3a3')
    rim.putalpha(final.getchannel('A').filter(ImageFilter.MaxFilter(3)).point(lambda a: round(a*.33)))
    return Image.alpha_composite(rim,final)


def webp(im,q):
    buf=BytesIO()
    im.save(buf,'WEBP',quality=q,method=6,alpha_quality=100)
    return buf.getvalue()


def check(data):
    images={}
    masks={}
    total=0
    assert list(data)==[a.__name__ for a in ART]
    for name,uri in data.items():
        assert uri.startswith(PREFIX)
        blob=base64.b64decode(uri[len(PREFIX):],validate=True)
        total+=len(blob)
        with Image.open(BytesIO(blob)) as im:
            assert im.format=='WEBP' and im.size==SIZE and im.mode=='RGBA'
            assert not (im.getexif() or im.info.get('xmp') or im.info.get('icc_profile'))
            alpha=im.getchannel('A')
            x,y,a,b=alpha.getbbox()
            assert alpha.getextrema()==(0,255) and min(x,y,SIZE[0]-a,SIZE[1]-b)>=5
            mask=alpha.point(lambda v: 255 if v>=128 else 0)
            masks[name]=mask
            images[name]=im.copy()
            print(f'{name:8s} {len(blob):6d} B   bbox={x:3},{y:3}..{a:3},{b:3}  fill={mask.histogram()[255]/(im.width*im.height):.1%}')
    def iou(a,b):
        m,n=masks[a],masks[b]
        return ImageChops.darker(m,n).histogram()[255]/ImageChops.lighter(m,n).histogram()[255]
    closest=max((iou(a,b),a,b) for a,b in itertools.combinations(masks,2))
    assert closest[0]<.90 and total<=320000
    print('closest masks (IoU): %.3f %s / %s'%closest,'; WebP:',total,'bytes')
    return images


def contact(images):
    pale,night='#f3e8cc','#162b32'
    sheet=Image.new('RGB',(4*252,3*338),'#7d826e')
    for i,im in enumerate(images.values()):
        x,y=i%4*252,i//4*338
        def tile(x,y,w,h,side,c):
            t=im.resize((side,round(side*im.height/im.width)),Image.Resampling.LANCZOS)
            sheet.paste(c,(x,y,x+w,y+h))
            sheet.paste(t,(x+(w-t.width)//2,y+(h-t.height)//2),t)
        tile(x,y,251,218,240,pale)
        tile(x,y+218,143,119,128,night)
        tile(x+143,y+218,108,59,48,pale)
        tile(x+143,y+277,108,60,48,night)
    return sheet


def main():
    drawings={p.__name__:render(p) for p in ART}
    for quality in (96,94,91,88,85,82):
        packed={name:webp(im,quality) for name,im in drawings.items()}
        if sum(map(len,packed.values()))<=320000:
            break
    data={key:PREFIX+base64.b64encode(blob).decode('ascii') for key,blob in packed.items()}
    payload=json.dumps(data,separators=(',',':')).encode('ascii')
    preview=contact(check(json.loads(payload)))
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'rooftops.json').write_bytes(payload)
    preview.save(OUT/'rooftops.png',optimize=True)
    print('quality:',quality,'JSON:',len(payload),'bytes')


if __name__=='__main__':
    main()

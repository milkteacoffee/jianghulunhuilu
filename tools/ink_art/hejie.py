"""Original Luoxia river market. No external art inputs. Run with Python, Pillow and NumPy."""
import argparse
import json
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageColor

W, H, S = 1728, 920, 2
rng = random.Random(42217)
R, I, pick = rng.uniform, rng.randint, rng.choice
rand = np.random.default_rng(17591)
# A door's anchor is the visitor's feet, not the centre of the roof.
DOORS = dict(gate=(8,44), inn=(26,35), shop=(17,65), tea=(29,78), smith=(67,35),
             stable_service=(84,50), office=(65,71), huai=(85,74), river_guest=(29,43))
ROUTES = [(4,44,19,44),(19,44,19,35),(19,35,39,35),(39,35,60,35),
          (60,35,75,35),(19,44,29,44),(29,44,29,43),
          (26,35,26,54),(26,54,36,54),(26,54,26,65),(10,65,36,65),
          (36,54,36,65),(36,65,36,69),(36,69,57,69),(57,69,57,71),
          (57,71,75,71),(75,71,75,74),(75,74,85,74),(75,35,75,71),
          (61,50,84,50),(61,35,61,50),(10,65,10,78),(10,78,29,78)]


def point(name):
    i, j = DOORS[name]
    return 18*i+9, 10*j+5


def colour(c):
    return ImageColor.getrgb('#'+c) if isinstance(c, str) else c


def shade(c, d):
    return tuple(max(0,min(255,int(v+d))) for v in colour(c)[:3])


def target(im, ox=0, oy=0):
    global image, pen, left, top
    image, pen, left, top = im, ImageDraw.Draw(im), ox, oy


def xy(x,y):
    return round((x-left)*S), round((y-top)*S)


def box(x,y,w,h,c):
    if w>0 and h>0:
        pen.rectangle([xy(x,y),xy(x+w,y+h)], fill=colour(c))


def oval(x,y,rx,ry,c):
    pen.ellipse([xy(x-rx,y-ry),xy(x+rx,y+ry)], fill=colour(c))


def poly(points,c,edge=None):
    pen.polygon([xy(*p) for p in points], fill=colour(c), outline=colour(edge) if edge else None)


def line(points,c,w=1):
    pen.line([xy(*p) for p in points], fill=colour(c), width=max(1,round(w*S)),joint='curve')


def wash(x,y,rx,ry,c,alpha):
    # Soft glazes are restricted to their bounding rectangle.
    a,b=xy(x-rx,y-ry); u,v=xy(x+rx,y+ry)
    stamp=Image.new('RGBA',(max(1,u-a),max(1,v-b)))
    d=ImageDraw.Draw(stamp)
    for k in range(12,0,-1):
        ax,ay=rx*S*k/12,ry*S*k/12
        d.ellipse([rx*S-ax,ry*S-ay,rx*S+ax,ry*S+ay],fill=(*colour(c),int(alpha*(1-k/13)**1.35)))
    image.alpha_composite(stamp,(a,b))


def stream(y):
    return 1110-.42*y+69*np.sin(y/86)


def breadth(y):
    return 89+9*np.sin(y/48)+8*np.cos(y/116)


def noise(sx,sy):
    f=rand.normal(size=(sy,sx)).astype('float32')
    return np.asarray(Image.fromarray(f).resize((W,H),Image.Resampling.BICUBIC))


def backdrop():
    yy,xx=np.mgrid[0:H,0:W].astype('float32')
    dist=np.abs(xx-stream(yy))-breadth(yy)
    ground=noise(10,9)*10 + noise(48,42)*6 + noise(240,200)*3 + noise(W,H)*2
    soil=13*np.cos(yy/195-2)+9*np.sin(xx/181+1.3)+ground
    water=noise(10,20)*8+noise(90,600)*4+noise(W,H)*1.5
    shallow=water+np.maximum(0,dist+60)*.68+9*np.sin(yy/85)
    arr=np.empty((H,W,3),dtype=np.uint8)
    for k,(g,b) in enumerate([(96,29),(119,104),(76,111)]):
        land=g+soil*[1,.87,.45][k]+np.maximum(0,22-dist)*.72
        wet=b+shallow*[1.12,.98,.71][k]
        arr[:,:,k]=np.clip(np.where(dist<0,wet,land),0,255)
    return Image.fromarray(arr).convert('RGBA').resize((W*S,H*S),Image.Resampling.BICUBIC)


mask=np.zeros((92,96),np.uint8)
mask[:4,:]=mask[87:,:]=mask[:,:3]=mask[:,93:]=1
for j in range(92):
    h=10*j+5
    mask[j,np.abs(np.arange(96)*18+9-stream(h))<breadth(h)+8]=2
for j in (35,69):
    mask[j-2:j+3,39:61]=0
for i,j,u,v in ROUTES:
    assert i==u or j==v
    assert not mask[min(j,v):max(j,v)+1,min(i,u):max(i,u)+1].any(),(i,j,u,v)


def occupy(x,y,w,h,kind=1):
    a=max(0,round(x/18)); b=max(0,round(y/10))
    e=min(96,round((x+w)/18)); f=min(92,round((y+h)/10))
    mask[b:f,a:e]=kind


def fleck(x,y,size,c):
    poly([(x-size,y),(x+.2*size,y-.62*size),(x+size,y-.22*size),(x+.4*size,y+.28*size)],c)


def rock(x,y,r):
    col=pick(['59625a','626e68','616a62','7d8270','536762'])
    poly([(x-r,y),(x-r*.54,y-r*.66),(x+r*.35,y-r*.83),(x+r,y-r*.2),(x+r*.75,y+r*.19),(x-r*.6,y+r*.26)],shade(col,-27))
    poly([(x-r,y),(x-r*.54,y-r*.66),(x+.35*r,y-r*.83),(x+r*.8,y-.36*r),(x+r*.35,y),(x-r*.43,y+.13*r)],col)
    poly([(x-r*.8,y-r*.27),(x-r*.54,y-r*.66),(x+.35*r,y-r*.83),(x-r*.18,y-r*.4)],shade(col,35))
    line([(x-r*.53,y-r*.64),(x+.3*r,y-r*.8)],'c9bd99',.7)


def river():
    for _ in range(2300):
        y=R(0,H); r=breadth(y); x=stream(y)+R(-r+8,r-8)
        w=R(.8,13);line([(x-w,y),(x,y+R(-.7,.7)),(x+w*.65,y)],pick(['57908a','408886','4c9090','5e9a93','256368','a2be9f']),.65)
    for side in (-1,1):
        edge=[(stream(y)+side*breadth(y),y) for y in range(-8,H+10,3)]
        line(edge,'264e44',13);line(edge,'8a9b77',5)
        for x,y in edge[::3]:
            x+=R(-6,7);rock(x,y,R(5,14))
            for j in range(I(2,5)):
                a=x+side*R(4,14);b=y+R(-8,9)
                line([(a,b),(a+R(-5,5),b-R(3,14))],pick(['9ba356','47683d','b9af66','678147']),1.1)
    for _ in range(45):
        y=R(15,H-5);x=stream(y)+pick([-1,1])*R(42,73)
        for k in range(I(4,14)):
            a=x+R(-15,14);b=y+R(-8,9);r=R(2,6)
            oval(a,b+1,r,r*.5,'1c4d41');oval(a,b,r,r*.46,pick(['568458','78a166','86a357','527659']))
            if I(0,9)==3:oval(a,b-2,2.5,1.8,'f4aca1');oval(a,b-3,1,.8,'fff0c2')


def footway(x,y,u,v,broad):
    tall=x==u
    if u<x or v<y:x,y,u,v=u,v,x,y
    n=round(u-x+v-y);w=R(22,27) if broad else R(14,19)
    def pt(a,b):return (x+b*1.34,y+a) if tall else (x+a,y+b)
    for d,col in [(9,'747b55'),(6,'999065'),(2,'a99b74'),(0,'b4a680')]:
        edge=[]
        for side in [-1,1]:
            for i in range(-12,n+13,5):edge.append(pt(i if side<0 else n-i,side*(w+d+R(-2.5,2.5))))
        poly(edge,col)
    a=-10
    while a<n+9:
        step=I(10,16) if tall else I(19,29); k=-w+R(-1,2)
        while k<w-1:
            width=min(w-k,R(7,15) if not tall else R(12,22))
            if width<2:break
            c=shade(pick(['aaa182','bcb295','b2aa8e','b5aa8f','9b9882'] if broad else ['a79a78','b3a47b','b6a981']),R(-6,6))
            z=[pt(a+1,k+1),pt(a+step-1,k),pt(a+step,k+width-1),pt(a+R(.3,2),k+width)]
            poly(z,c,'877e65');line([z[0],z[1]],shade(c,22),.6)
            for _ in range(3):
                ax,ay=pt(a+R(1,step-1),k+R(1,width));oval(ax,ay,R(.4,1.6),.45,shade(c,-18))
            k+=width
        a+=step
    for _ in range(n//2):
        a,b=pt(R(0,n),pick([-1,1])*(w+R(0,10)));oval(a,b,R(1,3),R(.6,1.9),pick(['79794d','b4a078','676d3d','c5b68f']))


def bridge(y,stone):
    x=round(stream(y)); w=144 if not stone else 155
    wash(x,y+19,w+21,71,'082d2c',195)
    def deck(a):return y-(1-(a/w)**2)*(20 if stone else 8)
    for j in range(-w,w):
        h=deck(j);z=0 if not stone else int(24*math.sqrt(max(0,1-(j/82)**2)))
        box(x+j,h+21,1,32-z if stone else 14,'404638' if stone else '513422')
        if stone and abs(j)<84:box(x+j,h+50-z,1,4,'c7b591')
        box(x+j,h-23,1,48,shade('aaa188' if stone else '956039',9*math.cos(j/16)))
    for i in range(-w,w,16 if stone else 9):
        h=deck(i);line([(x+i,h-22),(x+i,h+23)],'544d3d' if stone else '502f21',1.4)
        line([(x+i+2,h-22),(x+i+2,h+23)],'e3cea1',.9)
        for j in range(4):
            v=R(-19,19);line([(x+i+3,h+v),(x+i+8,h+v)],'867456',.55)
    for side in [-1,1]:
        c='817860' if stone else '893c28'
        for dy,t,col in [(0,6,'443626'),(-3,3,c),(-13,3,c),(-20,5,'503827'),(-22,2,'ddba7c')]:
            line([(x+i,deck(i)+side*24+dy) for i in range(-w,w+1,3)],col,t)
        for j in range(11):
            a=-w+2*w*j/10;u=x+a;v=deck(a)+side*24
            box(u-3,v-26,7,28,c);box(u-3,v-25,2,26,shade(c,45));box(u-5,v-28,11,4,'46352a');oval(u,v-30,4,3,'d2b779')


def skiff(x,y):
    wash(x,y+5,37,74,'102c2c',204)
    for r,c in [(1,'342720'),(.90,'b47940'),(.75,'553c2c')]:
        poly([(x+r*4,y-64*r),(x+r*18,y-37*r),(x+r*18,y+29*r),(x,y+58*r),(x-r*19,y+27*r),(x-r*17,y-39*r)],c)
    for k in range(-34,35,8):line([(x-11,y+k),(x+11,y+k)],'cf995c',2)
    for k in range(-28,17):
        t=math.sin((k+28)*.066);box(x-19,y+k,38,1,shade('997144',t*45-12+(k%4)*2))
    for k in (-18,-10,12,18):line([(x+k,y-28),(x+k,y+16)],'493421',2)
    line([(x+22,y+52),(x-19,y-24)],'49321d',3);line([(x+20,y+49),(x-19,y-24)],'d9ac66',1)


LEAVES = {
    'pine':['142f30','1d433b','2a5947','42765a','61895b','98aa68'],
    'jade':['183e37','2b5842','477447','68934e','90aa58','c3c775'],
    'gold':['513120','804324','aa5827','d58030','e7a943','ffda79'],
    'red':['542325','782e25','a64326','c9552d','dd7734','ffbe62'],
    'plum':['4e3432','80504b','b07567','c68c7b','e5ac91','ffe0ba']}


def tree(x,y,r,kind):
    pal=LEAVES[kind];bark='3a2b25';h=r*1.41
    for j in range(6):
        a=x+R(-.27,.27)*r;line([(a,y+R(-2,2)),(x,y-8),(x-r*.09,y-h*.6)],bark,2+j*.55)
    line([(x,y),(x-3,y-h*.33),(x+r*.06,y-h*.62),(x,y-h)],'392e26',r*.14)
    line([(x-3,y),(x-6,y-h*.33),(x+r*.03,y-h*.62)],'96714a',r*.04)
    clouds=[]
    for j in range(15):
        a=j*2.4;u=x+math.sin(a)*R(.28,.88)*r;v=y-h*.76+math.cos(a)*r*.45
        line([(x-2,y-h*.29),(u*.6+x*.4,v+13),(u,v)],bark,R(2.5,5.5));clouds.append((v,u,R(.28,.52)*r))
    clouds.append((y-h*1.12,x-r*.12,r*.53))
    for v,u,t in sorted(clouds,reverse=True):
        oval(u,v,t,t*.59,pal[0]);oval(u-1,v-3,t*.93,t*.53,pal[1])
        for j in range(28):
            a=R(0,6.283);rad=R(.33,1.03);dx=math.cos(a)*rad;dy=math.sin(a)*rad
            col=pal[max(0,min(4,int(1.75-dy*1.6-dx*.46+R(-.8,.8))))]
            oval(u+t*dx,v+t*dy*.56,t*R(.2,.45),t*R(.1,.26),col)
        for j in range(90):
            a=R(0,6.283);rad=math.sqrt(rng.random());dx=math.cos(a)*rad;dy=math.sin(a)*rad
            col=pal[max(0,min(5,int(2.42-dy*2.1-dx*.61+R(-1.6,1.1))))]
            fleck(u+t*dx*1.2,v-3+t*dy*.65,t*R(.045,.2),shade(col,I(-8,8)))


def roof(x,y,w,depth,accent=False):
    # Swept eaves with individually modelled channels, ridge caps and end ornaments.
    col='394d51' if not accent else '4e5148'
    def at(t,a):
        u=(w*.38+w*.12*a)*t
        return x+u,y+depth*(a**.82)-abs(t)**4*(5+a*12)
    for offset,width,tone in [(10,11,'291d1b'),(7,6,'6f3924'),(4,3,'bb8144')]:
        line([(at(t,1)[0],at(t,1)[1]+offset) for t in np.linspace(-1,1,51)],tone,width)
    for j in range(10):
        z=1-j/10;pts=[at(t,z) for t in np.linspace(-1,1,51)]+[at(t,0) for t in np.linspace(1,-1,51)]
        poly(pts,shade(col,21*(1-z)));line(pts[:51],shade(col,33),.82)
    for k in range(int(w/5)+1):
        t=k*2/int(w/5)-1
        curve=[at(t,j/9) for j in range(10)]
        line(curve,shade(col,-25+I(-6,6)),2.75)
        line([(a-.7,b) for a,b in curve],shade(col,I(22,59)),1.28)
        u,v=curve[-1];oval(u,v+1,2.2,2,'1c2c2f');oval(u,v,1.45,1.18,'959679')
    for side in [-1,1]:
        u,v=at(side,1);line([at(side,0),at(side,.3),(u,v),(u+side*7,v-8)],'15272b',5)
        line([at(side,0),at(side,.3),(u,v-2),(u+side*7,v-10)],'d0a964',1.7)
        a,b=at(side,0);line([(a,b),(a+side*8,b-7),(a+side*9,b-13)],'242f2f',4);oval(a+side*9,b-13,2.2,2.8,'d8b977')
    ridge=[at(t,0) for t in np.linspace(-1,1,39)]
    line(ridge,'19282b',8);line([(a,b-2) for a,b in ridge],'908d6d',3);line([(a,b-3) for a,b in ridge],'e4cb89',.95)


def lamp(x,y,r=7):
    line([(x,y-12),(x,y+22)],'572c21',1.6)
    oval(x,y,r+1,r*1.36,'65201a');oval(x,y,r,r*1.26,'be3420');oval(x-1,y-1,r*.65,r*1.14,'e35b28');oval(x-2,y-1,r*.27,r*.92,'ffb558')
    for a in [-1,1]:box(x-r*.67,y+a*r*1.14-1,r*1.34,2,'513525')
    line([(x,y+10),(x-1,y+19)],'bc4424',2);oval(x-1,y+14,1.5,1.4,'e6b852')


def house(x,y,w,h,tag):
    dark='3c2924';wood='84492b';gloss='cf9756';wall='efd59b' if tag!='office' else 'd1c4a5'
    l=x-w/2;v=y-h
    poly([(l,y),(l+w,y),(l+w+18,y-15),(l+w+18,v-15),(l+w,v)],'52382a',dark)
    box(l,v,w,h,dark);box(l+4,v+3,w-8,h-8,wall)
    for i in range(3):
        box(l-3,y-12+i*4,w+6,4,shade('918268',i*12));line([(l-3,y-8+i*4),(l+w+3,y-8+i*4)],'4c4638',.7)
    for j in range(6):
        a=l+6+j*(w-12)/6;span=(w-12)/6-5
        if j in (2,3):box(a,v+6,span+5,h-18,'271f1b');continue
        box(a,v+10,span,h-29,wood);box(a+2,v+14,span-4,h-39,'593a27');box(a+3,v+15,span-6,h-42,'efa955' if j%2 else 'c88c46')
        for k in range(3,round(span)-2,5):box(a+k,v+13,1,h-40,dark)
        for k in range(17,h-26,7):box(a+1,v+k,span-1,1,dark)
        box(a,y-24,span+1,3,gloss);box(a,y-21,span+1,2,dark)
    for i in (0,2,4,6):
        u=l+4+i*(w-8)/6;box(u-4,v,8,h-5,dark);box(u-3,v,4,h-6,wood);box(u-3,v,1,h-7,gloss);box(u-6,y-13,12,6,'5a5950');box(u-6,y-14,12,1,'cdba91')
    if tag!='upper':
        for j in range(4):box(x-25-j*2,y-11+j*5,50+j*4,5,shade('a4987c',j*6));line([(x-25-j*2,y-6+j*5),(x+25+j*2,y-6+j*5)],'574837',1.1)
    box(l-6,v,w+12,8,'46291d');box(l-6,v+6,w+12,1,gloss)
    roof(x,v-50,w+46,47,tag=='stable_service')
    for k in (-1,1):lamp(x+k*w*.38,v+25,6.2)
    if tag=='upper':
        box(l-5,y-17,w+10,15,'48281f');box(l-7,y-19,w+14,3,gloss)
        for k in range(0,int(w+10),6):box(l-5+k,y-16,2,13,'bc7542')


def shopfront(x,y,tag):
    if tag=='gate':
        for k in [-1,1]:
            a=x+k*50;box(a-16,y-94,32,94,'3d2e23');box(a-12,y-92,23,92,'814330');box(a-8,y-90,3,87,'d59e5d');box(a-19,y-18,38,20,'746e5a');box(a-17,y-19,35,3,'baaf94')
            lamp(a-k*23,y-55,9)
        box(x-80,y-90,160,18,'5d3927');box(x-81,y-90,162,4,'b47843');roof(x,y-136,193,42);return
    if tag=='huai':tree(x,y,90,'jade');return
    if tag=='river_guest':
        oval(x,y-3,14,4,'38332c');box(x-8,y-15,6,12,'302920');box(x+2,y-15,6,12,'302920');poly([(x-9,y-36),(x+7,y-36),(x+15,y-10),(x-14,y-10)],'774249','392523');line([(x-6,y-35),(x+5,y-21),(x+7,y-11)],'efd999',2);box(x-10,y-23,20,3,'413328');oval(x,y-42,9,10,'292421');oval(x,y-52,4,4,'211e19');oval(x,y-40,7,6,'e7b078');box(x-4,y-41,1,1,'392523');box(x+3,y-41,1,1,'392523');lamp(x+15,y-18,4);return
    w={'inn':188,'smith':144,'tea':130,'office':189,'stable_service':154,'shop':148}.get(tag,160)
    if tag in ('inn','office'):house(x,y-94,w*.78,57,'upper')
    if tag=='smith':
        box(x+38,y-138,26,100,'554941');box(x+40,y-139,13,90,'917555');box(x+35,y-143,32,8,'4a4034')
        for z in range(8):box(x+38,y-137+z*7,26,1,'453e36')
    house(x,y,w,71,tag)
    if tag in ('tea','shop'):
        tone='267066' if tag=='shop' else '9c4125'
        for k in range(10):
            a=x-w/2+k*w/10;b=a+w/10
            poly([(a,y-48),(b,y-48),(b+2,y-35),(a-1,y-35)],tone if k%2 else shade(tone,14),'483226')
            oval((a+b)/2,y-34,(b-a)/2,4,tone)
        if tag=='shop':
            for j in range(3):
                box(x-94,y-14-j*10,46,3,'5a3422');
                for k in range(5):oval(x-89+k*8,y-18-j*10,4,5,pick(['d6ab52','915435','b68654','7f953c']))
        else:
            for k in (1,-1):
                a=x+k*65;box(a-14,y-7,28,10,'51321e');oval(a,y-8,18,6,'b9844e');oval(a-4,y-11,3,3,'e2dec0');oval(a+7,y-10,4,4,'704426')
    if tag=='smith':
        poly([(x-89,y),(x-78,y-38),(x-38,y-38),(x-32,y)],'423930');oval(x-61,y-18,21,11,'77301e');oval(x-61,y-18,17,8,'e86327');oval(x-62,y-20,11,5,'ffd369');box(x-87,y-8,52,5,'574537')
        for j in range(5):
            a=x+41+j*8;line([(a,y),(a+5,y-46)],'302f2d',4);line([(a-1,y-14),(a+4,y-48)],'b4c0b6',2)
        box(x+36,y-11,47,4,'6d4025')
    if tag=='stable_service':
        oval(x+29,y-19,30,13,'673522');line([(x+10,y-20),(x+3,y-40),(x-9,y-39)],'713a22',12);line([(x+12,y-24),(x+4,y-44),(x-6,y-43)],'251b19',4);oval(x-4,y-41,1.6,1.6,'e4c987')
        for k in (6,15,43,51):line([(x+k,y-17),(x+k-1,y+3)],'432c20',4)
        box(x+19,y-33,18,13,'9c4431');box(x+17,y-34,22,3,'e2af5c')


def build(out):
    base=backdrop();target(base)
    for _ in range(11000):
        x=R(0,W);y=R(0,H);fleck(x,y,R(.5,3.8),pick(['84974d','556d3c','a3a558','48633d','526b42','97a763']))
    for a,b,u,v in ROUTES:
        if (a,b,u,v)==(39,35,60,35) or (a,b,u,v)==(36,69,57,69):continue
        footway(18*a+9,10*b+5,18*u+9,10*v+5,b in (35,44,54,69,71) or u==26)
    footway(657,695,832,695,True);footway(985,695,1035,695,True)
    footway(711,355,796,355,True);footway(1022,355,1089,355,True)
    river();bridge(355,True);bridge(695,False);skiff(886,539);skiff(1136,119)
    # Market terraces, kitchen gardens, washing stones and the old post lane.
    for x,y,w,h in [(60,515,133,62),(91,122,211,89),(1262,62,182,104),(1401,570,196,43),(215,827,194,68),(553,75,206,64)]:
        occupy(x,y,w,h,3);box(x,y,w,h,'665335');box(x+2,y+2,w-4,h-4,'907045')
        for j in range(4,h,9):
            box(x+3,y+j,w-6,3,'433824')
            for i in range(6,w-4,6):fleck(x+i,y+j+1,R(2,6),pick(['7c9b44','b3bc5b','56783c','c9b45b']))
    for x,y,w in [(61,468,80),(272,379,107),(536,386,145),(1180,388,135),(1153,758,120),(1419,780,184)]:
        occupy(x,y-4,w,9,3);box(x,y-14,w,5,'53351f');box(x,y-11,w,1,'c39c5d');box(x,y-4,w,3,'5e3921')
        for a in range(x,x+w,17):box(a,y-19,4,23,'583924');box(a,y-19,1,23,'d29e5e')
    for x,y in [(347,472),(1194,542),(1384,436)]:
        occupy(x-21,y-20,42,21,1);oval(x,y,29,7,'49422a');box(x-23,y-18,46,17,'69452a');box(x-24,y-20,49,4,'c18c45')
        for j in range(18):oval(x+R(-20,20),y+R(-27,-19),3,3,pick(['bc3b20','db9e3b','8a9a44']))
        for side in [-1,1]:box(x+side*22,y-45,3,46,'4c321f')
        for j in range(9):
            a=x-27+j*6;poly([(a,y-49),(a+6,y-49),(a+8,y-36),(a-1,y-36)],'ece0b1' if j%2 else '9c402a')
    for x,y in [(283,425),(407,342),(597,340),(764,334),(1052,334),(1119,339),(1330,344),(610,534),(775,677),(1039,678),(1240,703),(1581,499)]:
        box(x,y-51,3,52,'432d24');box(x-3,y-51,20,3,'553624');lamp(x+12,y-32)
    # A dense peripheral grove is part of the terrain, not a scattering of icons.
    trees=[]
    for _ in range(285):
        x=R(-16,W+16);y=R(25,H+25)
        if 40<x<1682 and 78<y<875:continue
        if abs(x-stream(y))<breadth(y)+19:continue
        trees.append((x,y,R(32,76),pick(['pine','jade','pine','gold'])))
    for x,y in [(70,282),(246,303),(758,222),(864,127),(677,283),(88,768),(585,848),(1343,218),(1597,198),(1515,269),(1426,274),(1240,836),(1111,838),(1004,814),(1618,806),(1111,491),(1404,657),(751,643),(1670,389),(648,471),(630,423),(521,170),(128,122),(1647,611),(1046,618),(1291,601)]:
        for _ in range(3):trees.append((x+R(-26,28),y+R(-14,14),R(36,63),pick(['jade','pine','gold','red','plum'])))
    bleed=160
    leaves=Image.new('RGBA',((W+2*bleed)*S,(H+2*bleed)*S))
    roots=[]
    for x,y,r,k in sorted(trees,key=lambda p:p[1]):
        # Keep the trunk and its collision footprint on this sheet, clear of the west gate.
        if not (20 <= x <= W-20 and 19 <= y <= H-15):continue
        if x<180 and abs(y-445)<48:continue
        a=round(x/18);b=round(y/10)
        if any(min(i,u)-2<=a<=max(i,u)+2 and min(j,v)-2<=b<=max(j,v)+2 for i,j,u,v in ROUTES):continue
        if abs(x-stream(y))<breadth(y)+12:continue
        if any(abs(x-u)<(98+r*.5) and v-165<y<v+24 for u,v in map(point,DOORS)):continue
        if any(min(i,u)*18-r*.7<x<max(i,u)*18+r*.7+18 and min(j,v)*10-18<y<max(j,v)*10+r*1.7 for i,j,u,v in ROUTES):continue
        r*=.74
        rx,ry=max(16,r*.56),max(12,r*.31)
        occupy(x-rx,y-ry,2*rx,ry+13)
        roots.append([round(x,1),round(y,1),round(r,1)])
        wash(x+10,y,r*1.35,r*.53,'142f24',164)
        target(leaves,-bleed,-bleed);tree(x,y,r,k);target(base)
    for x,y in [(684,470),(571,620),(1411,593),(745,233),(1345,215)]:
        if any(min(i,u)*18-58<x<max(i,u)*18+58 and min(j,v)*10-25<y<max(j,v)*10+33 for i,j,u,v in ROUTES):continue
        # A low rock must not reclassify a trunk as a jumpable obstacle.
        if any(abs(x-tx)<34+max(21,r*.56) and abs(y-ty)<25+max(15,r*.31) for tx,ty,r in roots):
            continue
        occupy(x-33,y-23,66,34,3)
        for dx,dy,r in [(-20,-12,16),(8,-7,24),(22,0,11)]:rock(x+dx,y+dy,r)
    for _ in range(1300):
        x=R(20,W-20);y=R(15,H-8)
        if abs(x-stream(y))>breadth(y)+20:fleck(x,y,R(1,3),pick(['dd9b46','b97324','e8ca71','cc9b54']))
    # Trimmed RGBA sprites with bottom anchors, depth and independent footprint data.
    sheet=Image.new('RGBA',(2048,1024));meta={};proof=[]
    for n,tag in enumerate(DOORS):
        x,y=point(tag);guest=tag=='river_guest';sprite=Image.new('RGBA',(352*S,256*S));target(sprite,x-176,y-227)
        shopfront(x,y-19,tag)
        bb=sprite.getbbox();crop=sprite.crop(bb);w,h=round(crop.width/S),round(crop.height/S)
        crop=crop.resize((w,h),Image.Resampling.LANCZOS);u=5+(n%5)*401;v=6+(n//5)*371
        sheet.alpha_composite(crop,(u,v));ax=round(176-bb[0]/S);ay=round(227-bb[1]/S)
        meta[tag]=dict(cell=DOORS[tag],rect=[u,v,w,h],pivot=[ax,ay],size=[352,256],offset=[176-ax,227-ay])
        proof.append((crop,(x-ax,y-ay)));target(base)
        if guest:continue
        w={'huai':42,'gate':115,'inn':194,'office':196,'tea':138}.get(tag,160)
        if tag=='gate':
            for side in [-1,1]:occupy(x+side*51-14,y-64,28,47)
        else:occupy(x-w/2,y-(64 if tag=='huai' else 110),w,42 if tag=='huai' else 94)
        wash(x+19,y-26,w*.85+19,53,'172321',203)
        if tag=='huai':
            for _ in range(130):fleck(x+R(-82,87),y+R(-35,19),R(1,4),pick(['d09946','b5853b','8a773c']))
    for x,y,r in roots:
        assert mask[int(y//10),int(x//18)]==1,(x,y,r)
    for tag in DOORS:
        i,j=DOORS[tag];assert mask[j,i]==0,tag
    for i,j,u,v in ROUTES:
        assert not mask[min(j,v):max(j,v)+1,min(i,u):max(i,u)+1].any(),(i,j,u,v)
    ground=base.convert('RGB').resize((W,H),Image.Resampling.LANCZOS)
    grain=rand.normal(0,2.9,(H,W,1));ground=Image.fromarray(np.clip(np.asarray(ground)+grain,0,255).astype('uint8'))
    out.mkdir(exist_ok=True,parents=True)
    ground.save(out/'ground.webp',quality=91,method=5);sheet.save(out/'shops.webp',quality=95,method=5,exact=True)
    leaves=leaves.resize((W+2*bleed,H+2*bleed),Image.Resampling.LANCZOS)
    leaves.save(out/'trees.webp',quality=92,method=5,exact=True)
    for sprite,pos in proof:ground.paste(sprite,pos,sprite)
    ground.paste(leaves,(-bleed,-bleed),leaves)
    ground.save(out/'luoxia.webp',quality=93,method=5)
    layout=dict(bleed=bleed,roots=roots,bounds=[W,H],grid=[96,92],doors=meta,roads=ROUTES,mask=[''.join(map(str,line)) for line in mask])
    (out/'layout.json').write_text(json.dumps(layout,separators=(',',':')),encoding='utf8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    build(parser.parse_args().output)

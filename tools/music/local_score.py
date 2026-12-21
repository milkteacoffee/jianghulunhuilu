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
    ('battle', 126, 55, YU, 'lute', '00230413',
     '03.30531 23.5-321 03356865 3-21.123 55.89-86 53563121 33.51532 0-30.310'),
    ('boss', 116, 51, YU, 'bow', '00412340',
     '0-3-5-43 1-0-.310 6-5-4385 3---2101 3-45-8-9 8-653-14 5--.213- 0--3-10.'),
    ('cloud', 60, 62, GONG, 'flute', '04321430',
     '5---89 6----. 3--565 2----- .3568- 9--.86 5---32 3---..'),
    ('cloudCity', 74, 60, GONG, 'glass', '02340430',
     '2--356 8-9-86 5--.32 3----- 6-89-8 5---62 3--.15 0---..'),
    ('cloudRuin', 66, 54, ZHI, 'glass', '04023410',
     '8---3--- .2-5--6- 9-----86 5--.1--- 3---..53 6--.8985 4-.32--- 0-----..'),
    ('cloudBattle', 108, 57, ZHI, 'bow', '03140234',
     '3-5896 5--.32 1-356- 8-69-8 6-53-1 23.565 3-2-13 0--.12'),
    ('cloudBoss', 96, 50, YU, 'bow', '04310320',
     '5--.8935 6--.4213 5-6-8534 3-12-0.. 5--68-99 856-3413 2--54321 0---.353'),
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
    if voice in ('flute', 'xiao', 'bow'):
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


def render(index, title, bpm, root, mode, lead, bass, melody):
    rng = np.random.default_rng(81221 + 37*index)
    cloud = title.startswith('cloud')
    battle = title in ('battle', 'boss', 'cloudBattle', 'cloudBoss')
    dark = title in ('night', 'dungeon', 'cloudRuin', 'spire')
    bars = melody.split()
    assert len(bars) == len(bass) and len(set(map(len,bars))) == 1, title
    beats = len(bars[0]) / 2
    beat = 60 / bpm
    rounds = 4 if battle else 3
    n = round(RATE * len(bars) * beats * beat * rounds)
    mix = np.zeros((n,2))

    def add(voice, degree, when, length, level, pan=0):
        octave, step = divmod(degree, 5)
        frequency = 440 * 2 ** ((root + mode[step] + 12*octave - 69) / 12)
        if voice == 'drum': frequency = degree
        if voice == 'wood': frequency = 580 + 21*degree
        if voice in ('glass', 'bell'): length += 1.8 / beat
        if voice in ('qin', 'bass', 'lute'): length += .46 / beat
        wave = note(voice, frequency, length*beat, rng)
        start = round(RATE * (when*beat + rng.uniform(-.012,.012))) % n
        gain = level * rng.uniform(.9,1.04) * np.sqrt([1-pan,1+pan])
        m = min(n-start,len(wave))
        mix[start:start+m] += wave[:m,None] * gain
        if m < len(wave): mix[:len(wave)-m] += wave[m:,None] * gain

    for section in range(rounds):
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
            if not cloud or battle:
                add('bass',base,start,beats*.92,.27 if battle else .17,-.05)
            if battle:
                for pos in ([0, 1.5, beats-.5] if i%2==0 else [0,1,beats-1]):
                    add('drum',67 if pos==0 else 98,start+pos,.93,.47 if pos==0 else .28,.05)
                if title in ('boss','cloudBoss'):
                    add('drum',48,start+.023,1.6,.54,0)
                    add('bell',base+5,start+.055,2,.135,-.3)
                if i in (3,7):
                    for j in range(4): add('drum',117,start+beats-1+j/4,.45,.12+.05*j,-.3)
            elif title in ('journey','road'):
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
    mix=np.tanh(mix * (.158 / np.sqrt(np.mean(mix**2))))
    mix*=min(1,.82/np.abs(mix).max())
    # Suppress short Vorbis boundary transients without adding silent bars.
    edge=np.sin(np.linspace(0,np.pi/2,120))**2
    mix[:120]*=edge[:,None];mix[-120:]*=edge[::-1,None]
    dest=OUT/(title+'.ogg')
    # Bound the encoder's working buffer on Windows, even for long loops.
    with sf.SoundFile(dest,'w',RATE,2,format='OGG',subtype='VORBIS',compression_level=.55) as ogg:
        for first in range(0,n,8192):
            ogg.write(mix[first:first+8192])
    print('%-13s %5.1fs  %5d KiB' % (title,n/RATE,dest.stat().st_size//1024),flush=True)


if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    for index, score in enumerate(SCORES):
        render(index,*score)

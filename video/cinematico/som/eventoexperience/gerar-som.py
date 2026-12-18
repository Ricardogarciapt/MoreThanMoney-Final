"""Banda sonora sintetizada (sem direitos) + narração do vídeo MoreThanMoney Experience. Linha de tempo = src/projetos/evento-experience/tempo.ts.
Uso (a partir de video/cinematico): python3 som/eventoexperience/gerar-som.py  -> out/som.wav já com a voz."""
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
import glob, os, subprocess, re
import wave

SR = 48000
FPS = 30
TOTAL = 1950 / FPS + 1.5
N = int(TOTAL * SR)
rs = np.random.default_rng(42)
mus = np.zeros((N, 2))
sfx = np.zeros((N, 2))

def t_(n): return np.arange(n) / SR
def fr(f): return f / FPS
def add(buf, x, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    x = x[: N - i]
    if x.ndim == 1:
        l, r = np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)
        buf[i:i + len(x), 0] += x * gain * l * 1.41
        buf[i:i + len(x), 1] += x * gain * r * 1.41
    else:
        buf[i:i + len(x)] += x * gain
def env(n, a=0.005, d=0.3, curve=1.0):
    t = t_(n); e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d) ** curve
    return e
def lp(x, fc, order=2):
    return sosfilt(butter(order, min(fc, SR / 2 - 100) / (SR / 2), 'low', output='sos'), x)
def hp(x, fc, order=2):
    return sosfilt(butter(order, fc / (SR / 2), 'high', output='sos'), x)
def bp(x, lo, hi):
    return sosfilt(butter(2, [lo / (SR / 2), hi / (SR / 2)], 'band', output='sos'), x)
def noise(n): return rs.standard_normal(n)
def saw(f, n, ph=0.0):
    t = t_(n); return 2 * ((f * t + ph) % 1) - 1
def nota(m): return 440 * 2 ** ((m - 69) / 12)

# ---------- SFX ----------
def tick(alto=False):
    n = int(0.05 * SR); x = bp(noise(n), 2500, 7000) * env(n, 0.0005, 0.008)
    x += np.sin(2 * np.pi * (1800 if alto else 1200) * t_(n)) * env(n, 0.0005, 0.012) * 0.6
    return x
def whoosh(dur=0.8, sobe=True):
    n = int(dur * SR); x = noise(n); t = t_(n)
    fc = np.linspace(300, 6000, n) if sobe else np.linspace(6000, 300, n)
    out = np.zeros(n); blk = 1024
    for i in range(0, n, blk):
        out[i:i + blk] = bp(x[i:i + blk], max(100, fc[i] * 0.5), fc[i])
    e = np.sin(np.pi * t / dur) ** 2
    return out * e * 1.5
def riser(dur=1.5):
    n = int(dur * SR); t = t_(n)
    f = 200 * (2 ** (3 * t / dur))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.3 + hp(noise(n), 1500) * 0.4 * (t / dur) ** 2
    return x * (t / dur) ** 1.5
def impacto(grave=1.0):
    n = int(2.2 * SR); t = t_(n)
    f = 110 * np.exp(-t * 6) + 38
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.7) * 1.2 * grave
    x += lp(noise(n), 1800) * env(n, 0.001, 0.18) * 0.8
    return x
def ping(f0=1568, dur=0.6):
    n = int(dur * SR); t = t_(n)
    return (np.sin(2 * np.pi * f0 * t) + 0.4 * np.sin(2 * np.pi * f0 * 2.01 * t)) * env(n, 0.002, 0.12)
def notificacao():
    a = ping(1318, 0.3); b = ping(1760, 0.5)
    x = np.zeros(int(0.6 * SR)); x[:len(a)] += a; x[int(0.09 * SR):int(0.09 * SR) + len(b)] += b[: len(x) - int(0.09 * SR)]
    return x
def glitch():
    n = int(0.22 * SR); x = np.sign(np.sin(2 * np.pi * 90 * t_(n))) * 0.3
    x *= (rs.random(n // 400 + 1).repeat(400)[:n] > 0.4)
    return bp(x + noise(n) * 0.3, 200, 5000) * 1.3
def brilho(dur=2.4):
    n = int(dur * SR); x = np.zeros(n)
    for _ in range(70):
        f0 = rs.uniform(2000, 6000); m = int(0.25 * SR); st = rs.uniform(0, dur - 0.26)
        g = np.sin(2 * np.pi * f0 * t_(m)) * env(m, 0.003, 0.06)
        i = int(st * SR); x[i:i + m] += g * rs.uniform(0.1, 0.35)
    return x * np.linspace(0.3, 1, n)
def pop():
    n = int(0.12 * SR); t = t_(n); f = 900 * np.exp(-t * 30) + 300
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.04)
def tecla():
    n = int(0.04 * SR); return bp(noise(n), 1500, 6000) * env(n, 0.0005, 0.006) * rs.uniform(0.5, 1)
def ding():
    n = int(1.2 * SR); t = t_(n)
    return sum(np.sin(2 * np.pi * nota(84) * k * t) * (0.6 / k) for k in (1, 2.76, 5.4)) * env(n, 0.002, 0.35)
def vento(dur):
    n = int(dur * SR); x = lp(noise(n), 700) * 0.6
    return x * np.sin(np.pi * t_(n) / dur)

# ---------- MÚSICA ----------
BPM = 120; BEAT = 60 / BPM
def pad(midis, dur, brilho_fc=1800):
    n = int(dur * SR); x = np.zeros(n)
    for m in midis:
        for det in (-0.12, 0, 0.11):
            x += saw(nota(m + det), n, rs.random())
    x = lp(x / (len(midis) * 3), brilho_fc, 2)
    a = int(0.4 * SR); e = np.ones(n); e[:a] = np.linspace(0, 1, a); e[-a:] = np.linspace(1, 0, a)
    return x * e
def baixo(m, dur):
    n = int(dur * SR); t = t_(n)
    return (np.sin(2 * np.pi * nota(m) * t) + 0.3 * lp(saw(nota(m), n), 400)) * env(n, 0.01, dur * 0.8, 0.5)
def bombo():
    n = int(0.5 * SR); t = t_(n); f = 150 * np.exp(-t * 25) + 45
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.22) * 1.4
def palma():
    n = int(0.25 * SR); x = bp(noise(n), 900, 4000)
    e = np.zeros(n)
    for o in (0, 0.01, 0.022): i = int(o * SR); e[i:] += env(n - i, 0.0005, 0.05)
    return x * e * 0.8
def chimbal():
    n = int(0.06 * SR); return hp(noise(n), 7000) * env(n, 0.0005, 0.02)
def arp_nota(m, dur=0.22):
    n = int(dur * SR); x = lp(saw(nota(m), n) + 0.5 * np.sign(np.sin(2 * np.pi * nota(m + 12) * t_(n))), 3500)
    return x * env(n, 0.002, 0.09)

# ---------- LINHA DE TEMPO ----------
TS = open('src/projetos/evento-experience/tempo.ts').read()
C = {k: int(v) for k, v in re.findall(r'(\w+): \{ de: (\d+)', TS)}
FALAS = [float(x) for x in re.search(r'FALAS = \[([^\]]+)\]', TS).group(1).split(',')]
FIM = 1800

def braam(m=33, dur=2.8):
    n = int(dur * SR); x = np.zeros(n)
    for d in (-0.15, 0, 0.13): x += saw(nota(m + d), n, rs.random()) + 0.7 * saw(nota(m + 12 + d), n, rs.random())
    x = lp(x, 900) * env(n, 0.02, dur * 0.55)
    return np.tanh(x * 1.6) * 0.8
def tambor():
    n = int(1.2 * SR); t = t_(n); f = 90 * np.exp(-t * 9) + 42
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.4) * 1.4 + lp(noise(n), 900) * env(n, 0.001, 0.08) * 0.6

# SFX: impactos em todas as passagens (lançamento agressivo)
for c in ('regras', 'juntos', 'revelacao', 'pilares', 'bilhetes', 'lugares', 'cta'):
    add(sfx, whoosh(0.7), fr(C[c]) - 0.45, 0.55)
    add(sfx, impacto(1.0), fr(C[c]), 0.7)
add(sfx, impacto(0.8), fr(10), 0.6)
add(sfx, riser(2.6), fr(C['revelacao']) - 2.6, 0.7)
add(sfx, braam(33, 3.5), fr(C['revelacao'] + 38), 0.9)
add(sfx, brilho(2.6), fr(C['revelacao'] + 70), 0.4)
for i in range(4): add(sfx, whoosh(0.5), fr(C['pilares'] + 10 + i * 14), 0.35, pan=-0.6 + i * 0.4)
for i in range(3): add(sfx, impacto(0.5), fr(C['bilhetes'] + 8 + i * 12), 0.4)
for i in range(5): add(sfx, pop(), fr(C['bilhetes'] + 110 + i * 8), 0.35, pan=(i / 2) - 1)
t = fr(C['lugares'] + 6)
while t < fr(C['lugares'] + 60): add(sfx, tick(True), t, 0.35); t += 0.06
add(sfx, ding(), fr(C['lugares'] + 62), 0.35)
add(sfx, riser(2.0), fr(C['cta']) - 2.0, 0.6)
add(sfx, braam(28, 4), fr(C['cta'] + 4), 0.8)

# MÚSICA: drone + pulso até à revelação, depois progressão épica com tambores
BPM = 128; BEAT = 60 / BPM
n = int(fr(C['revelacao']) * SR)
drone = lp(saw(nota(26), n) + saw(nota(26.08), n) + 0.6 * saw(nota(38), n), 320) * np.linspace(0.4, 1, n)
add(mus, drone, 0, 0.24)
for b in range(int(2 / BEAT), int(fr(C['revelacao']) / BEAT)):
    add(mus, bombo(), b * BEAT, 0.45 if b * BEAT < fr(C['juntos']) else 0.6)
    if b * BEAT > fr(C['regras']):
        add(mus, lp(saw(nota(38 if b % 4 else 41), int(0.18 * SR)), 1000) * env(int(0.18 * SR), 0.003, 0.08), b * BEAT, 0.3)
        add(mus, lp(saw(nota(38), int(0.18 * SR)), 1000) * env(int(0.18 * SR), 0.003, 0.08), b * BEAT + BEAT / 2, 0.22)
PROG = [(50, [50, 53, 57, 62], 38), (46, [46, 50, 53, 58], 34), (41, [41, 45, 48, 53], 41), (48, [48, 52, 55, 60], 36)]
ARP = [0, 2, 1, 3, 2, 1, 3, 2]
inicio = fr(C['revelacao'] + 38); compasso = 4 * BEAT
c = 0
while inicio + c * compasso < fr(C['cta']):
    tc = inicio + c * compasso; raiz, acorde, bx = PROG[c % 4]
    add(mus, pad(acorde, compasso + 0.4, 2400), tc, 0.32)
    add(mus, baixo(bx - 12, compasso), tc, 0.5)
    for s in range(16):
        add(mus, arp_nota(acorde[ARP[s % 8]] + (12 if s >= 8 else 0)), tc + s * BEAT / 4, 0.08, pan=0.35 if s % 2 else -0.35)
    for b in range(4):
        add(mus, bombo(), tc + b * BEAT, 0.55)
        if b in (1, 3): add(mus, palma(), tc + b * BEAT, 0.33)
    for e8 in range(8): add(mus, chimbal(), tc + e8 * BEAT / 2, 0.16 if e8 % 2 else 0.1, pan=0.4)
    if c % 2 == 0: add(mus, tambor(), tc, 0.5)
    c += 1
add(mus, pad([38, 50, 57, 62, 65, 69], 8, 2200), fr(C['cta']), 0.4)
add(mus, baixo(26, 7), fr(C['cta']), 0.5)

# ---------- MISTURA ----------
def reverb(x, seg=2.2, wet=0.25):
    n = int(seg * SR); ir = noise(n) * np.exp(-t_(n) * 3.2 / seg); ir = lp(ir, 5000); ir /= np.sqrt(np.sum(ir ** 2))
    out = np.zeros_like(x)
    for ch in range(2): out[:, ch] = fftconvolve(x[:, ch], ir)[: len(x)]
    return x * (1 - wet) + out * wet * 1.6
mus = reverb(mus, 2.6, 0.28); sfx = reverb(sfx, 1.6, 0.18)
lvl = sosfilt(butter(1, 8 / (SR / 2), output='sos'), np.abs(lp(sfx[:, 0] + sfx[:, 1], 150)))
mus *= (1 / (1 + lvl * 1.2))[:, None]

# voz (clone Fish do Ricardo), um pouco mais lenta para dicção clara
voz = np.zeros(N)
pasta = os.environ.get('VOZ', 'som/eventoexperience/narracao/pt')
for i, t in enumerate(FALAS, 1):
    fs = glob.glob(os.path.join(pasta, f'fala{i:02d}.*'))
    if not fs: print('falta fala', i); continue
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', fs[0], '-af', 'atempo=0.95', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    nz = np.where(np.abs(x) > 0.02 * np.abs(x).max())[0]; x = x[max(0, nz[0] - 800):] if len(nz) else x
    x = x / (np.sqrt(np.mean(x[np.abs(x) > 0.01] ** 2)) + 1e-9) * 0.17
    a = int(t * SR); x = x[: N - a]; voz[a:a + len(x)] += x
    print(f'fala{i:02d} {len(x)/SR:.2f}s em {t}s')
voz = sosfilt(butter(2, 90 / (SR / 2), 'high', output='sos'), voz)
voz = np.tanh(voz * 2.2) / 2.2 * 1.25
duck = 1 / (1 + sosfilt(butter(1, 6 / (SR / 2), output='sos'), np.abs(voz)) * 18)
mix = mus * (0.35 + 0.65 * duck)[:, None] + sfx * (0.6 + 0.4 * duck)[:, None] + voz[:, None]
fi = int(0.3 * SR); mix[:fi] *= np.linspace(0, 1, fi)[:, None]
fim = int(FIM / FPS * SR); fo = int(1.6 * SR); mix[fim - fo:fim] *= np.linspace(1, 0, fo)[:, None]; mix = mix[:fim]
mix = np.tanh(mix * 1.1) / np.tanh(1.1); mix *= 0.89 / np.max(np.abs(mix))
with wave.open('out/som.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype(np.int16).tobytes())
print('ok', len(mix) / SR, 's')

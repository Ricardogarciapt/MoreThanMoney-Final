# Prepara uma aula da AIDA: voz Fish frase a frase, linha do tempo por cena, envelope de amplitude (avatar a falar).
# uso: python3 build.py <aula.json> <pt|en> <pasta-saida>
import sys, json, re, os, subprocess, urllib.request, hashlib, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np

src, lang, out = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
A = json.load(open(src))
VOZ = {'pt': 'f83faec836b84a1a9cd2c90af1cd9149', 'en': os.environ.get('IVY_VOZ', '9a9cf47702da476aa4629e2506d4a857')}[lang]
SPEED = 0.85 if lang == 'pt' else 0.92
CACHE = '/tmp/aida-work/tts'; os.makedirs(CACHE, exist_ok=True)
FPS = 25
SR = 44100

def run(*a): subprocess.run(a, check=True)

def tts(frase):
    k = hashlib.md5((VOZ + frase + str(SPEED)).encode()).hexdigest()
    t = f'{CACHE}/{k}.wav'
    if os.path.exists(t): return t
    body = json.dumps({"text": frase, "reference_id": VOZ, "format": "wav", "normalize": True, "prosody": {"speed": SPEED}}).encode()
    for tent in range(8):
        try:
            r = urllib.request.Request('https://api.fish.audio/v1/tts', data=body,
                                       headers={'Authorization': 'Bearer x', 'model': 's1', 'Content-Type': 'application/json'})
            raw = urllib.request.urlopen(r, timeout=180).read(); break
        except Exception:
            if tent == 7: raise
            import time; time.sleep(12 * (tent + 1))
    p = t + '.raw.wav'; open(p, 'wb').write(raw)
    run('ffmpeg', '-v', 'error', '-y', '-i', p, '-af',
        'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
        '-ar', str(SR), '-ac', '1', '-sample_fmt', 's16', t)
    os.remove(p); return t

def ler(p):
    with wave.open(p) as w: return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768

def frases(txt): return [f.strip() for f in re.split(r'(?<=[.!?:])\s+', txt) if f.strip()]

cenas = A['cenas']
todas = [f for c in cenas for f in frases(c[lang]['fala'])]
with ThreadPoolExecutor(2) as ex: list(ex.map(tts, todas))

PAUSA, ABRE, FECHA = 0.45, 0.8, 1.3   # pausa entre frases, respiro no início e no fim de cada cena
audio, linha, t = [], [], 0.0
for c in cenas:
    v = c[lang]
    ini = t
    audio.append(np.zeros(int(ABRE * SR), np.float32)); t += ABRE
    fr = []
    for f in frases(v['fala']):
        x = ler(tts(f)); d = len(x) / SR
        fr.append({'t0': round(t, 3), 't1': round(t + d, 3), 'txt': f})
        audio.append(x); t += d
        audio.append(np.zeros(int(PAUSA * SR), np.float32)); t += PAUSA
    audio.append(np.zeros(int(FECHA * SR), np.float32)); t += FECHA
    cena = {k: v2 for k, v2 in c.items() if k not in ('pt', 'en')}
    cena.update({k: v2 for k, v2 in v.items() if k != 'fala'})
    cena.update({'ini': round(ini, 3), 'dur': round(t - ini, 3), 'frases': fr})
    linha.append(cena)

voz = np.concatenate(audio)
with wave.open(f'{out}/voz.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(voz, -1, 1) * 32767).astype(np.int16).tobytes())

# envelope por frame (0..1) para o avatar «falar»
n = int(len(voz) / SR * FPS) + 1
hop = SR // FPS
env = np.array([np.sqrt(np.mean(voz[i * hop:(i + 1) * hop] ** 2) + 1e-9) for i in range(n)])
env = env / (np.percentile(env, 97) + 1e-9)
env = np.clip(env, 0, 1)
sm = np.copy(env)
for i in range(1, n): sm[i] = max(env[i], sm[i - 1] * 0.82)
json.dump({'fps': FPS, 'dur': round(len(voz) / SR, 3), 'kicker': A['kicker'][lang], 'rodape': A['rodape'][lang],
           'lang': lang, 'cenas': linha, 'env': [round(float(e), 3) for e in sm]},
          open(f'{out}/linha.json', 'w'), ensure_ascii=False)
print(out, round(len(voz) / SR, 1), 's')

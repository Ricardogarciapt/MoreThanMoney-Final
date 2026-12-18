#!/usr/bin/env python3
"""Narração (voz Fish do Ricardo) + música para o reel de demonstração, por língua.
  python3 video/demo-apps/audio.py <pt|fr|en> <pasta-saida>
Gera <pasta>/<p>-NN.mp3 por frase, acerta o "dur" de cada segmento no roteiro.json (fala + 0,35 s)
e escreve <pasta>/<p>-voz.wav e <p>-musica.wav para o render.sh.
A Fish passa pelo proxy da nuvem (Authorization: Bearer proxy)."""
import json, os, subprocess, sys, wave
import numpy as np
L, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AQUI = os.path.dirname(os.path.abspath(__file__))
ROT = os.path.join(AQUI, '../cinematico/src/projetos/demo-apps/roteiro.json')
SOM = os.path.join(AQUI, '../cinematico/som/anuncio-reel/sintese.py')
VOZ = '1e0fa8b490c744acba94da72710e6db2'; SR = 48000; INICIO = 0.3; CAUDA = 1.4
R = json.load(open(ROT))

def tts(texto, saida):
    if os.path.exists(saida) and os.path.getsize(saida) > 2000: return
    corpo = json.dumps({'text': texto, 'reference_id': VOZ, 'format': 'mp3', 'mp3_bitrate': 192, 'normalize': True, 'latency': 'normal'})
    for tent in range(4):
        r = subprocess.run(['curl', '-s', '-o', saida, '-w', '%{http_code}', 'https://api.fish.audio/v1/tts', '-H', 'Authorization: Bearer proxy',
                            '-H', 'Content-Type: application/json', '-H', 'model: s2.1-pro-free', '--data-binary', corpo], capture_output=True, text=True)
        if r.stdout.strip() == '200' and os.path.getsize(saida) > 2000: return
        print('tts falhou', r.stdout, saida)
    raise SystemExit('sem voz')

def ler(mp3):
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
                          '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(pcm, np.int16).astype(np.float32) / 32768

for p in ('p1', 'p2'):
    segs = R[L][p]['segs']; falas = []
    for i, s in enumerate(segs):
        mp3 = os.path.join(OUT, f'{p}-{i+1:02d}.mp3'); tts(s.get('fala', s['texto']), mp3); a = ler(mp3); falas.append(a)
        d = len(a) / SR + 0.35
        if s['tipo'] == 'video': d = min(max(d, 4.0), 7.6)
        if len(a) / SR + 0.1 > d: print('AVISO: fala mais longa que o plano', p, i + 1, len(a) / SR)
        s['dur'] = round(d, 3)
    total = INICIO + sum(s['dur'] for s in segs) + CAUDA
    voz = np.zeros(int(total * SR) + SR, np.float32); t = INICIO; cortes = []
    for s, a in zip(segs, falas):
        i0 = int((t + 0.08) * SR); voz[i0:i0 + len(a)] += a[:len(voz) - i0]; cortes.append(round(t, 3)); t += s['dur']
    voz = voz[:int(total * SR)]
    with wave.open(os.path.join(OUT, f'{p}-voz.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(voz, -1, 1) * 32767).astype(np.int16).tobytes())
    tempos = {'total': round(total, 3), 'cortes': cortes[1:], 'impactos': [cortes[0] + 0.2, cortes[-1] + 0.2], 'risers': [max(0.5, cortes[-1] - 1.2)], 'pulso_desde': cortes[1] if len(cortes) > 1 else 0}
    json.dump(tempos, open(os.path.join(OUT, f'{p}-tempos.json'), 'w'))
    subprocess.run(['python3', SOM, os.path.join(OUT, f'{p}-tempos.json'), os.path.join(OUT, f'{p}-musica.wav')], check=True)
    print(L, p, 'total', round(total, 2), 's')
json.dump(R, open(ROT, 'w'), ensure_ascii=False, indent=1)

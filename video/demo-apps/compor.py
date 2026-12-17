#!/usr/bin/env python3
"""Mão real + ecrãs reais: mete as capturas da app no ecrã verde de um clipe de mão a segurar o telemóvel.

  python3 video/demo-apps/compor.py plano.json saida.mp4

plano.json = {
  "clipe": "maos/x.mp4", "inicio": 0.0, "duracao": 6.0,      # trecho do clipe (s)
  "capturas": "capturas/",                                    # pasta com <id>.png, <id>-longo.png, <id>.json
  "ecras": [ {"id": "feed", "de": 0, "ate": 3, "rolar": [0, 900], "rolar_de": 1.0, "rolar_ate": 2.6}, ... ],
  "largura": 1080, "altura": 1920, "fps": 30, "espelhar": false
}
Os tempos dos ecrãs contam desde o início do trecho. "rolar" em px CSS (390 de largura) desliza o meio do ecrã
entre o cabeçalho e a barra de baixo, que ficam parados (alturas do <id>.json).
O verde é detectado em cada fotograma (sem tracking): o dedo e a mão ficam por cima porque só se troca o verde.
"""
import json, os, subprocess, sys
import cv2
import numpy as np

plano = json.load(open(sys.argv[1])); SAIDA = sys.argv[2]
base = os.path.dirname(os.path.abspath(sys.argv[1]))
P = lambda p: p if os.path.isabs(p) else os.path.join(base, p)
W, H, FPS = plano.get('largura', 1080), plano.get('altura', 1920), plano.get('fps', 30)
CAP = P(plano['capturas'])
ESCALA = 3  # capturas @3x

_cache = {}
def carregar(i):
    if i in _cache: return _cache[i]
    normal = cv2.imread(os.path.join(CAP, f'{i}.png'), cv2.IMREAD_COLOR)
    lp = os.path.join(CAP, f'{i}-longo.png')
    longo = cv2.imread(lp, cv2.IMREAD_COLOR) if os.path.exists(lp) else None
    mj = os.path.join(CAP, f'{i}.json')
    meta = json.load(open(mj)) if os.path.exists(mj) else {}
    _cache[i] = (normal, longo, meta); return _cache[i]

def suave(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)

def ecra_em(e, t):
    normal, longo, meta = carregar(e['id'])
    if not e.get('rolar') or longo is None: return normal
    r0, r1 = e['rolar']; a, b = e.get('rolar_de', e['de']), e.get('rolar_ate', e['ate'])
    off = int((r0 + (r1 - r0) * suave((t - a) / max(0.01, b - a))) * ESCALA)
    topo = int(meta.get('topo', 0) * ESCALA); fundo = int(meta.get('fundo', 0) * ESCALA)
    h = normal.shape[0]; out = normal.copy()
    meio_h = h - topo - fundo
    off = max(0, min(off, longo.shape[0] - topo - meio_h - fundo))
    out[topo:topo + meio_h] = longo[topo + off: topo + off + meio_h]
    return out

def ecra_composto(t):
    es = plano['ecras']; X = 0.22  # transição cruzada (s)
    atual = next((e for e in es if e['de'] <= t < e['ate']), es[-1] if t >= es[-1]['ate'] else es[0])
    img = ecra_em(atual, t)
    i = es.index(atual)
    if i + 1 < len(es) and t > atual['ate'] - X:
        k = suave((t - (atual['ate'] - X)) / X)
        img = cv2.addWeighted(img, 1 - k, ecra_em(es[i + 1], t), k, 0)
    return img

def ordenar(pts):
    pts = pts.astype(np.float32); s = pts.sum(1); d = np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], np.float32)

def mascara_verde(f):
    hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
    m = cv2.inRange(hsv, (35, 70, 50), (90, 255, 255))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return m

def quad_do_verde(m):
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cs: return None
    c = max(cs, key=cv2.contourArea)
    if cv2.contourArea(c) < m.size * 0.01: return None
    hull = cv2.convexHull(c)
    per = cv2.arcLength(hull, True)
    for eps in (0.02, 0.03, 0.05, 0.08):
        ap = cv2.approxPolyDP(hull, eps * per, True)
        if len(ap) == 4: return ordenar(ap.reshape(4, 2))
    return ordenar(cv2.boxPoints(cv2.minAreaRect(hull)))

def main():
    clipe = P(plano['clipe']); ini = plano.get('inicio', 0); dur = plano['duracao']
    cap = cv2.VideoCapture(clipe); fps_in = cap.get(cv2.CAP_PROP_FPS) or 30
    n = int(round(dur * FPS))
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', SAIDA], stdin=subprocess.PIPE)
    q_suave = None; ultimo = None
    for k in range(n):
        t = k / FPS
        cap.set(cv2.CAP_PROP_POS_MSEC, (ini + t * plano.get('velocidade', 1.0)) * 1000)
        ok, f = cap.read()
        if not ok: f = ultimo
        ultimo = f
        if plano.get('espelhar'): f = cv2.flip(f, 1)
        # enquadrar o clipe em W×H (cobrir, com zoom/posição opcionais)
        z = plano.get('zoom', 1.0); fh, fw = f.shape[:2]; s = max(W / fw, H / fh) * z
        f = cv2.resize(f, (int(fw * s + 0.5), int(fh * s + 0.5)), interpolation=cv2.INTER_LANCZOS4)
        cx, cy = plano.get('centro', [0.5, 0.5])
        x0 = int(min(max(0, f.shape[1] * cx - W / 2), f.shape[1] - W)); y0 = int(min(max(0, f.shape[0] * cy - H / 2), f.shape[0] - H))
        f = f[y0:y0 + H, x0:x0 + W].copy()
        m = mascara_verde(f)
        q = quad_do_verde(m)
        if q is not None:
            q_suave = q if q_suave is None or np.abs(q - q_suave).max() > 60 else q_suave * 0.55 + q * 0.45
        if q_suave is None: ff.stdin.write(f.tobytes()); continue
        tl, tr, br, bl = q_suave
        qw = (np.linalg.norm(tr - tl) + np.linalg.norm(br - bl)) / 2; qh = (np.linalg.norm(bl - tl) + np.linalg.norm(br - tr)) / 2
        img = ecra_composto(t)
        ih, iw = img.shape[:2]; alvo = qw / qh
        if iw / ih > alvo:  # recortar lados
            nw = int(ih * alvo); xo = (iw - nw) // 2; img = img[:, xo:xo + nw]
        else:               # recortar em baixo (mantém o topo da app)
            img = img[:int(iw / alvo)]
        ih, iw = img.shape[:2]
        M = cv2.getPerspectiveTransform(np.float32([[0, 0], [iw, 0], [iw, ih], [0, ih]]), q_suave)
        warp = cv2.warpPerspective(img, M, (W, H), flags=cv2.INTER_AREA if iw > qw else cv2.INTER_CUBIC)
        # alfa: verde suavizado, limitado ao ecrã (com folga), para não apanhar verdes do cenário
        area = np.zeros_like(m); cv2.fillConvexPoly(area, q_suave.astype(np.int32), 255)
        area = cv2.dilate(area, np.ones((9, 9), np.uint8))
        hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV).astype(np.float32)
        verde = np.clip((hsv[..., 1] - 50) / 60, 0, 1) * ((hsv[..., 0] > 33) & (hsv[..., 0] < 92)) * np.clip((hsv[..., 2] - 40) / 40, 0, 1)
        a = cv2.GaussianBlur(verde * (area / 255.0), (3, 3), 0)[..., None]
        # tirar o reflexo verde da pele/bordas
        fb = f.astype(np.float32); g = fb[..., 1]; lim = np.maximum(fb[..., 0], fb[..., 2]) * 1.05
        fb[..., 1] = np.where(area > 0, np.minimum(g, lim), g)
        out = fb * (1 - a) + warp.astype(np.float32) * a
        ff.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close(); ff.wait(); print('feito', SAIDA)

if __name__ == '__main__':
    main()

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

def ecra_composto(t, es=None):
    es = es or plano['ecras']; X = 0.22 if es[min(len(es)-1, 1)].get('entrada') != 'deslizar' else 0.38  # transição cruzada (s)
    atual = next((e for e in es if e['de'] <= t < e['ate']), es[-1] if t >= es[-1]['ate'] else es[0])
    img = ecra_em(atual, t)
    i = es.index(atual)
    if i + 1 < len(es) and t > atual['ate'] - X:
        k = suave((t - (atual['ate'] - X)) / X)
        prox = ecra_em(es[i + 1], t)
        if es[i + 1].get('entrada') == 'deslizar':
            h, w = img.shape[:2]; prox = cv2.resize(prox, (w, int(prox.shape[0] * w / prox.shape[1])))[:h]
            if prox.shape[0] < h: prox = cv2.copyMakeBorder(prox, 0, h - prox.shape[0], 0, 0, cv2.BORDER_CONSTANT)
            dx = int(w * k); out = np.zeros_like(img); out[:, :w - dx] = img[:, dx:]; out[:, w - dx:] = prox[:, :dx]
            return out
        if prox.shape != img.shape: prox = cv2.resize(prox, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_AREA)
        img = cv2.addWeighted(img, 1 - k, prox, k, 0)
    return img

def ordenar(pts):
    pts = pts.astype(np.float32); s = pts.sum(1); d = np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], np.float32)

def mascara_verde(f):
    b, g, r = [x.astype(np.int16) for x in cv2.split(f)]
    m = (((g - np.maximum(r, b)) > 70) & (g > 140)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return m

def quad_do_verde(m, ordem=0):
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cs = sorted([c for c in cs if cv2.contourArea(c) >= m.size * 0.004], key=cv2.contourArea, reverse=True)
    if len(cs) <= ordem: return None
    if ordem > 0 or len(cs) > 1:  # com 2 ecrãs, ordem 0 = o maior; mas mantém a mesma identidade pela posição
        pass
    c = cs[ordem]
    hull = cv2.convexHull(c).reshape(-1, 2).astype(np.float32)
    # cantos = pontos extremos do hull nas 4 diagonais do rectângulo mínimo (robusto a cantos redondos e perspectiva)
    (cx, cy), (rw, rh), ang = cv2.minAreaRect(hull)
    t = np.deg2rad(ang); ux = np.array([np.cos(t), np.sin(t)]); uy = np.array([-np.sin(t), np.cos(t)])
    pts = []
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        d = sx * ux / max(rw, 1) + sy * uy / max(rh, 1)
        pts.append(hull[np.argmax(hull @ d)])
    return ordenar(np.array(pts))

def enquadrar(f):
    # enquadrar o clipe em W×H (cobrir, com zoom/posição opcionais)
    z = plano.get('zoom', 1.0); fh, fw = f.shape[:2]; s = max(W / fw, H / fh) * z
    if plano.get('encaixar'):  # telemóvel deitado: cabe na largura, fundo desfocado do próprio clipe
        sw = W / fw * z; g = cv2.resize(f, (int(fw * sw), int(fh * sw)), interpolation=cv2.INTER_LANCZOS4)
        fb0 = f.copy(); fb0[mascara_verde(f) > 0] = (12, 12, 14); fundo = cv2.GaussianBlur(cv2.resize(fb0, (int(fw * H / fh), H)), (0, 0), 25)
        xo = (fundo.shape[1] - W) // 2; fundo = (fundo[:, xo:xo + W] * 0.55).astype(np.uint8)
        x0 = int(min(max(0, g.shape[1] * plano.get('centro_x', 0.5) - W / 2), max(0, g.shape[1] - W))); g = g[:, x0:x0 + W]; y0 = (H - g.shape[0]) // 2
        fundo[y0:y0 + g.shape[0], :g.shape[1]] = g
        return fundo
    if plano.get('centro', 'auto') == 'auto':
        if 'centro_calc' not in plano:
            mm = mascara_verde(f); ys, xs = np.nonzero(mm)
            plano['centro_calc'] = [xs.mean() / fw, ys.mean() / fh] if len(xs) else [0.5, 0.5]
        cx, cy = plano['centro_calc']
    else: cx, cy = plano['centro']
    f = cv2.resize(f, (int(fw * s + 0.5), int(fh * s + 0.5)), interpolation=cv2.INTER_LANCZOS4)
    x0 = int(min(max(0, f.shape[1] * cx - W / 2), f.shape[1] - W)); y0 = int(min(max(0, f.shape[0] * cy - H / 2), f.shape[0] - H))
    return f[y0:y0 + H, x0:x0 + W].copy()

def main():
    clipe = P(plano['clipe']); ini = plano.get('inicio', 0); dur = plano['duracao']
    cap = cv2.VideoCapture(clipe); fps_in = cap.get(cv2.CAP_PROP_FPS) or 30
    n = int(round(dur * FPS))
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', SAIDA], stdin=subprocess.PIPE)
    ultimo = [None]
    def ler(k):
        cap.set(cv2.CAP_PROP_POS_MSEC, (ini + k / FPS * plano.get('velocidade', 1.0)) * 1000)
        ok, f = cap.read()
        if not ok: f = ultimo[0]
        ultimo[0] = f
        if plano.get('espelhar'): f = cv2.flip(f, 1)
        return enquadrar(f)
    telas = [{'ordem': 0, 'ecras': plano['ecras'], 'expandir': plano.get('expandir', 1.06)}] + \
            [dict(t, ecras=t['ecras']) for t in plano.get('outras_telas', [])]
    frames = [ler(k) for k in range(n)]
    for tela in telas:
        # 1.ª passagem: quadriláteros por fotograma; os que o dedo deforma (área fora da mediana) são interpolados
        qs = [quad_do_verde(mascara_verde(frames[k]), tela['ordem']) for k in range(n)]
        areas = np.array([cv2.contourArea(q) if q is not None else 0 for q in qs])
        for k in range(n):
            viz = areas[max(0, k - 20):k + 21]; med = np.median(viz[viz > 0]) if (viz > 0).any() else 0
            if qs[k] is not None and (areas[k] < med * 0.97 or areas[k] > med * 1.06): qs[k] = None
        bons = [k for k in range(n) if qs[k] is not None]
        if not bons: raise SystemExit('sem ecrã verde')
        Q = np.array([qs[min(bons, key=lambda b: abs(b - k))] if qs[k] is None else qs[k] for k in range(n)], np.float32)
        for k in range(n):
            if qs[k] is None:
                a_ = max([b for b in bons if b < k], default=None); b_ = min([b for b in bons if b > k], default=None)
                if a_ is not None and b_ is not None: Q[k] = qs[a_] + (qs[b_] - qs[a_]) * (k - a_) / (b_ - a_)
        Qs = Q.copy()
        for k in range(n): Qs[k] = Q[max(0, k - 2):k + 3].mean(0)
        cen = Qs.mean(1, keepdims=True); tela['Q'] = cen + (Qs - cen) * tela.get('expandir', 1.06)
    rng = np.random.default_rng(7)
    for k in range(n):
        t = k / FPS
        f = frames[k]
        fi = f.astype(np.float32)
        verde = np.clip((fi[..., 1] - np.maximum(fi[..., 0], fi[..., 2]) - 12) / 38, 0, 1)
        out = fi.copy(); zona_total = np.zeros(f.shape[:2], np.uint8)
        for tela in telas:
            q_suave = tela['Q'][k]
            tl, tr, br, bl = q_suave
            qw = (np.linalg.norm(tr - tl) + np.linalg.norm(br - bl)) / 2; qh = (np.linalg.norm(bl - tl) + np.linalg.norm(br - tr)) / 2
            img = ecra_composto(t, tela['ecras'])
            ih, iw = img.shape[:2]; alvo = qw / qh
            if iw / ih > alvo:
                nw = int(ih * alvo); xo = (iw - nw) // 2; img = img[:, xo:xo + nw]
            else:
                img = img[:int(iw / alvo)]
            img = img.astype(np.float32); ih, iw = img.shape[:2]
            # realismo: ecrã emite luz (ligeiramente abaixo do branco puro), reflexo de vidro em diagonal que acompanha o telemóvel
            img = img * 0.94 + 6
            yy, xx = np.mgrid[0:ih, 0:iw].astype(np.float32)
            fase = 0.35 + 0.25 * np.sin(t * 0.6 + tela['ordem']) + (q_suave[:, 0].mean() / W - 0.5) * 0.4
            d = (xx / iw + yy / ih * 0.55) - fase * 1.6
            brilho = np.exp(-(d / 0.22) ** 2) * 16 + np.clip(1 - yy / ih * 2.2, 0, 1) * 6
            img = img + brilho[..., None]
            M = cv2.getPerspectiveTransform(np.float32([[0, 0], [iw, 0], [iw, ih], [0, ih]]), q_suave)
            warp = cv2.warpPerspective(np.clip(img, 0, 255), M, (W, H), flags=cv2.INTER_AREA if iw > qw else cv2.INTER_CUBIC)
            warp = cv2.GaussianBlur(warp, (0, 0), 0.55)  # a mesma nitidez do clipe (720p ampliado)
            area = np.zeros(f.shape[:2], np.uint8); cv2.fillConvexPoly(area, q_suave.astype(np.int32), 255)
            area = cv2.dilate(area, np.ones((17, 17), np.uint8))
            a = verde * (area / 255.0)
            dentro = cv2.erode(area, np.ones((15, 15), np.uint8))
            nao = ((verde < 0.5) & (dentro > 0)).astype(np.uint8)
            nc, lab, st, _ = cv2.connectedComponentsWithStats(nao, 8)
            borda = (area > 0) & (dentro == 0)
            mao = np.zeros_like(nao)
            qa = cv2.contourArea(q_suave.astype(np.float32))
            for c in range(1, nc):
                if st[c, cv2.CC_STAT_AREA] < qa * 0.01: continue
                comp = lab == c
                if (cv2.dilate(comp.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0)[borda].any(): mao |= comp
            a = np.where((dentro > 0) & (mao == 0), 1.0, a)
            a = cv2.GaussianBlur(a.astype(np.float32), (5, 5), 0)[..., None]
            zona = cv2.dilate(area, np.ones((71, 71), np.uint8)); zona_total |= zona
            # tirar o reflexo verde da pele/bordas antes de misturar
            g = out[..., 1]; lim = np.maximum(out[..., 0], out[..., 2])
            out[..., 1] = np.where(zona > 0, np.minimum(g, lim * 0.98 + 4), g)
            out = out * (1 - a) + warp * a
        # grão igual em todo o fotograma (o ecrã deixa de parecer colado)
        out += rng.normal(0, 2.2, out.shape[:2]).astype(np.float32)[..., None]
        ff.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close(); ff.wait(); print('feito', SAIDA)

if __name__ == '__main__':
    main()

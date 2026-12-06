"""Apaga o texto PT das capas do Skool (inpaint) para se escrever o texto EN por cima.
Uso: python3 -I limpar.py <pasta_capas> <pasta_saida>  -> escreve <slug>.png e caixas.json"""
import cv2, numpy as np, sys, json, os
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
caixas = {}
LABELS = {  # janelas (x0,y0,x1,y1) com rótulos cinzentos dentro da ilustração
  'bootcamp-mtm': [(900,150,1080,200),(1100,280,1460,330),(800,500,1060,555),(1170,568,1460,625)],
}
PILLS = {'xtb': [(1190,200,1400,264),(1190,266,1400,330)]}
for f in sorted(os.listdir(src)):
    if not f.endswith('.jpg'): continue
    slug = f[:-4]
    im = cv2.imread(os.path.join(src, f)); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    reg = g[:640, :780] > 95
    ys, xs = np.nonzero(reg)
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(min(xs.max() + 8, 765)), int(ys.max())
    mask = np.zeros(g.shape, np.uint8)
    r = (g > 62).astype(np.uint8)
    mask[y0-10:y1+12, 80:x1] = r[y0-10:y1+12, 80:x1]
    # rodapé «MORETHANMONEY · ACADEMIA» (fica o logo)
    mask[660:700, 160:600] = r[660:700, 160:600]
    info = {'bloco': [x0, y0, x1, y1], 'labels': [], 'pills': []}
    for (a, b, c, d) in LABELS.get(slug, []):
        sub = ((g[b:d, a:c] > 80) & (hsv[b:d, a:c, 1] < 90)).astype(np.uint8)
        yy, xx = np.nonzero(sub)
        if len(xx):
            info['labels'].append([a+int(xx.min()), b+int(yy.min()), a+int(xx.max()), b+int(yy.max())])
            mask[b:d, a:c] |= sub
    for (a, b, c, d) in PILLS.get(slug, []):
        sub = g[b:d, a:c] > 70
        yy, xx = np.nonzero(sub)
        info['pills'].append([a+int(xx.min()), b+int(yy.min()), a+int(xx.max()), b+int(yy.max())])
    mask = cv2.dilate(mask, np.ones((5, 5), np.uint8), iterations=2)
    clean = cv2.inpaint(im, mask * 255, 7, cv2.INPAINT_TELEA)
    cv2.imwrite(os.path.join(out, slug + '.png'), clean)
    caixas[slug] = info
json.dump(caixas, open(os.path.join(out, 'caixas.json'), 'w'), indent=1)
print(json.dumps(caixas))

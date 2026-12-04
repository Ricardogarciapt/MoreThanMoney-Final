// Escreve o texto EN sobre as capas limpas. Uso: node render.mjs <pasta_limpas> <pasta_saida>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import path from 'node:path';
const [limpas, saida] = process.argv.slice(2);
fs.mkdirSync(saida, { recursive: true });
const textos = JSON.parse(fs.readFileSync(new URL('./textos.json', import.meta.url)));
const caixas = JSON.parse(fs.readFileSync(path.join(limpas, 'caixas.json')));
const LABELS_EN = { 'bootcamp-mtm': ['MARKUP', 'DISTRIBUTION', 'ACCUMULATION', 'MARKDOWN'] };
const PILLS = { xtb: [{ x: 1210, y: 217, w: 140, h: 42, t: 'BUY', cheio: true }, { x: 1210, y: 272, w: 140, h: 42, t: 'SELL', cheio: false }] };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1460, height: 752 } });
for (const [slug, t] of Object.entries(textos)) {
  const c = caixas[slug]; const img = fs.readFileSync(path.join(limpas, slug + '.png')).toString('base64');
  const labels = (LABELS_EN[slug] || []).map((txt, i) => { const [a, b, cc, d] = c.labels[i]; const cx = (a + cc) / 2, cy = (b + d) / 2;
    return `<div class="lab" style="left:${cx}px;top:${cy}px">${txt}</div>`; }).join('');
  const pills = (PILLS[slug] || []).map(p => `<div class="pill ${p.cheio ? 'pc' : 'po'}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px">${p.t}</div>`).join('');
  const html = `<!doctype html><html><head><style>
  *{margin:0;box-sizing:border-box} body{width:1460px;height:752px;position:relative;font-family:Inter,sans-serif;background:url(data:image/png;base64,${img}) 0 0/1460px 752px}
  .bloco{position:absolute;left:96px;top:${c.bloco[1]}px;width:660px}
  .badges{display:flex;gap:12px;margin-bottom:22px}
  .b{height:50px;padding:0 24px;border-radius:25px;display:flex;align-items:center;font-weight:600;font-size:20px;letter-spacing:.2em}
  .cheio{background:linear-gradient(180deg,#F3DB93,#C9972F);color:#1d1608}
  .contorno{border:2px solid #b8903a;color:#ead9ae}
  .en{border:2px solid rgba(233,196,106,.55);color:#E9C46A}
  h1{font-weight:800;font-size:84px;line-height:.98;letter-spacing:-.01em;background:linear-gradient(180deg,#F8E6B0 10%,#D9AE4E 60%,#B98A2C);-webkit-background-clip:text;color:transparent;padding-bottom:6px}
  p{margin-top:24px;font-size:30px;line-height:1.3;color:#ddd5c6;max-width:620px}
  .rod{position:absolute;left:168px;top:668px;font-weight:600;font-size:20px;letter-spacing:.2em;color:#a99f8c}
  .lab{position:absolute;transform:translate(-50%,-50%);font-weight:500;font-size:22px;letter-spacing:.12em;color:#b4aa97;white-space:nowrap}
  .pill{position:absolute;border-radius:9px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px;letter-spacing:.04em}
  .pc{background:#E9C46A;color:#1d1608} .po{border:2px solid #E9C46A;color:#E9C46A;background:#16130d}
  </style></head><body>
  <div class="bloco"><div class="badges"><div class="b ${t.tipo}">${t.badge}</div><div class="b en">ENGLISH</div></div><h1>${t.titulo}</h1><p>${t.sub}</p></div>
  <div class="rod">MORETHANMONEY · ACADEMY</div>${labels}${pills}</body></html>`;
  await page.setContent(html); await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(saida, slug + '.jpg'), type: 'jpeg', quality: 90 });
}
await browser.close(); console.log('ok');

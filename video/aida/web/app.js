import * as THREE from 'three'

const W = 1920, H = 1080
const L = await (await fetch(new URLSearchParams(location.search).get('l'))).json()
const $ = (s, r = document) => r.querySelector(s)
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const lerp = (a, b, k) => a + (b - a) * k
const eOut = k => 1 - Math.pow(1 - k, 3)
const eBack = k => { const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
const eInOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

$('#kicker').textContent = L.kicker
$('#rodape').textContent = L.rodape

// ---------- THREE ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(1); renderer.setSize(W, H, false)
renderer.setClearColor(0x050810, 1)
const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2(0x050810, 0.055)
const cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 100)
scene.add(new THREE.AmbientLight(0xffffff, 0.35))
const pl = new THREE.PointLight(0xE9C46A, 60, 30); pl.position.set(3, 4, 6); scene.add(pl)
const pl2 = new THREE.PointLight(0xD2A63C, 40, 30); pl2.position.set(-5, -3, 4); scene.add(pl2)

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,230,160,1)'); r.addColorStop(.25, 'rgba(233,196,106,.6)'); r.addColorStop(1, 'rgba(210,166,60,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
const GT = glowTex()
const gold = new THREE.MeshStandardMaterial({ color: 0xD2A63C, emissive: 0x6b4d10, metalness: .85, roughness: .3, transparent: true })
const goldL = new THREE.MeshStandardMaterial({ color: 0xE9C46A, emissive: 0xE9C46A, emissiveIntensity: .9, transparent: true })

// emblema (avatar 3D da AIDA)
const emb = new THREE.Group(); scene.add(emb)
const anel = new THREE.Mesh(new THREE.TorusGeometry(2.2, .07, 24, 160), gold); emb.add(anel)
const anel2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, .025, 12, 160), goldL); emb.add(anel2)
const anel3 = new THREE.Mesh(new THREE.TorusGeometry(1.75, .02, 12, 160), goldL); emb.add(anel3)
const nucleo = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 3), goldL); emb.add(nucleo)
const nucleoG = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); nucleoG.scale.set(2.6, 2.6, 1); emb.add(nucleoG)
const nosE = [], nosEPos = []
for (let k = 0; k < 9; k++) {
  const a = 2 * Math.PI * k / 9 - Math.PI / 2, r = k % 2 ? 1.15 : 1.6
  const p = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, (k % 3 - 1) * .35)
  const m = new THREE.Mesh(new THREE.SphereGeometry(.13, 20, 20), goldL); m.position.copy(p); emb.add(m)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.position.copy(p); s.scale.set(.9, .9, 1); emb.add(s)
  nosE.push([m, s]); nosEPos.push(p)
}
const ligE = []
for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) if ([1, 3, 4].includes(j - i)) ligE.push(nosEPos[i], nosEPos[j])
ligE.push(...nosEPos.flatMap(p => [p, new THREE.Vector3(0, 0, 0)]))
const ligEM = new THREE.LineBasicMaterial({ color: 0xE9C46A, transparent: true, opacity: .45 })
emb.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ligE), ligEM))

// rede neural (CGI de fundo)
const rede = new THREE.Group(); scene.add(rede)
const N = 150, P = []
for (let i = 0; i < N; i++) {
  const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = 3 + rnd() * 5.5
  P.push(new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(th) * r * 1.5, u * r * .8, Math.sqrt(1 - u * u) * Math.sin(th) * r))
}
const ed = []
P.forEach((p, i) => {
  P.map((q, j) => [p.distanceTo(q), j]).sort((a, b) => a[0] - b[0]).slice(1, 4).forEach(([, j]) => { if (j > i) ed.push([i, j]) })
})
const redeLM = new THREE.LineBasicMaterial({ color: 0xD2A63C, transparent: true, opacity: .22 })
rede.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ed.flatMap(([i, j]) => [P[i], P[j]])), redeLM))
const ptsM = new THREE.PointsMaterial({ map: GT, size: .5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .9 })
rede.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(P), ptsM))
const pulsos = []
for (let k = 0; k < 60; k++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))
  s.scale.set(.55, .55, 1); rede.add(s); pulsos.push({ s, e: ed[Math.floor(rnd() * ed.length)], f: rnd(), v: .25 + rnd() * .5 })
}
// poeira
const D = []; for (let i = 0; i < 700; i++) D.push(new THREE.Vector3((rnd() - .5) * 30, (rnd() - .5) * 18, (rnd() - .5) * 20 - 3))
const poM = new THREE.PointsMaterial({ color: 0xE9C46A, size: .04, transparent: true, opacity: .5 })
const poeira = new THREE.Points(new THREE.BufferGeometry().setFromPoints(D), poM); scene.add(poeira)

// estado da câmara/objetos por tipo de cena
const ALVO = {
  abertura: { ex: 3.3, ey: 0, es: 1.05, rd: .3, cz: 10, ca: 0 },
  lista: { ex: 4.6, ey: .2, es: .75, rd: .35, cz: 10, ca: .15 },
  rede: { ex: 0, ey: 0, es: 0, rd: 1, cz: 7.5, ca: .5 },
  agentes: { ex: 0, ey: -.1, es: .62, rd: .22, cz: 10, ca: 0 },
  fluxo: { ex: 0, ey: 0, es: 0, rd: .3, cz: 11, ca: -.2 },
  ferramenta: { ex: 0, ey: 0, es: 0, rd: .28, cz: 11, ca: .3 },
  regra: { ex: 0, ey: .35, es: .5, rd: .3, cz: 10, ca: 0 },
  exercicio: { ex: 0, ey: 2.6, es: .32, rd: .3, cz: 10, ca: -.1 },
  fecho: { ex: 0, ey: 1.15, es: .72, rd: .55, cz: 10, ca: 0 },
  grafico: { ex: 0, ey: 0, es: 0, rd: .2, cz: 11, ca: .1 },
}

// ---------- DOM das cenas ----------
const anims = [] // {el, cena, at, tipo}
function A(el, cena, at, tipo = 'up') { el.classList.add('a'); anims.push({ el, cena, at, tipo }); return el }
const mk = (tag, cls, html, pai) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (pai) pai.appendChild(e); return e }
const rel = (c, i) => { const f = c.frases[Math.max(0, Math.min(i, c.frases.length - 1))]; return f.t0 - c.ini }
const relTxt = (c, re, def) => { const k = c.frases.findIndex(f => re.test(f.txt)); return k < 0 ? def : c.frases[k].t0 - c.ini }

function titulo(c, pai, at = .25, size) {
  const t = mk('div', 'tit', null, pai); if (size) t.style.fontSize = size + 'px'
  const ws = c.titulo.split(' ')
  ws.forEach((w, i) => A(mk('span', i === ws.length - 1 ? 'o' : '', w, t), c, at + i * .11, 'word'))
  return t
}
const ICON = {
  Instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="#E9C46A" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1.1" fill="#E9C46A"/></svg>',
  WhatsApp: '<svg viewBox="0 0 24 24" fill="none" stroke="#E9C46A" stroke-width="1.8"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1.2-1.2 1.8.9" /></svg>',
  Telegram: '<svg viewBox="0 0 24 24" fill="none" stroke="#E9C46A" stroke-width="1.8" stroke-linejoin="round"><path d="M21 4L3 11l6 2 2 6 3-4 5 4z"/><path d="M9 13l12-9"/></svg>',
  Painel: '<svg viewBox="0 0 24 24" fill="none" stroke="#E9C46A" stroke-width="1.8"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>',
}
const S_ = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="#E9C46A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
Object.assign(ICON, {
  Pergunta: S_('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7"/><circle cx="12" cy="17" r=".6" fill="#E9C46A"/>'),
  Comunidade: S_('<circle cx="8" cy="9" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M2.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/><path d="M14 15c2.5-.6 5 .6 6 3.5"/>'),
  Mentores: S_('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>'),
  Aula: S_('<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M10 9l5 2.5-5 2.5z" fill="#E9C46A"/>'),
  Agenda: S_('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  Chat: S_('<path d="M4 5h16v11H9l-5 4z"/>'),
})
const iconDe = n => {
  if (ICON[n]) return ICON[n]
  const m = [[/pergunt|question/i, 'Pergunta'], [/comunid|community/i, 'Comunidade'], [/mentor|educa/i, 'Mentores'], [/aula|lesson|conte[uú]do|content/i, 'Aula'],
    [/setter|agenda|calend/i, 'Agenda'], [/chat|bot/i, 'Chat'], [/instagram/i, 'Instagram'], [/whatsapp/i, 'WhatsApp'], [/telegram/i, 'Telegram']].find(([r]) => r.test(n))
  return m ? ICON[m[1]] : ICON.Painel
}

const CENAS = L.cenas.map((c, ci) => {
  const el = mk('div', 'cena', null, $('#cenas')); c.el = el; c.i = ci
  const n = c.frases.length
  if (c.tipo === 'abertura') {
    const col = mk('div', 'col', null, el); col.style.top = '330px'; col.style.width = '900px'
    titulo(c, col, .4, 112)
    A(mk('div', 'barra', null, col), c, 1.1, 'left').style.margin = '34px 0 26px'
    A(mk('div', 'sub', c.sub, col), c, rel(c, 1), 'up')
  }
  if (c.tipo === 'lista') {
    const col = mk('div', 'col', null, el); col.style.width = '1050px'
    titulo(c, col, .3, 88)
    A(mk('div', 'barra', null, col), c, .9, 'left').style.margin = '28px 0 20px'
    c.itens.forEach((t, i) => A(mk('div', 'item', `<b>${i + 1}</b><span>${t}</span>`, col), c, rel(c, i + 1), 'left'))
  }
  if (c.tipo === 'rede') {
    const col = mk('div', 'col', null, el); col.style.width = '1100px'
    titulo(c, col, .3, 88)
    const pos = [[300, 520], [880, 680], [1400, 470]]
    const b0 = rel(c, 1)
    c.etiquetas.forEach((t, i) => { const e = A(mk('div', 'etq', `<b style="color:#D2A63C">${i + 1}</b> · ${t}`, el), c, b0 + 1.2 + i * 1.4, 'scale'); e.style.left = pos[i][0] + 'px'; e.style.top = pos[i][1] + 'px' })
  }
  if (c.tipo === 'agentes') {
    const col = mk('div', 'col', null, el); col.style.top = '120px'
    titulo(c, col, .3, 80)
    const f1 = c.frases[1] || c.frases[0], a0 = f1.t0 - c.ini, step = (f1.t1 - f1.t0) / c.agentes.length
    c.chips = c.agentes.map((t, i) => A(mk('div', 'chip', t, el), c, a0 + i * step, 'scale'))
  }
  if (c.tipo === 'fluxo') {
    const col = mk('div', 'col', null, el); col.style.top = '120px'; col.style.width = '1400px'
    titulo(c, col, .3, 84)
    const svg = mk('div', null, `<svg width="1920" height="1080" style="position:absolute;inset:0"><path id="lnF" d="M 335 575 L 1585 575" stroke="#D2A63C" stroke-width="4" stroke-dasharray="14 12" fill="none"/></svg>`, el)
    c.linha = svg
    const xs = [250, 667, 1083, 1500], ats = [rel(c, 1), rel(c, 2), rel(c, 2) + 2.2, rel(c, 2) + 4.4]
    c.nosF = c.nos.map((t, i) => { const e = A(mk('div', 'no', `<div class="c">${(i === 3 && /painel|panel/i.test(t) ? ICON.Painel : iconDe(t))}</div><p>${t}</p>`, el), c, ats[i], 'scale'); e.style.left = xs[i] - 10 + 'px'; e.style.top = '490px'; return e })
    c.dot = mk('div', null, '', el); Object.assign(c.dot.style, { position: 'absolute', width: '34px', height: '34px', borderRadius: '50%', background: '#FFE6A0', boxShadow: '0 0 30px 12px rgba(233,196,106,.8)', top: '558px', opacity: 0 })
    c.dotAt = ats[3] + .6
    if (c.nos.some(x => /instagram/i.test(x))) A(mk('div', 'sub', '⟶ ' + (L.lang === 'pt' ? 'todos leem e escrevem no mesmo sistema' : 'everyone reads and writes in the same system'), el), c, rel(c, n - 1), 'up').setAttribute('style', 'position:absolute;left:0;right:0;top:745px;text-align:center')
  }
  if (c.tipo === 'ferramenta') {
    const col = mk('div', 'col', null, el); col.style.width = '840px'; col.style.top = '140px'
    titulo(c, col, .3, 76)
    A(mk('div', 'barra', null, col), c, .9, 'left').style.margin = '28px 0 14px'
    const nItens = c.itens.length
    c.itens.forEach((t, i) => A(mk('div', 'item', `<b>${i + 1}</b><span>${t}</span>`, col), c, rel(c, Math.min(i + 1, n - 1)) + (i + 1 >= n ? i : 0), 'left'))
    const tel = mk('div', 'tel', `<img src="img/${c.img}">`, el); tel.style.left = c.img2 ? '1060px' : '1180px'; tel.style.top = '70px'
    c.tel = tel; c.telAt = .5
    ;(c.caixas || []).forEach(b => {
      const x = mk('div', 'cx', null, tel)
      Object.assign(x.style, { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' })
      A(x, c, rel(c, b.em) + .4, 'caixa')
    })
    if (c.img2) {
      const t2 = mk('div', 'tel', `<img src="img/${c.img2}">`, el); t2.style.left = '1460px'; t2.style.top = '110px'
      c.tel2 = t2; c.tel2At = relTxt(c, /Alert/i, rel(c, n - 1))
      const x = mk('div', 'cx', null, t2); Object.assign(x.style, { left: '1%', top: '18.5%', width: '98%', height: '10.5%' }); A(x, c, c.tel2At + 1.2, 'caixa')
    }
  }
  if (c.tipo === 'regra') {
    const col = mk('div', 'col', null, el); col.style.top = '120px'
    titulo(c, col, .3, 84)
    const e1 = A(mk('div', 'card', `<h3>${c.esq[0]}</h3><p>${c.esq.slice(1).join(' · ')}</p>`, el), c, rel(c, 1), 'left'); Object.assign(e1.style, { left: '150px', top: '560px', width: '600px' })
    const e2 = A(mk('div', 'card', `<h3>${c.dir[0]}</h3><p>${c.dir.slice(1).join(' · ')}</p>`, el), c, rel(c, 1) + 2.4, 'right'); Object.assign(e2.style, { left: '1170px', top: '560px', width: '600px', borderColor: '#E9C46A' })
    const fin = A(mk('div', 'sub', L.lang === 'pt' ? 'Quem decide és tu.' : 'You decide.', el), c, rel(c, n - 1), 'scale'); fin.setAttribute('style', 'position:absolute;left:0;right:0;top:830px;text-align:center;font-size:54px')
  }
  if (c.tipo === 'exercicio') {
    const col = mk('div', 'col', null, el); col.style.top = '120px'
    titulo(c, col, .3, 84)
    const re = L.lang === 'pt' ? [/^Um/, /^Dois/, /^Tr[eê]s/] : [/^One/, /^Two/, /^Three/]
    c.itens.forEach((t, i) => {
      const at = relTxt(c, re[i], rel(c, i + 1))
      const e = A(mk('div', 'passo', `<b>${i + 1}</b><span>${t}</span>`, el), c, at, 'up'); e.style.left = 150 + i * 560 + 'px'
      A(mk('i', null, '✓', e), c, at + 3.2, 'scale')
    })
  }
  if (c.tipo === 'grafico') {
    const col = mk('div', 'col', null, el); col.style.top = '115px'; col.style.width = '1640px'; col.style.left = '140px'
    titulo(c, col, .3, 64)
    const temRsi = (c.camadas || []).some(k => k.tipo === 'rsi')
    const X0 = 140, Y0 = 235, GW = 1640, GH = temRsi ? 420 : 570, N = c.velas || 64
    // velas determinísticas
    let sd = 0; for (const ch of String(c.seed || c.titulo)) sd = (sd * 31 + ch.charCodeAt(0)) % 2147483647
    const r = () => (sd = (sd * 16807 + 11) % 2147483647) / 2147483647
    const seg = c.tendencia || [0.3]
    let pr = 100; const V = []
    for (let i = 0; i < N; i++) {
      const drift = seg[Math.min(seg.length - 1, Math.floor(i / N * seg.length))]
      const vol = 1.2 * (c.volatil && i > N * .55 ? 2.1 : 1)
      const o = pr, cl = o + drift + (r() - .5) * 2.6 * vol
      const h = Math.max(o, cl) + r() * 1.3 * vol, l = Math.min(o, cl) - r() * 1.3 * vol
      V.push({ o, c: cl, h, l }); pr = cl
    }
    let iPico = -1, maxAntes = null
    if (c.pico) {
      const a0 = Math.round(N * .5), a1 = Math.round(N * .88)
      iPico = a0; for (let i = a0; i <= a1; i++) if (V[i].c > V[iPico].c) iPico = i
      maxAntes = Math.max(...V.slice(0, iPico - 2).map(v => v.h))
      const rg = Math.max(...V.map(v => v.h)) - Math.min(...V.map(v => v.l))
      const vp = V[iPico]; vp.h = Math.max(vp.h, maxAntes + rg * .05); vp.c = Math.min(vp.o, vp.c) - rg * .01
      for (let i = iPico + 1; i < N; i++) { const d = V[i].c - V[i].o; V[i].o = V[i - 1].c; V[i].c = V[i].o + d * .8 - .45; V[i].h = Math.max(V[i].o, V[i].c) + r() * .8; V[i].l = Math.min(V[i].o, V[i].c) - r() * .8 }
    }
    const lo = Math.min(...V.map(v => v.l)), hi = Math.max(...V.map(v => v.h)), pad = (hi - lo) * .08
    const yP = v => Y0 + GH - (v - lo + pad) / (hi - lo + 2 * pad) * GH
    const yF = f => Y0 + GH - f * GH
    const cw = GW / N, xV = i => X0 + (i + .5) * cw
    let svg = `<svg width="1920" height="1080" style="position:absolute;inset:0;overflow:visible">`
    svg += `<defs><clipPath id="clp${ci}"><rect x="${X0}" y="${Y0}" width="${GW}" height="${GH}"/></clipPath></defs>`
    svg += `<rect x="${X0}" y="${Y0}" width="${GW}" height="${GH}" fill="rgba(255,255,255,.025)" stroke="rgba(210,166,60,.25)" rx="10"/>`
    for (let g = 1; g < 5; g++) svg += `<line x1="${X0}" x2="${X0 + GW}" y1="${Y0 + g * GH / 5}" y2="${Y0 + g * GH / 5}" stroke="rgba(255,255,255,.06)"/>`
    V.forEach((v, i) => {
      const up = v.c >= v.o, col_ = up ? '#E9C46A' : '#7d8597'
      svg += `<g class="vl" data-i="${i}" opacity="0"><line x1="${xV(i)}" x2="${xV(i)}" y1="${yP(v.h)}" y2="${yP(v.l)}" stroke="${col_}" stroke-width="2"/>` +
        `<rect x="${xV(i) - cw * .32}" y="${yP(Math.max(v.o, v.c))}" width="${cw * .64}" height="${Math.max(2, Math.abs(yP(v.o) - yP(v.c)))}" fill="${up ? col_ : 'none'}" stroke="${col_}" stroke-width="2"/></g>`
    })
    const camadas = []
    ;(c.camadas || []).forEach((k, j) => {
      const at = rel(c, Math.min(k.em ?? 1, n - 1)) + (k.atraso || 0)
      if (k.tipo === 'media') {
        const P = k.periodo || 20, pts = []
        V.forEach((v, i) => { if (i >= P - 1) { const m = V.slice(i - P + 1, i + 1).reduce((a, b) => a + b.c, 0) / P; pts.push(`${xV(i)},${yP(m)}`) } })
        svg += `<polyline id="cm${j}" points="${pts.join(' ')}" fill="none" stroke="${k.cor || '#38bdf8'}" stroke-width="4" stroke-dasharray="4000" stroke-dashoffset="4000"/>`
        svg += `<text id="ct${j}" x="${X0 + GW - 12}" y="${Y0 + 34 + 40 * (camadas.length % 3)}" text-anchor="end" fill="${k.cor || '#38bdf8'}" font-size="30" font-family="Oswald" opacity="0">${k.rotulo || ''}</text>`
        camadas.push({ j, at, tipo: 'traco' })
      } else if (k.tipo === 'zona') {
        const zx = X0 + (k.x0 ?? 0) * GW, zw = ((k.x1 ?? 1) - (k.x0 ?? 0)) * GW
        svg += `<g id="cm${j}" opacity="0"><rect x="${zx}" y="${yF(k.ate)}" width="${zw}" height="${(k.ate - k.de) * GH}" fill="${k.cor || 'rgba(210,166,60,.18)'}" stroke="#D2A63C" stroke-dasharray="10 8"/>` +
          `<text x="${zx + 18}" y="${yF(k.ate) + 36}" fill="#E9C46A" font-size="30" font-family="Oswald">${k.rotulo || ''}</text></g>`
        camadas.push({ j, at, tipo: 'fade' })
      } else if (k.tipo === 'linha') {
        const yL = k.nivel === 'max' ? yP(maxAntes ?? Math.max(...V.slice(0, Math.round(N * .8)).map(v => v.h))) : yF(k.nivel)
        svg += `<g id="cm${j}" opacity="0"><line x1="${X0}" x2="${X0 + GW}" y1="${yL}" y2="${yL}" stroke="${k.cor || '#f87171'}" stroke-width="3" stroke-dasharray="16 10"/>` +
          `<rect x="${X0 + GW - 250}" y="${yL - 24}" width="238" height="44" rx="8" fill="${k.cor || '#f87171'}"/><text x="${X0 + GW - 131}" y="${yL + 9}" text-anchor="middle" fill="#050810" font-size="27" font-weight="700" font-family="Inter">${k.rotulo || ''}</text></g>`
        camadas.push({ j, at, tipo: 'fade' })
      } else if (k.tipo === 'atr') {
        const P = 14, up = [], dn = []
        V.forEach((v, i) => { if (i >= P) { const a = V.slice(i - P + 1, i + 1).reduce((s_, b, q) => s_ + Math.max(b.h - b.l, Math.abs(b.h - V[i - P + q].c), Math.abs(b.l - V[i - P + q].c)), 0) / P; up.push(`${xV(i)},${yP(v.c + a * 1.5)}`); dn.unshift(`${xV(i)},${yP(v.c - a * 1.5)}`) } })
        svg += `<polygon clip-path="url(#clp${ci})" id="cm${j}" points="${up.concat(dn).join(' ')}" fill="rgba(56,189,248,.12)" stroke="rgba(56,189,248,.6)" stroke-width="2" opacity="0"/>`
        svg += `<text id="ct${j}" x="${X0 + 18}" y="${Y0 + GH - 18}" fill="#38bdf8" font-size="30" font-family="Oswald" opacity="0">${k.rotulo || 'ATR'}</text>`
        camadas.push({ j, at, tipo: 'fade' })
      } else if (k.tipo === 'rsi') {
        const RY = Y0 + GH + 20, RH = 150, P = 14, pts = []
        for (let i = P; i < N; i++) { let g = 0, d = 0; for (let q = i - P + 1; q <= i; q++) { const x = V[q].c - V[q - 1].c; if (x > 0) g += x; else d -= x } const rs = d === 0 ? 100 : 100 - 100 / (1 + g / d); pts.push(`${xV(i)},${RY + RH - rs / 100 * RH}`) }
        svg += `<g id="cm${j}" opacity="0"><rect x="${X0}" y="${RY}" width="${GW}" height="${RH}" fill="rgba(255,255,255,.025)" stroke="rgba(210,166,60,.25)" rx="8"/>` +
          `<line x1="${X0}" x2="${X0 + GW}" y1="${RY + RH * .3}" y2="${RY + RH * .3}" stroke="#f87171" stroke-dasharray="8 8"/><line x1="${X0}" x2="${X0 + GW}" y1="${RY + RH * .7}" y2="${RY + RH * .7}" stroke="#4ade80" stroke-dasharray="8 8"/>` +
          `<text x="${X0 + 14}" y="${RY + 32}" fill="#E9C46A" font-size="26" font-family="Oswald">${k.rotulo || 'RSI 14'}</text></g>`
        svg += `<polyline id="ct${j}" points="${pts.join(' ')}" fill="none" stroke="#E9C46A" stroke-width="3" stroke-dasharray="4000" stroke-dashoffset="4000"/>`
        camadas.push({ j, at, tipo: 'rsi' })
      } else if (k.tipo === 'seta') {
        const i = k.vela === 'max' ? (iPico >= 0 ? iPico : V.reduce((b, v, q) => v.h > V[b].h ? q : b, 0)) : Math.min(N - 1, Math.round((k.vela ?? .7) * (N - 1))), v = V[i], cima = k.dir !== 'baixo'
        const y = cima ? yP(v.l) + 30 : yP(v.h) - 30, d = cima ? 1 : -1
        svg += `<g id="cm${j}" opacity="0"><path d="M ${xV(i)} ${y} l -18 ${d * 34} h 12 v ${d * 40} h 12 v ${-d * 40} h 12 z" fill="${cima ? '#4ade80' : '#f87171'}"/>` +
          `<text x="${y + d * 110 < Y0 + 40 ? xV(i) + 34 : xV(i)}" y="${y + d * 110 < Y0 + 40 ? y + 20 : y + d * 110}" text-anchor="${y + d * 110 < Y0 + 40 ? 'start' : 'middle'}" fill="${cima ? '#4ade80' : '#f87171'}" font-size="30" font-weight="700" font-family="Inter">${k.rotulo || ''}</text></g>`
        camadas.push({ j, at, tipo: 'fade' })
      }
    })
    svg += `</svg>`
    const box = mk('div', null, svg, el)
    c.graf = { box, velas: [...box.querySelectorAll('.vl')], camadas, rev0: .5, rev1: Math.min(c.dur * .45, rel(c, 1) + 1.5) }
  }
  if (c.tipo === 'fecho') {
    const w = mk('div', null, null, el); w.setAttribute('style', 'position:absolute;left:0;right:0;top:735px;text-align:center')
    A(mk('div', 'sub', c.titulo, w), c, .4, 'up').style.fontSize = '36px'
    const t = mk('div', 'tit', null, w); t.style.fontSize = '84px'; t.style.marginTop = '10px'
    c.sub.split(' ').forEach((x, i) => A(mk('span', i > 2 ? 'o' : '', x, t), c, .8 + i * .1, 'word'))
  }
  return c
})

function aplicar(a, u) {
  const k = clamp((u - a.at) / (a.tipo === 'word' ? .5 : .65)), e = eOut(k), s = a.el.style
  if (k <= 0) { s.opacity = 0; return }
  s.opacity = k
  if (a.tipo === 'word') { s.transform = `translateY(${(1 - eBack(k)) * 60}px)`; s.filter = `blur(${(1 - k) * 10}px)` }
  else if (a.tipo === 'left') s.transform = `translateX(${(1 - e) * -60}px)`
  else if (a.tipo === 'right') s.transform = `translateX(${(1 - e) * 60}px)`
  else if (a.tipo === 'scale') s.transform = (a.el.classList.contains('chip') ? s.transform.replace(/scale\([^)]*\)/, '') : '') + ` scale(${.6 + .4 * eBack(k)})`
  else if (a.tipo === 'caixa') { const pul = 1 + .03 * Math.sin((u - a.at) * 4); s.transform = `scale(${(1.25 - .25 * e) * pul})` }
  else s.transform = `translateY(${(1 - e) * 50}px)`
}

// ---------- avatar 2D (canto) ----------
const av = $('#avatar canvas').getContext('2d')
function avatar(t, env, vis) {
  $('#avatar').style.opacity = vis
  if (vis <= .01) return
  const g = av, c = 170; g.clearRect(0, 0, 340, 340)
  const rg = g.createRadialGradient(c, c, 0, c, c, 170); rg.addColorStop(0, 'rgba(233,196,106,' + (.25 + env * .45) + ')'); rg.addColorStop(1, 'rgba(5,8,16,0)')
  g.fillStyle = rg; g.fillRect(0, 0, 340, 340)
  g.lineWidth = 8; g.strokeStyle = '#D2A63C'; g.beginPath(); g.arc(c, c, 130, 0, 7); g.stroke()
  g.lineWidth = 2.5; g.strokeStyle = 'rgba(233,196,106,.7)'; g.beginPath(); g.arc(c, c, 150, t * .8, t * .8 + 4.2); g.stroke()
  const pts = []
  for (let k = 0; k < 9; k++) { const a = 2 * Math.PI * k / 9 - Math.PI / 2 + t * .15, r = (k % 2 ? 62 : 92) * (1 + .06 * Math.sin(t * 2 + k)); pts.push([c + Math.cos(a) * r, c + Math.sin(a) * r]) }
  g.strokeStyle = 'rgba(233,196,106,.55)'; g.lineWidth = 2.5; g.beginPath()
  pts.forEach((p, i) => pts.forEach((q, j) => { if (j > i && [1, 3, 4].includes(j - i)) { g.moveTo(...p); g.lineTo(...q) } })); g.stroke()
  pts.forEach((p, k) => { g.fillStyle = '#E9C46A'; g.beginPath(); g.arc(p[0], p[1], 9 + 4 * env * ((k % 3) / 2), 0, 7); g.fill() })
  g.fillStyle = '#FFE6A0'; g.beginPath(); g.arc(c, c, 26 + env * 22, 0, 7); g.fill()
}

// ---------- render por tempo ----------
function cenaEm(t) { let k = 0; for (let i = 0; i < CENAS.length; i++) if (t >= CENAS[i].ini) k = i; return k }
const legenda = $('#legenda')
window.renderAt = t => {
  const fi = Math.min(L.env.length - 1, Math.floor(t * L.fps)), env = L.env[fi] || 0
  const ci = cenaEm(t), c = CENAS[ci], u = t - c.ini
  // camadas DOM
  CENAS.forEach((x, i) => {
    const uu = t - x.ini
    let op = 0
    if (i === ci) op = Math.min(clamp(uu / .55), clamp((x.dur - uu) / .45))
    x.el.style.opacity = op
    x.el.style.transform = `scale(${1 + .025 * (1 - eOut(clamp(uu / .8)))})`
  })
  anims.forEach(a => { if (a.cena === c) aplicar(a, u) })
  // específicos
  if (c.tipo === 'agentes') {
    c.chips.forEach((ch, i) => {
      const ang = -Math.PI / 2 + i * 2 * Math.PI / c.chips.length + u * .06
      const x = 960 + Math.cos(ang) * 680, y = 515 + Math.sin(ang) * 240
      const sc = ch.style.transform.match(/scale\([^)]*\)/)?.[0] || ''
      ch.style.transform = `translate(${x - ch.offsetWidth / 2}px,${y - ch.offsetHeight / 2}px) ${sc}`
    })
  }
  if (c.tipo === 'fluxo') {
    const k = (u - c.dotAt) / 3.2
    if (k > 0) { const f = k % 1; c.dot.style.opacity = Math.min(1, k * 4) * (f < .92 ? 1 : (1 - f) / .08); c.dot.style.left = 335 + f * 1250 - 17 + 'px' }
    else c.dot.style.opacity = 0
    $('#lnF', c.el).setAttribute('stroke-dashoffset', -u * 40)
  }
  if (c.tipo === 'ferramenta') {
    const k = eOut(clamp((u - c.telAt) / 1.1))
    c.tel.style.opacity = k
    c.tel.style.transform = `perspective(1600px) scale(.84) translateY(${(1 - k) * 120 + Math.sin(u * .9) * 8}px) rotateY(${lerp(-32, -9, k) + Math.sin(u * .5) * 2}deg) rotateX(${lerp(10, 3, k)}deg)`
    const img = $('img', c.tel); img.style.transform = `translateY(${-Math.max(0, u - 4) * 0.0}px)`
    if (c.tel2) { const k2 = eOut(clamp((u - c.tel2At) / 1)); c.tel2.style.opacity = k2; c.tel2.style.transform = `perspective(1600px) scale(.84) translateX(${(1 - k2) * 200}px) rotateY(${lerp(-30, -12, k2)}deg)` }
  }
  if (c.tipo === 'grafico') {
    const G = c.graf, k = clamp((u - G.rev0) / Math.max(.5, G.rev1 - G.rev0)), nv = k * G.velas.length
    G.velas.forEach((v, i) => v.setAttribute('opacity', clamp(nv - i)))
    G.camadas.forEach(cm => {
      const q = clamp((u - cm.at) / 1.6), a = $('#cm' + cm.j, G.box), b = $('#ct' + cm.j, G.box)
      if (cm.tipo === 'traco') { a.setAttribute('stroke-dashoffset', 4000 * (1 - eOut(q))); if (b) b.setAttribute('opacity', clamp((u - cm.at - 1) / .6)) }
      else if (cm.tipo === 'rsi') { a.setAttribute('opacity', clamp(q * 2)); b.setAttribute('stroke-dashoffset', 4000 * (1 - eOut(clamp((u - cm.at - .5) / 1.8)))) }
      else { a.setAttribute('opacity', eOut(q)); if (b) b.setAttribute('opacity', eOut(q)) }
    })
  }
  // 3D
  const prev = CENAS[Math.max(0, ci - 1)], A0 = ALVO[prev.tipo], A1 = ALVO[c.tipo]
  const kb = ci === 0 ? 1 : eInOut(clamp(u / 1.2)), S = {}
  for (const key in A1) S[key] = lerp(A0[key], A1[key], kb)
  const intro = eOut(clamp(t / 2.2))
  emb.position.set(S.ex, S.ey, 0)
  const es = S.es * (ci === 0 ? intro : 1)
  emb.scale.setScalar(Math.max(es, .0001)); emb.visible = es > .01
  emb.rotation.set(Math.sin(t * .4) * .25, t * .35, 0)
  anel.rotation.set(Math.PI / 2 * .15, 0, t * .2)
  anel2.rotation.set(t * .5, t * .3, 0); anel3.rotation.set(-t * .4, t * .6, 0)
  const fala = 1 + env * .55
  nucleo.scale.setScalar(fala); nucleoG.scale.setScalar(2.4 * fala); nucleoG.material.opacity = .5 + env * .5
  nosE.forEach(([m, s], k) => { const p = 1 + .35 * Math.max(0, Math.sin(t * 3 - k * .7)) * (.4 + env); m.scale.setScalar(p); s.material.opacity = .4 + .5 * env * ((k % 3) / 2 + .3) })
  ligEM.opacity = .3 + env * .4
  redeLM.opacity = .22 * S.rd + .03; ptsM.opacity = .9 * S.rd; rede.rotation.set(.15, t * .03 + S.ca, 0)
  pulsos.forEach(p => { const f = (p.f + t * p.v) % 1, a = P[p.e[0]], b = P[p.e[1]]; p.s.position.lerpVectors(a, b, f); p.s.material.opacity = S.rd * Math.sin(f * Math.PI) })
  poeira.rotation.y = t * .01; poeira.position.y = Math.sin(t * .1) * .3
  cam.position.set(Math.sin(t * .05) * .8, Math.cos(t * .04) * .4, S.cz); cam.lookAt(0, 0, 0)
  renderer.render(scene, cam)
  // HUD
  const avs = $('#avatar').style
  if (c.tipo === 'grafico') { avs.left = ''; avs.right = '-20px'; avs.bottom = '790px'; avs.transform = 'scale(.5)' } else if (c.tipo === 'ferramenta' && c.img2) { avs.left = '935px'; avs.right = ''; avs.bottom = '330px'; avs.transform = 'scale(.72)' } else { avs.left = ''; avs.right = '60px'; avs.bottom = '170px'; avs.transform = '' }
  avatar(t, env, c.tipo === 'ferramenta' || c.tipo === 'fluxo' || c.tipo === 'rede' || c.tipo === 'grafico' ? clamp(u / .6) : 0)
  $('#prog').style.width = (t / L.dur * 100) + '%'
  const f = c.frases.find(x => t >= x.t0 - .05 && t <= x.t1 + .35)
  if (f) { legenda.textContent = f.txt; legenda.style.opacity = Math.min(clamp((t - f.t0 + .05) / .2), clamp((f.t1 + .35 - t) / .2)) } else legenda.style.opacity = 0
}
await document.fonts.ready
await Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r })))
window.renderAt(0)
window.pronto = true

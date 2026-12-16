/**
 * O DESENHO NO CANVAS DAS FERRAMENTAS NOVAS (lib/webtrader/desenhos.ts, `pts`): Fibonacci e Gann,
 * forquilhas, padrões, ondas de Elliott, previsão, formas e anotações. As clássicas ficam em
 * desenhos-grafico.tsx; aqui só o que usa a lista de pontos.
 *
 * Tudo em coordenadas de ecrã (media space). `h` traz as conversões tempo/preço ↔ píxel do gráfico.
 */
import {
  ANGULOS_GANN, NIVEIS_FIBO_CIRC, NIVEIS_FIBO_FAN, NIVEIS_FIBO_TEMPO_TEND, ROTULOS, SEQ_FIBO_TEMPO,
  niveisFiboExt, razao, regressaoLinear, type Desenho, type FerramentaPontos, type PontoDesenho,
} from "@/lib/webtrader/desenhos"

export interface Ajudas {
  ctx: CanvasRenderingContext2D
  W: number
  H: number
  x: (t: number) => number | null
  y: (p: number) => number | null
  /** Índice lógico (vela) de um tempo, com extrapolação para o futuro. */
  indice: (t: number) => number | null
  /** x de um índice lógico. */
  xi: (i: number) => number | null
  /** Fechos das velas entre dois índices (inclusive). */
  fechos: (i1: number, i2: number) => number[]
  fmt: (p: number) => string
  etiqueta: (txt: string, x: number, y: number, fundo: string) => void
  cor: string
}

type DesenhoPts = Extract<Desenho, { pts: PontoDesenho[] }>
const COR_NIVEIS = ["#787B86", "#F23645", "#FF9800", "#4CAF50", "#089981", "#00BCD4", "#2962FF", "#9C27B0", "#E91E63", "#787B86", "#F23645", "#FF9800"]

/** Ponto na borda do ecrã ao prolongar (x1,y1)→(x2,y2) no sentido de 2. */
function borda(x1: number, y1: number, x2: number, y2: number, W: number, H: number): [number, number] {
  const dx = x2 - x1, dy = y2 - y1
  if (!dx && !dy) return [x2, y2]
  let k = Infinity
  if (dx > 0) k = Math.min(k, (W - x1) / dx); else if (dx < 0) k = Math.min(k, -x1 / dx)
  if (dy > 0) k = Math.min(k, (H - y1) / dy); else if (dy < 0) k = Math.min(k, -y1 / dy)
  if (!Number.isFinite(k)) k = 1
  return [x1 + dx * Math.max(k, 1), y1 + dy * Math.max(k, 1)]
}

const seg = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
}
const alfa = (hex: string, a: number) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return `rgba(233,196,106,${a})`
  const n = parseInt(m[1], 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
const r2 = (v: number | null) => (v == null ? "—" : v.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""))

/** Desenha um desenho com `pts`. Devolve false se faltar coordenada (fora do gráfico). */
export function desenharExtra(d: DesenhoPts, h: Ajudas): boolean {
  const { ctx, W, H, cor } = h
  const P = d.pts.map((q) => [h.x(q.t), h.y(q.p)] as [number | null, number | null])
  const todos = P.every(([a, b]) => a != null && b != null)
  const xy = P as Array<[number, number]>
  const tipo = d.tipo as FerramentaPontos
  ctx.strokeStyle = cor; ctx.fillStyle = cor

  // ——— linhas simples de um ponto ———
  if (tipo === "raioh") {
    const yy = P[0][1], xx = P[0][0]; if (yy == null || xx == null) return false
    seg(ctx, xx, yy, W, yy); h.etiqueta(h.fmt(d.pts[0].p), Math.max(0, W - 70), yy + 5, cor); return true
  }
  if (tipo === "cruz") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    seg(ctx, 0, yy, W, yy); seg(ctx, xx, 0, xx, H); return true
  }
  if (tipo === "etiquetapreco") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    const txt = h.fmt(d.pts[0].p)
    ctx.font = "600 11px ui-sans-serif, system-ui"
    const w = ctx.measureText(txt).width + 12
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 8, yy - 10); ctx.lineTo(xx + 8 + w, yy - 10); ctx.lineTo(xx + 8 + w, yy + 10); ctx.lineTo(xx + 8, yy + 10); ctx.closePath()
    ctx.fill(); ctx.fillStyle = "#131722"; ctx.fillText(txt, xx + 14, yy + 4)
    ctx.font = "11px ui-sans-serif, system-ui"; return true
  }
  if (tipo === "setacima" || tipo === "setabaixo") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    const s = tipo === "setacima" ? 1 : -1
    ctx.fillStyle = tipo === "setacima" ? (d.cor ?? "#089981") : (d.cor ?? "#F23645")
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx - 8, yy + 10 * s); ctx.lineTo(xx - 3, yy + 10 * s); ctx.lineTo(xx - 3, yy + 22 * s)
    ctx.lineTo(xx + 3, yy + 22 * s); ctx.lineTo(xx + 3, yy + 10 * s); ctx.lineTo(xx + 8, yy + 10 * s); ctx.closePath(); ctx.fill(); return true
  }
  if (tipo === "bandeira") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    seg(ctx, xx, yy, xx, yy - 26)
    ctx.beginPath(); ctx.moveTo(xx, yy - 26); ctx.lineTo(xx + 16, yy - 21); ctx.lineTo(xx, yy - 16); ctx.closePath(); ctx.fill(); return true
  }

  // ——— tempo: zonas de Fibonacci, linhas cíclicas, tempo de Fibonacci pela tendência ———
  if (tipo === "fibotempo" || tipo === "ciclicas" || tipo === "fibotempotend") {
    const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
    if (ia == null || ib == null || ia === ib) return false
    const u = ib - ia
    let base = ia
    let niveis: number[]
    if (tipo === "fibotempo") niveis = SEQ_FIBO_TEMPO
    else if (tipo === "fibotempotend") {
      const ic = d.pts[2] ? h.indice(d.pts[2].t) : null; if (ic == null) return false
      base = ic; niveis = NIVEIS_FIBO_TEMPO_TEND
    } else niveis = Array.from({ length: 200 }, (_, k) => k)
    niveis.forEach((n, k) => {
      const xx = h.xi(base + u * n)
      if (xx == null || xx < -2 || xx > W + 2) return
      ctx.strokeStyle = tipo === "ciclicas" ? cor : COR_NIVEIS[k % COR_NIVEIS.length]
      ctx.fillStyle = ctx.strokeStyle
      seg(ctx, xx, 0, xx, H)
      if (tipo !== "ciclicas") ctx.fillText(String(n), xx + 3, 12)
    })
    if (tipo === "fibotempotend" && todos) { ctx.strokeStyle = cor; ctx.setLineDash([4, 4]); seg(ctx, xy[0][0], xy[0][1], xy[1][0], xy[1][1]); seg(ctx, xy[1][0], xy[1][1], xy[2][0], xy[2][1]); ctx.setLineDash([]) }
    return true
  }
  if (!todos) return false

  // ——— medição ———
  if (tipo === "intervalopreco" || tipo === "intervalodatas") {
    const [[x1, y1], [x2, y2]] = xy
    const l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1)
    ctx.fillStyle = alfa(cor === "#E9C46A" ? "#2962FF" : cor, 0.15); ctx.fillRect(l, t, w, hh)
    ctx.strokeStyle = cor === "#E9C46A" ? "#2962FF" : cor
    if (tipo === "intervalopreco") {
      seg(ctx, l, y1, l + w, y1); seg(ctx, l, y2, l + w, y2); seg(ctx, (x1 + x2) / 2, y1, (x1 + x2) / 2, y2)
      const dif = d.pts[1].p - d.pts[0].p, pct = d.pts[0].p ? (dif / d.pts[0].p) * 100 : 0
      h.etiqueta(`${dif >= 0 ? "+" : ""}${h.fmt(dif)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)`, l, t - 4, "#2962FF")
    } else {
      seg(ctx, x1, t, x1, t + hh); seg(ctx, x2, t, x2, t + hh); seg(ctx, x1, (y1 + y2) / 2, x2, (y1 + y2) / 2)
      const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
      const seg2 = Math.abs(d.pts[1].t - d.pts[0].t)
      const dur = seg2 >= 86400 ? `${(seg2 / 86400).toFixed(1)} d` : seg2 >= 3600 ? `${(seg2 / 3600).toFixed(1)} h` : `${Math.round(seg2 / 60)} min`
      h.etiqueta(`${ia != null && ib != null ? `${Math.abs(ib - ia)} velas · ` : ""}${dur}`, l, t + hh + 18, "#2962FF")
    }
    return true
  }
  if (tipo === "previsao") {
    const [[x1, y1], [x2, y2]] = xy
    const sobe = d.pts[1].p >= d.pts[0].p
    ctx.strokeStyle = sobe ? "#089981" : "#F23645"; ctx.setLineDash([5, 4]); seg(ctx, x1, y1, x2, y2); ctx.setLineDash([])
    ctx.beginPath(); ctx.arc(x1, y1, 3.5, 0, Math.PI * 2); ctx.arc(x2, y2, 3.5, 0, Math.PI * 2); ctx.fillStyle = ctx.strokeStyle; ctx.fill()
    const dif = d.pts[1].p - d.pts[0].p, pct = d.pts[0].p ? (dif / d.pts[0].p) * 100 : 0
    const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
    h.etiqueta(`Previsão ${h.fmt(d.pts[1].p)} · ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%${ia != null && ib != null ? ` · ${Math.abs(ib - ia)} velas` : ""}`, x2 + 6, y2 + 4, sobe ? "#089981" : "#F23645")
    return true
  }
  if (tipo === "projecao") {
    const [[x1, y1], [x2, y2], [x3, y3]] = xy
    const x4 = x3 + (x2 - x1), y4 = y3 + (y2 - y1)
    const alvo = d.pts[2].p + (d.pts[1].p - d.pts[0].p)
    ctx.fillStyle = alfa("#2962FF", 0.1)
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = "#2962FF"; seg(ctx, x1, y1, x2, y2); seg(ctx, x2, y2, x3, y3)
    ctx.setLineDash([5, 4]); seg(ctx, x3, y3, x4, y4); ctx.setLineDash([])
    h.etiqueta(`Projeção ${h.fmt(alvo)} (100%)`, x4 + 6, y4 + 4, "#2962FF")
    return true
  }

  // ——— Fibonacci e Gann ———
  if (tipo === "fiboext") {
    const x0 = Math.min(xy[0][0], xy[2][0])
    ctx.setLineDash([4, 4]); seg(ctx, xy[0][0], xy[0][1], xy[1][0], xy[1][1]); seg(ctx, xy[1][0], xy[1][1], xy[2][0], xy[2][1]); ctx.setLineDash([])
    niveisFiboExt(d.pts[0].p, d.pts[1].p, d.pts[2].p).forEach(({ nivel, preco }, k) => {
      const yy = h.y(preco); if (yy == null) return
      ctx.strokeStyle = COR_NIVEIS[k % COR_NIVEIS.length]; ctx.fillStyle = ctx.strokeStyle
      seg(ctx, x0, yy, W, yy); ctx.fillText(`${nivel} (${h.fmt(preco)})`, x0 + 4, yy - 3)
    })
    return true
  }
  if (tipo === "fibocirculos" || tipo === "fiboarcos") {
    const [[x1, y1], [x2, y2]] = xy
    const r = Math.hypot(x2 - x1, y2 - y1)
    ctx.setLineDash([4, 4]); seg(ctx, x1, y1, x2, y2); ctx.setLineDash([])
    const [cx, cy] = tipo === "fibocirculos" ? [x1, y1] : [x2, y2]
    // Arcos: meia-circunferência virada para o ponto A.
    const ini = tipo === "fiboarcos" ? (y1 < y2 ? Math.PI : 0) : 0
    const fim = tipo === "fiboarcos" ? ini + Math.PI : Math.PI * 2
    NIVEIS_FIBO_CIRC.forEach((n, k) => {
      ctx.strokeStyle = COR_NIVEIS[k + 1]; ctx.fillStyle = ctx.strokeStyle
      ctx.beginPath(); ctx.arc(cx, cy, r * n, ini, fim); ctx.stroke()
      ctx.fillText(String(n), cx + r * n + 2, cy - 2)
    })
    return true
  }
  if (tipo === "fibofan" || tipo === "gannfan") {
    const [[x1, y1], [x2, y2]] = xy
    const dx = x2 - x1, dy = y2 - y1
    const raios: Array<[string, number, number]> = tipo === "gannfan"
      ? ANGULOS_GANN.map(([n, k]) => [n, x1 + dx, y1 + dy * k] as [string, number, number])
      : [...NIVEIS_FIBO_FAN.map((n) => [String(n), x2, y1 + dy * n] as [string, number, number]), ["1", x2, y2] as [string, number, number],
        ...NIVEIS_FIBO_FAN.map((n) => [String(n), x1 + dx * n, y2] as [string, number, number])]
    raios.forEach(([n, rx, ry], k) => {
      ctx.strokeStyle = COR_NIVEIS[(k + 1) % COR_NIVEIS.length]; ctx.fillStyle = ctx.strokeStyle
      const [ex, ey] = borda(x1, y1, rx, ry, W, H)
      seg(ctx, x1, y1, ex, ey); ctx.fillText(n, rx + 3, ry - 3)
    })
    if (tipo === "fibofan") { ctx.strokeStyle = alfa("#787B86", 0.6); ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(dx), Math.abs(dy)) }
    return true
  }
  if (tipo === "ganncaixa") {
    const [[x1, y1], [x2, y2]] = xy
    const l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1)
    ctx.fillStyle = alfa("#4CAF50", 0.06); ctx.fillRect(l, t, w, hh)
    ctx.strokeStyle = cor; ctx.strokeRect(l, t, w, hh)
    const div = [0.25, 0.382, 0.5, 0.618, 0.75]
    div.forEach((n, k) => {
      ctx.strokeStyle = alfa(COR_NIVEIS[k + 2], 0.8)
      seg(ctx, l + w * n, t, l + w * n, t + hh); seg(ctx, l, t + hh * n, l + w, t + hh * n)
    })
    ctx.strokeStyle = alfa(cor, 0.7); seg(ctx, x1, y1, x2, y2); seg(ctx, x1, y2, x2, y1)
    return true
  }
  if (tipo === "pitchfork" || tipo === "schiff" || tipo === "schiffmod" || tipo === "pitchforkint") {
    const [[ax, ay], [bx, by], [cx, cy]] = xy
    const mx = (bx + cx) / 2, my = (by + cy) / 2
    let sx = ax, sy = ay
    if (tipo === "schiff") sy = (ay + by) / 2
    if (tipo === "schiffmod") { sx = (ax + bx) / 2; sy = (ay + by) / 2 }
    const dx = mx - sx, dy = my - sy
    const prolongar = (px: number, py: number) => { const [ex, ey] = borda(px, py, px + dx, py + dy, W, H); seg(ctx, px, py, ex, ey) }
    // Interior: as paralelas passam a meio de A–B e de A–C.
    const p1: [number, number] = tipo === "pitchforkint" ? [(ax + bx) / 2, (ay + by) / 2] : [bx, by]
    const p2: [number, number] = tipo === "pitchforkint" ? [(ax + cx) / 2, (ay + cy) / 2] : [cx, cy]
    ctx.fillStyle = alfa("#2962FF", 0.08)
    const [e1x, e1y] = borda(p1[0], p1[1], p1[0] + dx, p1[1] + dy, W, H)
    const [e2x, e2y] = borda(p2[0], p2[1], p2[0] + dx, p2[1] + dy, W, H)
    ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(e1x, e1y); ctx.lineTo(e2x, e2y); ctx.lineTo(p2[0], p2[1]); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = "#F23645"; prolongar(sx, sy)
    ctx.strokeStyle = cor; prolongar(p1[0], p1[1]); prolongar(p2[0], p2[1])
    ctx.setLineDash([3, 3]); seg(ctx, bx, by, cx, cy); if (sx !== ax || sy !== ay) seg(ctx, ax, ay, sx, sy); ctx.setLineDash([])
    return true
  }
  if (tipo === "regressao") {
    const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
    if (ia == null || ib == null) return false
    const i1 = Math.round(Math.min(ia, ib)), i2 = Math.round(Math.max(ia, ib))
    const v = h.fechos(i1, i2)
    const r = regressaoLinear(v)
    if (!r) return false
    const xa = h.xi(i1), xb = h.xi(i1 + v.length - 1)
    if (xa == null || xb == null) return false
    const linhaR = (k: number, c: string, tr: boolean) => {
      const ya = h.y(r.origem + k * r.desvio), yb = h.y(r.origem + r.declive * (v.length - 1) + k * r.desvio)
      if (ya == null || yb == null) return
      ctx.strokeStyle = c; ctx.setLineDash(tr ? [4, 4] : []); seg(ctx, xa, ya, xb, yb)
    }
    const ya2 = h.y(r.origem + 2 * r.desvio), yb2 = h.y(r.origem + r.declive * (v.length - 1) + 2 * r.desvio)
    const ya3 = h.y(r.origem - 2 * r.desvio), yb3 = h.y(r.origem + r.declive * (v.length - 1) - 2 * r.desvio)
    if (ya2 != null && yb2 != null && ya3 != null && yb3 != null) {
      ctx.fillStyle = alfa("#2962FF", 0.08)
      ctx.beginPath(); ctx.moveTo(xa, ya2); ctx.lineTo(xb, yb2); ctx.lineTo(xb, yb3); ctx.lineTo(xa, ya3); ctx.closePath(); ctx.fill()
    }
    linhaR(2, "#2962FF", false); linhaR(-2, "#2962FF", false); linhaR(0, "#F23645", true); ctx.setLineDash([])
    return true
  }

  // ——— formas ———
  if (tipo === "circulo") {
    const [[x1, y1], [x2, y2]] = xy
    ctx.fillStyle = alfa(cor, 0.1); ctx.beginPath(); ctx.arc(x1, y1, Math.hypot(x2 - x1, y2 - y1), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); return true
  }
  if (tipo === "elipse") {
    const [[x1, y1], [x2, y2]] = xy
    ctx.fillStyle = alfa(cor, 0.1); ctx.beginPath()
    ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); return true
  }
  if (tipo === "triangulo") {
    ctx.fillStyle = alfa(cor, 0.1); ctx.beginPath(); ctx.moveTo(xy[0][0], xy[0][1]); ctx.lineTo(xy[1][0], xy[1][1]); ctx.lineTo(xy[2][0], xy[2][1]); ctx.closePath(); ctx.fill(); ctx.stroke(); return true
  }
  if (tipo === "arco" || tipo === "curva") {
    // Arco: passa pelos três pontos (C é o meio); curva: C é o ponto de controlo.
    const [[x1, y1], [x2, y2], [x3, y3]] = xy
    const kx = tipo === "arco" ? 2 * x3 - (x1 + x2) / 2 : x3, ky = tipo === "arco" ? 2 * y3 - (y1 + y2) / 2 : y3
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(kx, ky, x2, y2)
    if (tipo === "arco") { ctx.fillStyle = alfa(cor, 0.1); ctx.fill() }
    ctx.stroke(); return true
  }
  if (tipo === "polilinha" || tipo === "pincel" || tipo === "marcador") {
    if (tipo === "marcador") { ctx.strokeStyle = alfa(d.cor ?? "#FFEB3B", 0.35); ctx.lineWidth = 12; ctx.lineCap = "round" }
    ctx.lineJoin = "round"
    ctx.beginPath(); xy.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke()
    ctx.lineCap = "butt"; ctx.lineJoin = "miter"; return true
  }
  if (tipo === "nota") {
    const [[x1, y1], [x2, y2]] = xy
    const txt = d.texto ?? ""
    ctx.font = "600 12px ui-sans-serif, system-ui"
    const w = Math.min(260, ctx.measureText(txt).width + 16), hh = 24
    seg(ctx, x1, y1, x2, y2)
    ctx.beginPath(); ctx.arc(x1, y1, 3, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = alfa(cor, 0.9); ctx.beginPath(); ctx.roundRect?.(x2 - w / 2, y2 - hh / 2, w, hh, 6); ctx.fill()
    ctx.fillStyle = "#131722"; ctx.fillText(txt, x2 - w / 2 + 8, y2 + 4, w - 12)
    ctx.font = "11px ui-sans-serif, system-ui"; return true
  }

  // ——— padrões e ondas ———
  const rot = ROTULOS[tipo]
  if (rot) {
    const pad = tipo === "xabcd" || tipo === "abcd" || tipo === "ombros" || tipo === "triangulopad" || tipo === "tresimpulsos"
    if (tipo === "xabcd") {
      ctx.fillStyle = alfa(cor === "#E9C46A" ? "#2962FF" : cor, 0.14)
      for (const [i, j, k] of [[0, 1, 2], [2, 3, 4]]) { ctx.beginPath(); ctx.moveTo(xy[i][0], xy[i][1]); ctx.lineTo(xy[j][0], xy[j][1]); ctx.lineTo(xy[k][0], xy[k][1]); ctx.closePath(); ctx.fill() }
    }
    if (tipo === "ombros") {
      // Linha do pescoço pelos dois fundos (pontos 3 e 5), prolongada.
      ctx.fillStyle = alfa("#089981", 0.12)
      ctx.beginPath(); xy.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = "#F23645"; ctx.setLineDash([5, 4])
      const [ex, ey] = borda(xy[2][0], xy[2][1], xy[4][0], xy[4][1], W, H); seg(ctx, xy[2][0], xy[2][1], ex, ey); ctx.setLineDash([])
    }
    if (tipo === "triangulopad") {
      ctx.fillStyle = alfa("#2962FF", 0.1)
      ctx.beginPath(); xy.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); ctx.fill()
      ctx.setLineDash([4, 4]); seg(ctx, xy[0][0], xy[0][1], xy[2][0], xy[2][1]); seg(ctx, xy[1][0], xy[1][1], xy[3][0], xy[3][1]); ctx.setLineDash([])
    }
    ctx.strokeStyle = cor
    ctx.beginPath(); xy.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke()
    // Razões de Fibonacci entre pernas (XABCD/ABCD), como no TradingView.
    if (tipo === "xabcd" || tipo === "abcd") {
      const p = d.pts.map((q) => q.p)
      const o = tipo === "xabcd" ? 1 : 0
      ctx.setLineDash([3, 3]); ctx.strokeStyle = alfa(cor, 0.7)
      const meio = (i: number, j: number, txt: string) => { seg(ctx, xy[i][0], xy[i][1], xy[j][0], xy[j][1]); h.etiqueta(txt, (xy[i][0] + xy[j][0]) / 2 - 14, (xy[i][1] + xy[j][1]) / 2 + 6, "#434651") }
      if (o) { meio(0, 2, r2(razao(p[0], p[1], p[2]))); meio(0, 4, r2(Math.abs(p[1] - p[4]) / Math.abs(p[1] - p[0] || 1))) }
      meio(o, o + 2, r2(razao(p[o], p[o + 1], p[o + 2])))
      meio(o + 1, o + 3, r2(razao(p[o + 1], p[o + 2], p[o + 3])))
      ctx.setLineDash([])
    }
    ctx.font = "600 12px ui-sans-serif, system-ui"
    xy.forEach(([a, b], k) => {
      const txt = rot[k]; if (!txt) return
      const acima = k === 0 ? b < xy[1][1] : b <= xy[k - 1][1]
      const w = ctx.measureText(txt).width
      if (pad) h.etiqueta(txt, a - (w + 8) / 2, acima ? b - 8 : b + 22, cor === "#E9C46A" ? "#2962FF" : cor)
      else { ctx.fillStyle = cor; ctx.fillText(txt, a - w / 2, acima ? b - 8 : b + 16) }
    })
    ctx.font = "11px ui-sans-serif, system-ui"
    return true
  }
  return false
}

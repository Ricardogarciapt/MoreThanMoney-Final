/**
 * O DESENHO NO CANVAS DAS FERRAMENTAS NOVAS (lib/webtrader/desenhos.ts, `pts`): Fibonacci e Gann,
 * forquilhas, padrões, ondas de Elliott, previsão, formas e anotações. As clássicas ficam em
 * desenhos-grafico.tsx; aqui só o que usa a lista de pontos.
 *
 * Tudo em coordenadas de ecrã (media space). `h` traz as conversões tempo/preço ↔ píxel do gráfico.
 */
import {
  ANGULOS_GANN, NIVEIS_FIBO_CIRC, NIVEIS_FIBO_FAN, NIVEIS_FIBO_TEMPO_TEND, ROTULOS, SEQ_FIBO_TEMPO,
  ANCORADOS, anguloEcra, niveisDe, rotuloNivel, fmtDuracao, tracoDe, perfilVolume, razao, regressaoLinear, vwapAncorado,
  type Desenho, type FerramentaPontos, type PontoDesenho,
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
  /** Velas (OHLC e volume) entre dois índices (inclusive). */
  velas: (i1: number, i2: number) => Array<{ open: number; high: number; low: number; close: number; volume?: number }>
  /** Índice da última vela. */
  ultimo: () => number
  fmt: (p: number) => string
  /** Tick do símbolo (minMove), para os ticks como no TV. */
  tick?: number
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

const EMOJI = "ui-sans-serif, system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'"

/** Caixa de texto arredondada; devolve a largura. Linhas separadas por «\n». */
function caixaTexto(ctx: CanvasRenderingContext2D, txt: string, x: number, y: number, fundo: string, frente: string, max = 260): { w: number; h: number } {
  ctx.font = "600 12px ui-sans-serif, system-ui"
  const linhas = txt.split("\n").slice(0, 8)
  const w = Math.min(max, Math.max(...linhas.map((l) => ctx.measureText(l).width)) + 16), hh = 8 + linhas.length * 16
  ctx.fillStyle = fundo; ctx.beginPath(); ctx.roundRect?.(x, y, w, hh, 6); ctx.fill()
  ctx.fillStyle = frente; linhas.forEach((l, i) => ctx.fillText(l, x + 8, y + 17 + i * 16, w - 12))
  ctx.font = "11px ui-sans-serif, system-ui"
  return { w, h: hh }
}

/** Desenha um desenho com `pts`. Devolve false se faltar coordenada (fora do gráfico). */
export function desenharExtra(d: DesenhoPts, h: Ajudas): boolean {
  const { ctx, W, H, cor } = h
  const ancorado = ANCORADOS.has(d.tipo)
  const P = d.pts.map((q) => (ancorado ? [q.t * W, q.p * H] : [h.x(q.t), h.y(q.p)]) as [number | null, number | null])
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


  // ——— marcas de um ponto, notas, ícones ———
  if (tipo === "setaesq" || tipo === "setadir") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    const s = tipo === "setadir" ? -1 : 1
    ctx.fillStyle = d.cor ?? "#2962FF"
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 10 * s, yy - 8); ctx.lineTo(xx + 10 * s, yy - 3); ctx.lineTo(xx + 22 * s, yy - 3)
    ctx.lineTo(xx + 22 * s, yy + 3); ctx.lineTo(xx + 10 * s, yy + 3); ctx.lineTo(xx + 10 * s, yy + 8); ctx.closePath(); ctx.fill(); return true
  }
  if (tipo === "icone" || tipo === "sticker") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    const tam = tipo === "sticker" ? 44 : 22
    ctx.font = `${tam}px ${EMOJI}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"
    ctx.fillStyle = cor; ctx.fillText(d.texto ?? "★", xx, yy)
    ctx.textAlign = "start"; ctx.textBaseline = "alphabetic"; ctx.font = "11px ui-sans-serif, system-ui"; return true
  }
  if (tipo === "textoancorado") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    ctx.font = "600 13px ui-sans-serif, system-ui"; ctx.fillStyle = cor; ctx.fillText(d.texto ?? "", xx, yy)
    ctx.font = "11px ui-sans-serif, system-ui"; return true
  }
  if (tipo === "notaancorada" || tipo === "ideia" || tipo === "comentario" || tipo === "tabela") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    if (tipo === "tabela") {
      const linhas = (d.texto ?? "").split(";").map((l) => l.split("|").map((c) => c.trim())).slice(0, 10)
      const cols = Math.max(...linhas.map((l) => l.length))
      ctx.font = "12px ui-sans-serif, system-ui"
      const larg = Array.from({ length: cols }, (_, c) => Math.min(160, Math.max(...linhas.map((l) => ctx.measureText(l[c] ?? "").width)) + 14))
      const tw = larg.reduce((a, b) => a + b, 0), th = linhas.length * 20
      ctx.fillStyle = "rgba(19,23,34,0.92)"; ctx.fillRect(xx, yy, tw, th)
      ctx.strokeStyle = alfa(cor, 0.7); ctx.lineWidth = 1; ctx.strokeRect(xx, yy, tw, th)
      linhas.forEach((l, r) => {
        let cx = xx
        if (r) seg(ctx, xx, yy + r * 20, xx + tw, yy + r * 20)
        l.forEach((c, k) => {
          ctx.fillStyle = r === 0 ? cor : "#D1D4DC"; ctx.font = r === 0 ? "600 12px ui-sans-serif, system-ui" : "12px ui-sans-serif, system-ui"
          ctx.fillText(c, cx + 7, yy + r * 20 + 14, larg[k] - 10)
          cx += larg[k]; if (k < cols - 1) seg(ctx, cx, yy, cx, yy + th)
        })
      })
      ctx.font = "11px ui-sans-serif, system-ui"; return true
    }
    const txt = tipo === "ideia" ? `💡 Ideia\n${d.texto ?? ""}` : d.texto ?? ""
    const b = caixaTexto(ctx, txt, xx, yy - (tipo === "comentario" ? 40 : 0), tipo === "ideia" ? "rgba(41,98,255,0.92)" : alfa(cor, 0.92), tipo === "ideia" ? "#FFFFFF" : "#131722", 280)
    if (tipo === "comentario") {
      ctx.fillStyle = alfa(cor, 0.92)
      ctx.beginPath(); ctx.moveTo(xx + 10, yy - 40 + b.h); ctx.lineTo(xx, yy); ctx.lineTo(xx + 24, yy - 40 + b.h); ctx.closePath(); ctx.fill()
    }
    return true
  }
  if (tipo === "placa") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    ctx.lineWidth = 2; seg(ctx, xx, yy, xx, yy - 34); ctx.lineWidth = d.w ?? 1.5
    ctx.beginPath(); ctx.arc(xx, yy, 3, 0, Math.PI * 2); ctx.fill()
    caixaTexto(ctx, d.texto ?? "", xx - 4, yy - 58, alfa(cor, 0.95), "#131722", 200)
    return true
  }
  if (tipo === "pin") {
    const [xx, yy] = P[0]; if (xx == null || yy == null) return false
    ctx.fillStyle = d.cor ?? "#F23645"
    ctx.beginPath(); ctx.arc(xx, yy - 16, 7, Math.PI, 0); ctx.lineTo(xx, yy); ctx.closePath(); ctx.fill()
    ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.arc(xx, yy - 16, 2.5, 0, Math.PI * 2); ctx.fill()
    if (d.texto) caixaTexto(ctx, d.texto, xx + 10, yy - 40, "rgba(19,23,34,0.92)", "#D1D4DC", 220)
    return true
  }
  if (tipo === "vwap") {
    const i0 = h.indice(d.pts[0].t); if (i0 == null) return false
    const ini = Math.round(i0), fim = h.ultimo()
    const vs = h.velas(ini, fim)
    const v = vwapAncorado(vs, 0)
    ctx.strokeStyle = d.cor ?? "#2962FF"; ctx.lineWidth = d.w ?? 2
    ctx.beginPath()
    let primeiro = true
    v.forEach((val, k) => { const xx = h.xi(ini + k), yy = h.y(val); if (xx == null || yy == null) return; if (primeiro) { ctx.moveTo(xx, yy); primeiro = false } else ctx.lineTo(xx, yy) })
    ctx.stroke()
    const xa = h.xi(ini), ya = v.length ? h.y(v[0]) : null
    if (xa != null && ya != null) { ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(xa, ya, 3.5, 0, Math.PI * 2); ctx.fill() }
    const xu = h.xi(ini + v.length - 1), yu = v.length ? h.y(v[v.length - 1]) : null
    if (xu != null && yu != null) h.etiqueta(`VWAP ${h.fmt(v[v.length - 1])}`, xu + 6, yu + 4, (d.cor ?? "#2962FF"))
    return true
  }
  if (tipo === "ghostfeed") {
    // Cada ponto é o fecho de uma vela-fantasma; a abertura é o fecho anterior.
    const pts = d.pts.map((q) => [h.x(q.t), h.y(q.p), q.p] as const).filter(([a, b]) => a != null && b != null) as Array<readonly [number, number, number]>
    for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = pts[k - 1], [x1, y1, p1] = pts[k], p0 = pts[k - 1][2]
      const sobe = p1 >= p0, larg = Math.max(3, Math.min(14, Math.abs(x1 - x0) * 0.6))
      ctx.globalAlpha = 0.55
      ctx.fillStyle = sobe ? "#089981" : "#F23645"; ctx.strokeStyle = ctx.fillStyle
      const ext = Math.abs(y1 - y0) * 0.25 + 3
      seg(ctx, x1, Math.min(y0, y1) - ext, x1, Math.max(y0, y1) + ext)
      ctx.fillRect(x1 - larg / 2, Math.min(y0, y1), larg, Math.max(1, Math.abs(y1 - y0)))
      ctx.globalAlpha = 1
    }
    return true
  }
  if (tipo === "caminho") {
    if (!P.every(([a, b]) => a != null && b != null)) return false
    const q = P as Array<[number, number]>
    ctx.beginPath(); q.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke()
    const [xa, ya] = q[q.length - 2], [xb, yb] = q[q.length - 1]
    const ang = Math.atan2(yb - ya, xb - xa), k = 11
    ctx.beginPath(); ctx.moveTo(xb, yb); ctx.lineTo(xb - k * Math.cos(ang - 0.45), yb - k * Math.sin(ang - 0.45))
    ctx.lineTo(xb - k * Math.cos(ang + 0.45), yb - k * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill()
    return true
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


  // ——— linhas com informação, canais ———
  if (tipo === "infolinha" || tipo === "angulo") {
    const [[x1, y1], [x2, y2]] = xy
    seg(ctx, x1, y1, x2, y2)
    const ang = anguloEcra(x1, y1, x2, y2)
    if (tipo === "angulo") {
      ctx.setLineDash([3, 3]); seg(ctx, x1, y1, x1 + Math.max(40, Math.abs(x2 - x1) * 0.6), y1); ctx.setLineDash(d.tr ? [4, 4] : [])
      ctx.beginPath(); ctx.arc(x1, y1, 26, 0, -ang * Math.PI / 180, ang > 0); ctx.stroke()
      h.etiqueta(`${ang.toFixed(1)}°`, x1 + 30, y1 + (ang > 0 ? -6 : 18), "#434651")
    } else {
      const dif = d.pts[1].p - d.pts[0].p, pct = d.pts[0].p ? (dif / d.pts[0].p) * 100 : 0
      const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
      const s2 = Math.abs(d.pts[1].t - d.pts[0].t)
      const dur = s2 >= 86400 ? `${(s2 / 86400).toFixed(1)} d` : s2 >= 3600 ? `${(s2 / 3600).toFixed(1)} h` : `${Math.round(s2 / 60)} min`
      caixaTexto(ctx, `${dif >= 0 ? "+" : ""}${h.fmt(dif)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)\n${ia != null && ib != null ? `${Math.round(Math.abs(ib - ia))} velas · ` : ""}${dur}\n${ang.toFixed(1)}°`,
        x2 + 8, y2 - 10, "rgba(19,23,34,0.9)", "#D1D4DC", 200)
    }
    return true
  }
  if (tipo === "topoplano" || tipo === "fundoplano") {
    const [[x1, y1], [x2, y2], [, y3]] = xy
    ctx.fillStyle = alfa("#2962FF", 0.1)
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2, y3); ctx.lineTo(x1, y3); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = cor === "#E9C46A" ? "#2962FF" : cor; seg(ctx, x1, y1, x2, y2); seg(ctx, x1, y3, x2, y3)
    return true
  }
  if (tipo === "canaldisjunto") {
    const [[x1, y1], [x2, y2], [x3, y3]] = xy
    const y4 = y3 - (y2 - y1)
    ctx.fillStyle = alfa("#2962FF", 0.1)
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2 + (x3 - x1), y4); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = cor === "#E9C46A" ? "#2962FF" : cor; seg(ctx, x1, y1, x2, y2); seg(ctx, x3, y3, x2 + (x3 - x1), y4)
    return true
  }
  if (tipo === "fibocanal") {
    const [[x1, y1], [x2, y2], [x3, y3]] = xy
    const off = y3 - (y1 + ((y2 - y1) * (x3 - x1)) / ((x2 - x1) || 1))
    ;[0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618].forEach((n, k) => {
      ctx.strokeStyle = COR_NIVEIS[k % COR_NIVEIS.length]; ctx.fillStyle = ctx.strokeStyle
      const a = [x1, y1 + off * n] as const, b = [x2, y2 + off * n] as const
      const [ex, ey] = borda(a[0], a[1], b[0], b[1], W, H)
      seg(ctx, a[0], a[1], ex, ey); ctx.fillText(String(n), a[0] - 28, a[1] + 4)
    })
    return true
  }
  if (tipo === "fiboespiral") {
    // Espiral de ouro: o raio multiplica-se por φ a cada quarto de volta; A = centro, B = raio e ângulo inicial.
    const [[x1, y1], [x2, y2]] = xy
    const r0 = Math.hypot(x2 - x1, y2 - y1), a0 = Math.atan2(y2 - y1, x2 - x1), phi = 1.6180339887
    ctx.beginPath()
    for (let k = 0; k <= 400; k++) {
      const th = -3 * Math.PI + (k / 400) * 5 * Math.PI
      const r = r0 * Math.pow(phi, th / (Math.PI / 2))
      const px = x1 + r * Math.cos(a0 + th), py = y1 + r * Math.sin(a0 + th)
      if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py)
    }
    ctx.stroke(); ctx.setLineDash([4, 4]); seg(ctx, x1, y1, x2, y2); ctx.setLineDash([])
    return true
  }
  if (tipo === "fibocunha" || tipo === "setor") {
    const [[x1, y1], [x2, y2], [x3, y3]] = xy
    const r = Math.hypot(x2 - x1, y2 - y1), a1 = Math.atan2(y2 - y1, x2 - x1), a2 = Math.atan2(y3 - y1, x3 - x1)
    if (tipo === "setor") {
      ctx.fillStyle = alfa(cor, 0.15); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.arc(x1, y1, r, a1, a2); ctx.closePath(); ctx.fill(); ctx.stroke()
      return true
    }
    seg(ctx, x1, y1, x1 + r * Math.cos(a1), y1 + r * Math.sin(a1)); seg(ctx, x1, y1, x1 + r * Math.cos(a2), y1 + r * Math.sin(a2))
    ;[0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach((n, k) => {
      ctx.strokeStyle = COR_NIVEIS[k + 1]; ctx.fillStyle = ctx.strokeStyle
      ctx.beginPath(); ctx.arc(x1, y1, r * n, a1, a2); ctx.stroke()
      ctx.fillText(String(n), x1 + r * n * Math.cos(a1) + 3, y1 + r * n * Math.sin(a1) - 3)
    })
    return true
  }
  if (tipo === "pitchfan") {
    const [[ax, ay], [bx, by], [cx, cy]] = xy
    ;[0, 0.25, 0.382, 0.5, 0.618, 0.75, 1].forEach((n, k) => {
      const px = bx + (cx - bx) * n, py = by + (cy - by) * n
      ctx.strokeStyle = n === 0.5 ? "#F23645" : COR_NIVEIS[(k + 2) % COR_NIVEIS.length]
      const [ex, ey] = borda(ax, ay, px, py, W, H); seg(ctx, ax, ay, ex, ey)
    })
    ctx.strokeStyle = cor; ctx.setLineDash([3, 3]); seg(ctx, bx, by, cx, cy); ctx.setLineDash([])
    return true
  }
  if (tipo === "gannquadrado" || tipo === "gannquadradofixo") {
    // Fixo: quadrado de 160 px no ecrã a partir do ponto (como o «Gann square fixed»).
    const [[x1, y1], [x2, y2]] = tipo === "gannquadradofixo" ? [xy[0], [xy[0][0] + 160, xy[0][1] - 160]] : xy
    const l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1)
    ctx.fillStyle = alfa("#FF9800", 0.06); ctx.fillRect(l, t, w, hh); ctx.strokeRect(l, t, w, hh)
    for (let k = 1; k < 4; k++) { ctx.strokeStyle = alfa("#787B86", 0.7); seg(ctx, l + (w * k) / 4, t, l + (w * k) / 4, t + hh); seg(ctx, l, t + (hh * k) / 4, l + w, t + (hh * k) / 4) }
    ctx.strokeStyle = alfa(cor, 0.85)
    for (const [sx, sy] of [[l, t + hh], [l, t]] as Array<[number, number]>) {
      for (const k of [1, 2, 3, 4]) { seg(ctx, sx, sy, l + w, sy === t ? t + (hh * k) / 4 : t + hh - (hh * k) / 4); seg(ctx, sx, sy, l + (w * k) / 4, sy === t ? t + hh : t) }
    }
    return true
  }
  if (tipo === "ciclostempo") {
    const [[x1, y1], [x2]] = xy
    const d2 = x2 - x1; if (Math.abs(d2) < 4) return false
    for (let k = 0, x = x1; k < 80 && x < W + Math.abs(d2); k++, x += Math.abs(d2)) {
      ctx.beginPath(); ctx.arc(x + Math.abs(d2) / 2, y1, Math.abs(d2) / 2, Math.PI, 0); ctx.stroke()
    }
    return true
  }
  if (tipo === "senoide") {
    const [[x1, y1], [x2, y2]] = xy
    const meio = Math.abs(x2 - x1); if (meio < 3) return false
    const amp = (y2 - y1) / 2, cy = (y1 + y2) / 2
    ctx.beginPath()
    for (let x = 0; x <= W; x += 2) { const yy = cy - amp * Math.cos(((x - x1) / meio) * Math.PI); if (x) ctx.lineTo(x, yy); else ctx.moveTo(x, yy) }
    ctx.stroke(); return true
  }
  if (tipo === "padraobarras") {
    // Copia as velas de A a B e projeta-as a seguir a B, a começar no fecho de B.
    const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
    if (ia == null || ib == null) return false
    const i1 = Math.round(Math.min(ia, ib)), i2 = Math.round(Math.max(ia, ib))
    const vs = h.velas(i1, i2)
    if (!vs.length) return false
    const desl = vs[vs.length - 1].close - vs[0].open
    const base = h.velas(i2, i2)[0]?.close ?? vs[vs.length - 1].close
    const ajuste = base - vs[0].open
    ctx.globalAlpha = 0.5
    vs.forEach((v, k) => {
      const xx = h.xi(i2 + 1 + k); if (xx == null) return
      const o = h.y(v.open + ajuste), c = h.y(v.close + ajuste), hi = h.y(v.high + ajuste), lo = h.y(v.low + ajuste)
      if (o == null || c == null || hi == null || lo == null) return
      ctx.strokeStyle = cor === "#E9C46A" ? "#2962FF" : cor
      seg(ctx, xx, hi, xx, lo); seg(ctx, xx - 3, o, xx, o); seg(ctx, xx, c, xx + 3, c)
    })
    ctx.globalAlpha = 1
    const [[x1, y1], [x2, y2]] = xy
    ctx.strokeStyle = alfa("#2962FF", 0.6); ctx.setLineDash([3, 3]); ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); ctx.setLineDash([])
    void desl
    return true
  }
  if (tipo === "perfilvolume") {
    const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
    if (ia == null || ib == null) return false
    const i1 = Math.round(Math.min(ia, ib)), i2 = Math.round(Math.max(ia, ib))
    const pf = perfilVolume(h.velas(i1, i2), 24)
    const xa = h.xi(i1), xb = h.xi(i2)
    if (!pf || xa == null || xb == null) return false
    const larg = Math.max(30, (xb - xa) * 0.45), maxv = Math.max(...pf.faixas.map((f) => f.vol)) || 1
    ctx.fillStyle = alfa("#2962FF", 0.05); ctx.fillRect(xa, h.y(pf.max) ?? 0, xb - xa, (h.y(pf.min) ?? 0) - (h.y(pf.max) ?? 0))
    pf.faixas.forEach((f, k) => {
      const yt = h.y(f.ate), yb = h.y(f.de); if (yt == null || yb == null) return
      const w = (f.vol / maxv) * larg, ws = (f.sobe / maxv) * larg
      ctx.fillStyle = k === pf.poc ? "rgba(242,54,69,0.55)" : "rgba(41,98,255,0.35)"; ctx.fillRect(xa, yt + 1, w, Math.max(1, yb - yt - 1))
      ctx.fillStyle = k === pf.poc ? "rgba(242,54,69,0.35)" : "rgba(8,153,129,0.35)"; ctx.fillRect(xa, yt + 1, ws, Math.max(1, yb - yt - 1))
    })
    const yp = h.y((pf.faixas[pf.poc].de + pf.faixas[pf.poc].ate) / 2)
    if (yp != null) { ctx.strokeStyle = "#F23645"; seg(ctx, xa, yp, xb, yp); h.etiqueta(`POC ${h.fmt((pf.faixas[pf.poc].de + pf.faixas[pf.poc].ate) / 2)}`, xb + 4, yp + 4, "#F23645") }
    return true
  }
  if (tipo === "curvadupla") {
    const [[x1, y1], [x2, y2], [x3, y3]] = xy
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x3, y3, mx, my); ctx.quadraticCurveTo(2 * mx - x3, 2 * my - y3, x2, y2); ctx.stroke()
    return true
  }
  if (tipo === "retrodado") {
    const [[x1, y1], [x2, y2], [x3, y3]] = xy
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1
    const nx = -dy / l, ny = dx / l, dist = (x3 - x1) * nx + (y3 - y1) * ny
    ctx.fillStyle = alfa(cor, 0.12)
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2 + nx * dist, y2 + ny * dist); ctx.lineTo(x1 + nx * dist, y1 + ny * dist); ctx.closePath(); ctx.fill(); ctx.stroke()
    return true
  }
  if (tipo === "marcadorseta") {
    const [[x1, y1], [x2, y2]] = xy
    const ang = Math.atan2(y2 - y1, x2 - x1), l = Math.hypot(x2 - x1, y2 - y1)
    ctx.save(); ctx.translate(x1, y1); ctx.rotate(ang); ctx.fillStyle = d.cor ?? "#2962FF"
    ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(Math.max(0, l - 14), -3); ctx.lineTo(Math.max(0, l - 14), -9); ctx.lineTo(l, 0)
    ctx.lineTo(Math.max(0, l - 14), 9); ctx.lineTo(Math.max(0, l - 14), 3); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill(); ctx.restore()
    return true
  }
  if (tipo === "notapreco" || tipo === "balao") {
    const [[x1, y1], [x2, y2]] = xy
    const txt = tipo === "notapreco" ? `${h.fmt(d.pts[0].p)}${d.texto ? ` · ${d.texto}` : ""}` : d.texto ?? ""
    ctx.font = "600 12px ui-sans-serif, system-ui"
    const w = Math.min(260, ctx.measureText(txt).width + 16), hh = 24
    ctx.font = "11px ui-sans-serif, system-ui"
    if (tipo === "balao") {
      ctx.fillStyle = alfa(cor, 0.92)
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - 8, y2); ctx.lineTo(x2 + 8, y2); ctx.closePath(); ctx.fill()
    } else { seg(ctx, x1, y1, x2, y2); ctx.beginPath(); ctx.arc(x1, y1, 3, 0, Math.PI * 2); ctx.fill() }
    caixaTexto(ctx, txt, x2 - w / 2, y2 - hh / 2, alfa(cor, 0.92), "#131722", 260)
    return true
  }
  // ——— medição ———
  if (tipo === "intervalopreco" || tipo === "intervalodatas") {
    const [[x1, y1], [x2, y2]] = xy
    const l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1)
    ctx.fillStyle = alfa(cor === "#E9C46A" ? "#2962FF" : cor, 0.15); ctx.fillRect(l, t, w, hh)
    ctx.strokeStyle = cor === "#E9C46A" ? "#2962FF" : cor
    if (tipo === "intervalopreco") {
      seg(ctx, l, y1, l + w, y1); seg(ctx, l, y2, l + w, y2); seg(ctx, (x1 + x2) / 2, y1, (x1 + x2) / 2, y2)
      const dif = d.pts[1].p - d.pts[0].p, pct = d.pts[0].p ? (dif / d.pts[0].p) * 100 : 0
      const ticks = h.tick ? Math.round(dif / h.tick) : null
      h.etiqueta(`${dif >= 0 ? "+" : ""}${h.fmt(dif)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)${ticks != null ? ` ${ticks}` : ""}`, l, t - 4, "#2962FF")
    } else {
      seg(ctx, x1, t, x1, t + hh); seg(ctx, x2, t, x2, t + hh); seg(ctx, x1, (y1 + y2) / 2, x2, (y1 + y2) / 2)
      const ia = h.indice(d.pts[0].t), ib = h.indice(d.pts[1].t)
      const seg2 = Math.abs(d.pts[1].t - d.pts[0].t)
      const dur = fmtDuracao(seg2)
      h.etiqueta(`${ia != null && ib != null ? `${Math.abs(ib - ia)} velas, ` : ""}${dur}`, l, t + hh + 18, "#2962FF")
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
    ctx.setLineDash(tracoDe(d))
    const ext = d.ext ?? "dir"
    const xd = Math.max(xy[0][0], xy[2][0])
    const ini = ext === "esq" || ext === "ambos" ? 0 : x0, fim = ext === "dir" || ext === "ambos" ? W : xd
    const [pa, pb] = d.inv ? [d.pts[1].p, d.pts[0].p] : [d.pts[0].p, d.pts[1].p]
    const ns = niveisDe(d).map((n) => { const preco = d.pts[2].p + (pb - pa) * n.v; return { ...n, preco, yy: h.y(preco) } })
    const op = d.opac ?? 0.06
    if (op > 0) for (let i = 0; i < ns.length - 1; i++) {
      const n1 = ns[i], n2 = ns[i + 1]
      if (n1.yy == null || n2.yy == null) continue
      ctx.fillStyle = alfa(n2.cor, op); ctx.fillRect(ini, Math.min(n1.yy, n2.yy), fim - ini, Math.abs(n2.yy - n1.yy))
    }
    for (const n of ns) {
      if (n.yy == null) continue
      ctx.strokeStyle = n.cor; ctx.fillStyle = n.cor
      seg(ctx, ini, n.yy, fim, n.yy)
      const partes = [d.semRotulos ? "" : rotuloNivel(n.v, d.nivPct), d.semPrecos ? "" : `(${h.fmt(n.preco)})`].filter(Boolean)
      if (partes.length) ctx.fillText(partes.join(" "), x0 + 4, n.yy - 3)
    }
    ctx.setLineDash([])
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
    ctx.fillStyle = alfa(d.fundo ?? "#4CAF50", d.opac ?? 0.06); ctx.fillRect(l, t, w, hh)
    ctx.strokeStyle = cor; ctx.strokeRect(l, t, w, hh)
    // Divisões = os níveis do desenho (definições); 0 e 1 são as bordas.
    ctx.setLineDash(tracoDe(d))
    for (const n of niveisDe(d)) {
      if (n.v <= 0 || n.v >= 1) continue
      ctx.strokeStyle = alfa(n.cor, 0.8); ctx.fillStyle = n.cor
      seg(ctx, l + w * n.v, t, l + w * n.v, t + hh); seg(ctx, l, t + hh * n.v, l + w, t + hh * n.v)
      if (!d.semRotulos) { ctx.fillText(rotuloNivel(n.v, d.nivPct), l + w * n.v + 2, t - 3); ctx.fillText(rotuloNivel(n.v, d.nivPct), l - 28, t + hh * n.v + 3) }
    }
    ctx.setLineDash([])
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
    const pad = tipo === "xabcd" || tipo === "cypher" || tipo === "abcd" || tipo === "ombros" || tipo === "triangulopad" || tipo === "tresimpulsos"
    if (tipo === "xabcd" || tipo === "cypher") {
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
    if (tipo === "xabcd" || tipo === "cypher" || tipo === "abcd") {
      const p = d.pts.map((q) => q.p)
      const o = tipo === "abcd" ? 0 : 1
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

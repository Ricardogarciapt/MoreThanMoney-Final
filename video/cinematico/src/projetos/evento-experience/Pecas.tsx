// Série de peças curtas do MoreThanMoney Experience (reels 9:16; também 4:5/16:9).
// Render: bash video/cinematico/projetos-evento.sh <peca>   (hype | historia | goodie | educadores | ferramentas)
import React from 'react'
import { AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Pelicula, Plano, Titulo, Etiqueta, clamp, fontTexto, fontTitulo } from '../../motor/util'
import { FONTES_CSS, OURO, OURO_CLARO, FUNDO, ouro } from '../../motor/marca'
import { Cta, Feixes, Po } from './Video'

type Cena =
  | { t: 'stock'; src: string; dur: number; l1?: string; l2?: string; dest?: string[]; grade?: 'noite' | 'frio' | 'ouro' | 'neutro'; et?: string }
  | { t: 'foto'; src: string; dur: number; l1?: string; l2?: string; dest?: string[]; et?: string; pos?: string }
  | { t: 'grande'; dur: number; n: string; sub: string; src?: string }
  | { t: 'grelha'; dur: number; et: string; itens: { src: string; nome: string; sub?: string }[] }
  | { t: 'cta'; dur: number }

const CTA: Cena = { t: 'cta', dur: 210 }
export const PECAS: Record<string, { cenas: Cena[]; falas: number[] }> = {
  // 15 s sem voz: cortes rápidos, só música e texto
  hype: {
    falas: [],
    cenas: [
      { t: 'stock', src: 'evento_holofotes', dur: 45, l1: '27.02.2027', grade: 'ouro' },
      { t: 'stock', src: 'evento_multidao_lenta', dur: 45, l1: '200 lugares', dest: ['200'], grade: 'ouro' },
      { t: 'foto', src: 'evento/palco.jpg', dur: 60, l1: 'MoreThanMoney', l2: 'Experience', pos: '45% 40%' },
      { t: 'stock', src: 'evento_orador_bracos', dur: 45, l1: 'Um dia.', l2: 'Uma sala.', grade: 'ouro' },
      { t: 'grande', dur: 75, n: '37,50 €', sub: 'Exclusive em early bird · até 2 de janeiro', src: 'evento_maos_ar' },
      { ...CTA, dur: 180 },
    ],
  },
  historia: {
    falas: [0.5, 6.3, 12.0, 18.3, 25.0, 30.6],
    cenas: [
      { t: 'foto', src: 'ricardogarcia/trajeto-origem.jpg', dur: 180, l1: 'Família humilde.', l2: 'Porto.', et: 'O início', pos: '50% 35%' },
      { t: 'foto', src: 'ricardogarcia/trajeto-farda.jpg', dur: 170, l1: '14 anos de', l2: 'disciplina militar', dest: ['disciplina'], et: 'Paraquedistas · Fuzileiros · GNR', pos: '50% 30%' },
      { t: 'foto', src: 'ricardogarcia/trajeto-grade.jpg', dur: 190, l1: 'Destruí tudo', l2: 'para reconstruir', dest: ['reconstruir'], pos: '50% 40%' },
      { t: 'foto', src: 'evento/palco.jpg', dur: 200, l1: 'Hoje subo', l2: 'a um palco', dest: ['palco'], et: 'Sem promessas · com método', pos: '45% 40%' },
      { t: 'stock', src: 'evento_multidao_lenta', dur: 170, l1: 'Quero-te', l2: 'nessa sala', dest: ['sala'], grade: 'ouro', et: '27 de fevereiro' },
      CTA,
    ],
  },
  goodie: {
    falas: [0.6, 6.2],
    cenas: [
      { t: 'foto', src: 'evento/mockups/goodie-bag-flatlay.jpg', dur: 170, l1: 'Goodie bag', l2: 'MoreThanMoney', dest: ['Goodie', 'bag'], et: 'VIP · Exclusive', pos: '50% 45%' },
      { t: 'grelha', dur: 210, et: 'Vai contigo para casa', itens: [
        { src: 'evento/mockups/tshirt.jpg', nome: 'T-shirt' },
        { src: 'evento/mockups/portachaves.jpg', nome: 'Porta-chaves 3D' },
        { src: 'evento/mockups/livro.jpg', nome: 'Voucher do livro' },
      ] },
      { t: 'grande', dur: 110, n: '37,50 €', sub: 'VIP com goodie bag incluído', src: 'evento_aplauso_palco' },
      CTA,
    ],
  },
  educadores: {
    falas: [0.6, 7.4],
    cenas: [
      { t: 'stock', src: 'evento_orador_costas', dur: 200, l1: '7 dias de imersão', l2: 'com um educador', dest: ['imersão'], grade: 'ouro', et: 'Bilhete Exclusive' },
      { t: 'grelha', dur: 220, et: 'Tu escolhes', itens: [
        { src: 'edu-ricardo.jpg', nome: 'Ricardo' },
        { src: 'edu-ruben.jpg', nome: 'Ruben' },
        { src: 'edu-maria.jpg', nome: 'Maria' },
      ] },
      { t: 'grande', dur: 150, n: '60 € → 37,50 €', sub: 'Exclusive em early bird · até 2 de janeiro', src: 'evento_aplauso_palco' },
      CTA,
    ],
  },
  ferramentas: {
    falas: [0.6, 6.8],
    cenas: [
      { t: 'stock', src: 'evento_apresentacao', dur: 130, l1: 'Não vais sair', l2: 'só inspirado', dest: ['inspirado'], grade: 'ouro' },
      { t: 'grelha', dur: 220, et: 'Vais sair com as ferramentas', itens: [
        { src: 'app-scanner.jpg', nome: 'Scanners' },
        { src: 'app-feed.jpg', nome: 'Comunidade' },
        { src: 'app-webtrader.jpg', nome: 'Gráficos' },
      ] },
      { t: 'stock', src: 'evento_aplauso_conf', dur: 110, l1: '27 de fevereiro', grade: 'ouro' },
      CTA,
    ],
  },
}
export const duracaoPeca = (p: string) => (PECAS[p] || PECAS.hype).cenas.reduce((a, c) => a + c.dur, 0)

const useV = () => { const { width, height } = useVideoConfig(); return { v: height > width, k: Math.min(width, height) / 1080 } }

const FotoKB: React.FC<{ src: string; dur: number; pos?: string }> = ({ src, dur, pos = '50% 40%' }) => {
  const f = useCurrentFrame()
  const z = interpolate(f, [0, dur], [1.04, 1.16])
  const o = interpolate(f, [0, 8, dur - 8, dur], [0, 1, 1, 0], clamp)
  return (
    <AbsoluteFill style={{ opacity: o, overflow: 'hidden' }}>
      <Img src={staticFile(src)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(40px) brightness(.4)', transform: 'scale(1.2)' }} />
      <Img src={staticFile(src)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `scale(${z})`, filter: 'saturate(1.05) contrast(1.1) brightness(.82) sepia(.12)' }} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(5,5,6,.15), rgba(5,5,6,.1) 45%, rgba(5,5,6,.92))' }} />
    </AbsoluteFill>
  )
}

const Textos: React.FC<{ l1?: string; l2?: string; dest?: string[]; et?: string; dur: number }> = ({ l1, l2, dest = [], et, dur }) => {
  const { v, k } = useV()
  const y = v ? 300 * k : 200 * k
  return (
    <>
      {et && <Etiqueta style={{ position: 'absolute', top: `calc(50% + ${y - 130 * k}px)`, width: '100%', textAlign: 'center', fontSize: 26 * k }}>{et}</Etiqueta>}
      {l1 && <Titulo texto={l1} de={6} ate={dur - 12} size={(v ? 120 : 110) * k} y={y} destaque={dest} />}
      {l2 && <Titulo texto={l2} de={14} ate={dur - 12} size={(v ? 120 : 110) * k} y={y + 125 * k} destaque={dest} />}
    </>
  )
}

const Grande: React.FC<{ n: string; sub: string; src?: string; dur: number }> = ({ n, sub, src, dur }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const { k } = useV()
  const s = spring({ frame: f - 4, fps, config: { damping: 11, stiffness: 140 } })
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', background: '#050506' }}>
      {src && <Plano src={src} de={0} dur={dur} grade="ouro" escuro={0.55} />}
      <Feixes forca={0.6} />
      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 50px' }}>
        <div style={{ fontFamily: fontTitulo, fontSize: Math.min(200, 1500 / n.length) * k, lineHeight: 1, color: '#fff', transform: `scale(${0.7 + 0.3 * s})`, opacity: s, textShadow: `0 0 80px ${ouro(0.6)}`, whiteSpace: 'nowrap' }}>{n}</div>
        <div style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 38 * k, color: OURO_CLARO, marginTop: 24 * k, opacity: interpolate(f, [16, 30], [0, 1], clamp) }}>{sub}</div>
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

const Grelha: React.FC<{ et: string; itens: { src: string; nome: string; sub?: string }[] }> = ({ et, itens }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const { v, k } = useV()
  const cols = v ? (itens.length === 3 ? 3 : 2) : itens.length
  const w = v ? (cols === 3 ? 320 : 440) : 380
  const h = v ? (cols === 3 ? 660 : 560) : 520
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 30%, #1c160a, ${FUNDO} 70%)`, alignItems: 'center', justifyContent: 'center' }}>
      <Po n={30} />
      <Etiqueta style={{ position: 'absolute', top: v ? '7%' : '8%', width: '100%', textAlign: 'center', fontSize: 30 * k }}>{et}</Etiqueta>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${w}px)`, gap: 28, marginTop: 40 }}>
        {itens.map((it, i) => {
          const s = spring({ frame: f - 6 - i * 10, fps, config: { damping: 14, stiffness: 120 } })
          const zoom = interpolate(f, [0, 220], [1.05, 1.15])
          return (
            <div key={i} style={{ position: 'relative', width: w, height: h, borderRadius: 26, overflow: 'hidden', border: `1px solid ${ouro(0.5)}`, boxShadow: `0 30px 70px rgba(0,0,0,.6), 0 0 30px ${ouro(0.15)}`, opacity: s, transform: `perspective(1200px) translateY(${(1 - s) * 120}px) rotateY(${(1 - s) * (i % 2 ? -25 : 25)}deg)` }}>
              <Img src={staticFile(it.src)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 25%', transform: `scale(${zoom})` }} />
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '60px 22px 20px', background: 'linear-gradient(180deg, transparent, rgba(0,0,0,.92))' }}>
                <div style={{ fontFamily: fontTitulo, textTransform: 'uppercase', fontSize: cols === 3 && v ? 38 : 44, color: '#fff' }}>{it.nome}</div>
                {it.sub && <div style={{ fontFamily: fontTexto, fontSize: 24, color: OURO_CLARO }}>{it.sub}</div>}
              </div>
            </div>
          )
        })}
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

export const Peca: React.FC<{ peca: string }> = ({ peca: p }) => {
  const { cenas } = PECAS[p] || PECAS.hype
  let t = 0
  return (
    <AbsoluteFill style={{ background: FUNDO }}>
      <style>{FONTES_CSS}</style>
      {cenas.map((c, i) => {
        const de = t; t += c.dur
        return (
          <Sequence key={i} from={de} durationInFrames={c.dur}>
            {c.t === 'stock' && <AbsoluteFill><Plano src={c.src} de={0} dur={c.dur} grade={c.grade || 'ouro'} escuro={0.3} /><Textos {...c} /><Pelicula /></AbsoluteFill>}
            {c.t === 'foto' && <AbsoluteFill><FotoKB src={c.src} dur={c.dur} pos={c.pos} /><Feixes forca={0.35} /><Textos {...c} /><Pelicula /></AbsoluteFill>}
            {c.t === 'grande' && <Grande {...c} />}
            {c.t === 'grelha' && <Grelha {...c} />}
            {c.t === 'cta' && <Cta />}
          </Sequence>
        )
      })}
      <div style={{ position: 'absolute', top: 40, left: 0, right: 0, textAlign: 'center', fontFamily: fontTexto, fontWeight: 700, letterSpacing: 6, fontSize: 20, color: ouro(0.85) }}>MORETHANMONEY EXPERIENCE · 27.02</div>
    </AbsoluteFill>
  )
}

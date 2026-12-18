// MoreThanMoney Experience · 27/02/2027 — vídeo de apresentação do evento (youtube 16:9 e reel 9:16).
// Render: bash video/cinematico/render.sh EventoExperience morethanmoney --voz=som/eventoexperience/narracao/pt
//         bash video/cinematico/render.sh EventoExperienceReel morethanmoney --formato=reel --voz=…
import React from 'react'
import { AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Pelicula, Plano, Titulo, Etiqueta, clamp, fontTexto, fontTitulo, rng } from '../../motor/util'
import { FONTES_CSS, OURO, OURO_CLARO, FUNDO, ouro } from '../../motor/marca'
import { CENAS } from './tempo'

const useV = () => { const { width, height } = useVideoConfig(); return { v: height > width, w: width, h: height, k: Math.min(width, height) / 1080 } }

/** Feixes de luz de palco (só nas bordas, sem clarão em ecrã inteiro). */
export const Feixes: React.FC<{ forca?: number }> = ({ forca = 1 }) => {
  const f = useCurrentFrame()
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'screen' }}>
      {[-1, 1].map((lado) => [0, 1, 2].map((i) => {
        const ang = lado * (18 + i * 9 + 6 * Math.sin(f * 0.02 + i * 2 + lado))
        return <div key={`${lado}${i}`} style={{ position: 'absolute', top: -200, left: lado < 0 ? '8%' : undefined, right: lado > 0 ? '8%' : undefined, width: 220, height: '170%', transformOrigin: 'top center', transform: `rotate(${ang}deg)`, background: `linear-gradient(180deg, ${ouro(0.38 * forca)}, ${ouro(0.08 * forca)} 55%, transparent 80%)`, filter: 'blur(28px)' }} />
      }))}
    </AbsoluteFill>
  )
}

/** Partículas douradas a subir (pó de palco). */
export const Po: React.FC<{ n?: number }> = ({ n = 60 }) => {
  const f = useCurrentFrame(); const { w, h } = useV(); const r = rng(7)
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {Array.from({ length: n }).map((_, i) => {
        const x = r() * w, sp = 0.4 + r() * 1.4, s = 2 + r() * 5, y = (h + 40) - ((f * sp + r() * h) % (h + 80))
        return <div key={i} style={{ position: 'absolute', left: x + 20 * Math.sin(f * 0.03 + i), top: y, width: s, height: s, borderRadius: s, background: OURO_CLARO, opacity: 0.25 + 0.5 * r(), boxShadow: `0 0 ${s * 3}px ${OURO}` }} />
      })}
    </AbsoluteFill>
  )
}

// ---------- Cenas ----------
const Abertura: React.FC = () => {
  const { v, k } = useV()
  return (
    <AbsoluteFill>
      <Plano src="noite_cansado_1" de={0} dur={CENAS.abertura.dur + 10} grade="noite" zoom={[1.08, 1.2]} escuro={0.25} />
      <Titulo texto="Trabalhar mais" de={14} ate={90} size={(v ? 150 : 150) * k} y={-60 * k} />
      <Titulo texto="não é a saída." de={40} ate={170} size={(v ? 150 : 150) * k} y={90 * k} destaque={['saída']} />
    </AbsoluteFill>
  )
}

const Regras: React.FC = () => {
  const { k } = useV()
  return (
    <AbsoluteFill>
      <Plano src="stress_papel_1" de={0} dur={100} grade="frio" escuro={0.3} />
      <Plano src="negocio_tecnologia_1" de={90} dur={CENAS.regras.dur - 80} grade="ouro" escuro={0.35} />
      <Titulo texto="O dinheiro tem regras." de={10} ate={95} size={140 * k} destaque={['regras']} />
      <Titulo texto="Quem as conhece joga outro jogo." de={105} ate={185} size={110 * k} destaque={['outro', 'jogo']} />
    </AbsoluteFill>
  )
}

const Juntos: React.FC = () => {
  const { k } = useV()
  return (
    <AbsoluteFill>
      <Plano src="equipa_formacao_1" de={0} dur={CENAS.juntos.dur + 10} grade="ouro" escuro={0.35} zoom={[1.12, 1.02]} />
      <Etiqueta style={{ position: 'absolute', top: '30%', width: '100%', textAlign: 'center', fontSize: 26 * k }}>Pela primeira vez</Etiqueta>
      <Titulo texto="Todos na mesma sala." de={18} ate={165} size={140 * k} destaque={['mesma', 'sala']} />
    </AbsoluteFill>
  )
}

const Revelacao: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const { v, k } = useV()
  const z = interpolate(f, [0, CENAS.revelacao.dur], [1.18, 1.04])
  const foto = interpolate(f, [0, 20], [0, 1], clamp)
  const t1 = spring({ frame: f - 40, fps, config: { damping: 14, stiffness: 120 } })
  const t2 = spring({ frame: f - 70, fps, config: { damping: 12, stiffness: 110 } })
  const brilho = interpolate(f, [80, 160], [-30, 130], clamp)
  return (
    <AbsoluteFill style={{ background: '#050506' }}>
      <AbsoluteFill style={{ opacity: foto, overflow: 'hidden' }}>
        <Img src={staticFile('evento/palco.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: v ? '38% 50%' : '50% 40%', transform: `scale(${z})`, filter: 'saturate(1.1) contrast(1.12) brightness(.8) sepia(.18)' }} />
        <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(5,5,6,.2), rgba(5,5,6,.35) 50%, rgba(5,5,6,.95))` }} />
      </AbsoluteFill>
      <Feixes forca={foto} />
      <Po n={50} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: v ? '16%' : '9%', textAlign: 'center' }}>
        <Etiqueta style={{ fontSize: 26 * k, opacity: t1, transform: `translateY(${(1 - t1) * 20}px)` }}>O primeiro evento ao vivo</Etiqueta>
        <div style={{ fontFamily: fontTitulo, textTransform: 'uppercase', fontSize: (v ? 120 : 150) * k, lineHeight: 0.95, marginTop: 14 * k, opacity: t1, transform: `scale(${0.92 + 0.08 * t1})`, backgroundImage: `linear-gradient(100deg, #fff ${brilho - 20}%, ${OURO_CLARO} ${brilho}%, #fff ${brilho + 20}%)`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', filter: `drop-shadow(0 10px 40px rgba(0,0,0,.7))` }}>
          MoreThanMoney{v ? <br /> : ' '}Experience
        </div>
        <div style={{ display: 'inline-flex', gap: 22 * k, alignItems: 'center', marginTop: 26 * k, opacity: t2, transform: `translateY(${(1 - t2) * 30}px)`, fontFamily: fontTitulo, fontSize: 70 * k, color: OURO_CLARO, letterSpacing: 4 }}>
          <span>27</span><span style={{ width: 2, height: 60 * k, background: ouro(0.6) }} /><span>FEV</span><span style={{ width: 2, height: 60 * k, background: ouro(0.6) }} /><span>2027</span>
        </div>
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

const PILARES = [
  { t: 'Educação financeira', s: 'As regras do dinheiro, sem rodeios', i: '◆' },
  { t: 'Trading consciente', s: 'Gestão de risco antes de tudo', i: '▲' },
  { t: 'Inteligência artificial', s: 'Ferramentas que trabalham por ti', i: '●' },
  { t: 'Networking', s: 'Pessoas que querem mais do que dinheiro', i: '✦' },
]
const Pilares: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const { v, k, h } = useV()
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 20%, #1a140a, ${FUNDO} 70%)` }}>
      <Po n={30} />
      <Etiqueta style={{ position: 'absolute', top: v ? '12%' : '9%', width: '100%', textAlign: 'center', fontSize: 26 * k }}>O que vais viver</Etiqueta>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: v ? 'column' : 'row', gap: 26 * k, alignItems: 'center', justifyContent: 'center', padding: v ? (h < 1600 ? '90px 70px 0' : '0 70px') : '0 80px' }}>
        {PILARES.map((p, i) => {
          const s = spring({ frame: f - 10 - i * 14, fps, config: { damping: 15, stiffness: 120 } })
          const flut = Math.sin((f + i * 20) * 0.05) * 6
          return (
            <div key={i} style={{ width: v ? '100%' : 400, height: v ? (h < 1600 ? 215 : 260) : 440, borderRadius: 28, padding: 34, boxSizing: 'border-box', background: 'linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.02))', border: `1px solid ${ouro(0.35)}`, boxShadow: `0 30px 80px rgba(0,0,0,.6), inset 0 1px 0 ${ouro(0.3)}`, opacity: s, transform: `perspective(1200px) translateY(${(1 - s) * 120 + flut}px) rotateX(${(1 - s) * 35}deg)`, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
              <div style={{ fontSize: 64, color: OURO, marginBottom: 'auto' }}>{p.i}</div>
              <div style={{ fontFamily: fontTitulo, textTransform: 'uppercase', fontSize: 54, color: '#fff', lineHeight: 1 }}>{p.t}</div>
              <div style={{ fontFamily: fontTexto, fontSize: 26, color: '#b8b0a0', marginTop: 12 }}>{p.s}</div>
            </div>
          )
        })}
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

const BILHETES: { n: string; p: string; antes?: string; d: string[]; top: boolean }[] = [
  { n: 'General Admission', p: '17,50 €', d: ['Acesso ao evento'], top: false },
  { n: 'VIP', p: '37,50 €', d: ['Acesso ao evento', 'Goodie bag MTM'], top: false },
  { n: 'Exclusive', p: '37,50 €', antes: '60 €', d: ['Coffee break + goodie bag', 'Livro impresso', '7 dias de imersão com um educador'], top: true },
]
const GOODIES = ['Saco MTM', 'Bloco de notas', 'Porta-chaves 3D', 'T-shirt MTM', 'Livro «Destruí Tudo»']
const Bilhetes: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const { v, k } = useV()
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 60%, #1c160a, ${FUNDO} 70%)` }}>
      <Feixes forca={0.5} />
      <Etiqueta style={{ position: 'absolute', top: v ? '7%' : '7%', width: '100%', textAlign: 'center', fontSize: 26 * k }}>Bilhetes</Etiqueta>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: v ? 'column' : 'row', gap: (v ? 22 : 30) * k, alignItems: 'center', justifyContent: 'center', padding: v ? '120px 80px 330px' : '0 90px 120px' }}>
        {BILHETES.map((b, i) => {
          const s = spring({ frame: f - 8 - i * 12, fps, config: { damping: 14, stiffness: 120 } })
          const realce = b.top ? 1 + 0.03 * Math.sin(f * 0.15) : 1
          return (
            <div key={i} style={{ position: 'relative', width: v ? '100%' : 470, minHeight: v ? 0 : 460, borderRadius: 26, padding: v ? '26px 34px' : 38, boxSizing: 'border-box', background: b.top ? `linear-gradient(160deg, ${ouro(0.3)}, rgba(20,16,8,.9))` : 'linear-gradient(160deg, rgba(255,255,255,.06), rgba(255,255,255,.02))', border: `${b.top ? 2 : 1}px solid ${ouro(b.top ? 0.9 : 0.3)}`, boxShadow: b.top ? `0 0 60px ${ouro(0.35)}` : '0 30px 70px rgba(0,0,0,.6)', opacity: s, transform: `translateY(${(1 - s) * 140}px) scale(${(0.9 + 0.1 * s) * realce})` }}>
              {b.top && <div style={{ position: 'absolute', top: -18, left: 30, padding: '6px 16px', borderRadius: 30, background: `linear-gradient(180deg, ${OURO_CLARO}, ${OURO})`, color: '#111', fontFamily: fontTexto, fontWeight: 800, fontSize: 20, letterSpacing: 2 }}>EARLY BIRD</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 20 }}>
                <div style={{ fontFamily: fontTitulo, textTransform: 'uppercase', fontSize: v ? 46 : 50, color: '#fff' }}>{b.n}</div>
                {v && <div style={{ fontFamily: fontTitulo, fontSize: 56, color: OURO_CLARO, whiteSpace: 'nowrap' }}>{b.antes && <span style={{ fontSize: 34, color: '#8a8170', textDecoration: 'line-through', marginRight: 12 }}>{b.antes}</span>}{b.p}</div>}
              </div>
              {!v && <div style={{ fontFamily: fontTitulo, fontSize: 96, color: OURO_CLARO, margin: '10px 0 18px' }}>{b.antes && <span style={{ fontSize: 48, color: '#8a8170', textDecoration: 'line-through', marginRight: 16 }}>{b.antes}</span>}{b.p}</div>}
              {b.d.map((x) => <div key={x} style={{ fontFamily: fontTexto, fontSize: v ? 24 : 26, color: '#d8d0c0', marginTop: 8 }}>✓ {x}</div>)}
            </div>
          )
        })}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: v ? '6%' : '6%', display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center', padding: '0 60px' }}>
        {GOODIES.map((g, i) => {
          const s = spring({ frame: f - 110 - i * 8, fps, config: { damping: 12 } })
          return <div key={g} style={{ padding: '12px 22px', borderRadius: 40, border: `1px solid ${ouro(0.5)}`, background: 'rgba(0,0,0,.55)', color: OURO_CLARO, fontFamily: fontTexto, fontWeight: 600, fontSize: 24, opacity: s, transform: `scale(${0.6 + 0.4 * s})` }}>{g}</div>
        })}
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

const Lugares: React.FC = () => {
  const f = useCurrentFrame(); const { k, v } = useV()
  const n = Math.round(interpolate(f, [6, 60], [0, 200], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) }))
  const barra = interpolate(f, [70, 150], [0, 1], clamp)
  return (
    <AbsoluteFill style={{ background: '#050506', alignItems: 'center', justifyContent: 'center' }}>
      <Plano src="liberdade_1" de={0} dur={CENAS.lugares.dur + 10} grade="ouro" escuro={0.6} />
      <div style={{ position: 'relative', textAlign: 'center' }}>
        <div style={{ fontFamily: fontTitulo, fontSize: (v ? 300 : 320) * k, lineHeight: 0.9, color: '#fff', textShadow: `0 0 80px ${ouro(0.5)}` }}>{n}</div>
        <Etiqueta style={{ fontSize: 34 * k, letterSpacing: 10 }}>lugares · nem mais um</Etiqueta>
        <div style={{ margin: `${50 * k}px auto 0`, width: (v ? 760 : 900) * k, padding: 4, borderRadius: 30, border: `1px solid ${ouro(0.5)}` }}>
          <div style={{ height: 26 * k, borderRadius: 26, width: `${barra * 100}%`, background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})`, boxShadow: `0 0 30px ${ouro(0.6)}` }} />
        </div>
        <div style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 34 * k, color: '#fff', marginTop: 22 * k, opacity: barra }}>Early bird Exclusive · só 15 dias</div>
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

export const Cta: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const { v, k } = useV()
  const a = spring({ frame: f - 4, fps, config: { damping: 12, stiffness: 90 } })
  const b = spring({ frame: f - 26, fps, config: { damping: 14 } })
  const sai = interpolate(f, [CENAS.cta.dur - 20, CENAS.cta.dur], [1, 0], clamp)
  const qr = (v ? 380 : 340) * k
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 35%, #1c160a, #050506 65%)`, opacity: sai, alignItems: 'center', justifyContent: 'center' }}>
      <Po n={40} />
      <div style={{ display: 'flex', flexDirection: v ? 'column' : 'row', alignItems: 'center', gap: 70 * k }}>
        <div style={{ textAlign: v ? 'center' : 'left', opacity: a, transform: `translateY(${(1 - a) * 30}px)` }}>
          <Img src={staticFile('logo-mtm-transparent.png')} style={{ width: 300 * k, filter: `drop-shadow(0 0 30px ${ouro(0.5)})` }} />
          <div style={{ fontFamily: fontTitulo, textTransform: 'uppercase', fontSize: 100 * k, color: '#fff', lineHeight: 0.95, marginTop: 10 }}>Garante<br />o teu lugar</div>
          <div style={{ display: 'inline-block', marginTop: 28 * k, padding: `${18 * k}px ${38 * k}px`, borderRadius: 18, background: `linear-gradient(180deg, ${OURO_CLARO}, ${OURO})`, color: '#111', fontFamily: fontTexto, fontWeight: 800, fontSize: 40 * k, boxShadow: `0 0 ${40 + 20 * Math.sin(f * 0.2)}px ${ouro(0.55)}` }}>morethanmoney.pt/eventos</div>
          <div style={{ fontFamily: fontTexto, fontSize: 26 * k, color: '#b8b0a0', marginTop: 20 * k }}>27 fev 2027 · Local a anunciar · 200 lugares</div>
        </div>
        <div style={{ opacity: b, transform: `scale(${0.8 + 0.2 * b}) rotate(${(1 - b) * -6}deg)`, padding: 18 * k, borderRadius: 30, background: OURO_CLARO, boxShadow: `0 30px 90px rgba(0,0,0,.7), 0 0 60px ${ouro(0.4)}` }}>
          <Img src={staticFile('evento/qr-eventos.png')} style={{ width: qr, height: qr, display: 'block', borderRadius: 12 }} />
          <div style={{ textAlign: 'center', fontFamily: fontTexto, fontWeight: 800, fontSize: 22 * k, color: '#111', letterSpacing: 3, marginTop: 8 }}>APONTA A CÂMARA</div>
        </div>
      </div>
      <div style={{ position: 'absolute', bottom: 26 * k, width: '100%', textAlign: 'center', fontFamily: fontTexto, fontSize: 18 * k, color: '#6d6759' }}>Conteúdo educativo, não é consultoria financeira. Resultados não garantidos.</div>
      <Pelicula />
    </AbsoluteFill>
  )
}

export const Video: React.FC = () => (
  <AbsoluteFill style={{ background: FUNDO }}>
    <style>{FONTES_CSS}</style>
    <Sequence {...s('abertura')}><Abertura /></Sequence>
    <Sequence {...s('regras')}><Regras /></Sequence>
    <Sequence {...s('juntos')}><Juntos /></Sequence>
    <Sequence {...s('revelacao')}><Revelacao /></Sequence>
    <Sequence {...s('pilares')}><Pilares /></Sequence>
    <Sequence {...s('bilhetes')}><Bilhetes /></Sequence>
    <Sequence {...s('lugares')}><Lugares /></Sequence>
    <Sequence {...s('cta')}><Cta /></Sequence>
    <Pelicula />
  </AbsoluteFill>
)
function s(k: keyof typeof CENAS) { return { from: CENAS[k].de, durationInFrames: CENAS[k].dur } }

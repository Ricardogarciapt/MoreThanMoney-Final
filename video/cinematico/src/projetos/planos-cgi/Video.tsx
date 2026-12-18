// Anúncio dos novos planos (17/12/2026) — só CGI e elementos animados, sem avatar nem fotos.
// Narração: voz do Ricardo (Fish), por frase; os tempos vêm de legendas.json (segundos).
// Render: bash video/cinematico/projetos-planos.sh [youtube|reel]
import React, { useMemo } from 'react'
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import { clamp, ease, fontTexto, fontTitulo, rng, Pelicula, Clarao } from '../../motor/util'
import { OURO, OURO_CLARO, LOGO } from '../../motor/marca'
import LEG_PT from './legendas.json'
import LEG_FR from './legendas-fr.json'
import LEG_EN from './legendas-en.json'
import { LINGUA, tr } from './i18n'
const LEG = LINGUA === 'fr' ? LEG_FR : LINGUA === 'en' ? LEG_EN : LEG_PT

export const DURACAO = 65 // s
const FONTES = `@font-face{font-family:'Anton';src:url('${staticFile('fontes/Anton.ttf')}') format('truetype');}`
const S = (s: number) => Math.round(s * 30)

/** 0→1 a entrar em [de, de+8f], 1→0 a sair em [ate, ate+8f]. */
const jan = (f: number, de: number, ate: number, d = 8) =>
  Math.min(interpolate(f, [S(de), S(de) + d], [0, 1], clamp), interpolate(f, [S(ate), S(ate) + d], [1, 0], clamp))
const mola = (f: number, fps: number, de: number, damping = 13) => spring({ frame: f - S(de), fps, config: { damping, stiffness: 150 } })

// ── Fundo 3D ──────────────────────────────────────────────────────────────────
const Particulas: React.FC<{ f: number }> = ({ f }) => {
  const pos = useMemo(() => {
    const r = rng(11); const n = 900; const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { a[i * 3] = (r() - 0.5) * 34; a[i * 3 + 1] = (r() - 0.5) * 22; a[i * 3 + 2] = -r() * 24 + 2 }
    return a
  }, [])
  return (
    <points rotation={[0, f * 0.0015, 0]} position={[0, Math.sin(f / 90) * 0.3, 0]}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
      <pointsMaterial size={0.045} color={OURO_CLARO} transparent opacity={0.65} />
    </points>
  )
}

const Aneis: React.FC<{ f: number; vertical: boolean }> = ({ f, vertical }) => {
  // 0–3 s: três anéis afastados juntam-se num só ("um só plano"); depois giram atrás de tudo.
  const junta = interpolate(f, [S(0.3), S(3.2)], [1, 0], { ...clamp, easing: ease })
  const founder = jan(f, 47.2, 53.3, 14)
  const escala = 1 - founder * (vertical ? 0.1 : 0.3)
  const recua = interpolate(f, [S(3.3), S(4.2)], [0, 1], { ...clamp, easing: ease }) * (1 - founder)
  const x = vertical ? 0 : founder * -2.7
  const y = vertical ? 2.2 * founder : 0
  return (
    <group position={[x, y, -2 - recua * 9]} scale={escala * (1 + recua * 0.6)}>
      {[0, 1, 2].map((i) => (
        <group key={i} position={[(i - 1) * 4.2 * junta, 0, 0]} rotation={[0.9 + i * 0.5 + f * 0.004 * (i + 1), f * 0.006 * (i % 2 ? -1 : 1), i * 0.7]}>
          <mesh>
            <torusGeometry args={[2.3 - i * 0.28, 0.06 - i * 0.012, 32, 160]} />
            <meshStandardMaterial color={OURO} metalness={0.95} roughness={0.22} emissive={OURO} emissiveIntensity={(0.35 + founder * 0.4) * (1 - recua * 0.75)} transparent opacity={1 - recua * 0.55} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

const Moeda: React.FC<{ f: number; vertical: boolean }> = ({ f, vertical }) => {
  // Moeda de ouro do MTM Founder (47,3 s → 53,3 s): entra a rodar e fica de frente.
  const o = jan(f, 47.25, 53.2, 10)
  if (o <= 0) return null
  const e = interpolate(f, [S(47.25), S(48.4)], [0, 1], { ...clamp, easing: ease })
  const rodar = (1 - e) * Math.PI * 4 + Math.sin(f / 25) * 0.12
  return (
    <group position={[vertical ? 0 : -2.7, vertical ? 2.2 : 0, 0.5]} scale={(0.2 + 0.8 * e * o) * (vertical ? 0.85 : 0.72)} rotation={[Math.PI / 2, 0, 0]}>
      <group rotation={[0, 0, rodar]}>
        <mesh rotation={[0, 0, 0]}>
          <cylinderGeometry args={[1.55, 1.55, 0.22, 96]} />
          <meshStandardMaterial color={OURO} metalness={1} roughness={0.18} emissive={OURO} emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[0, 0.115, 0]}>
          <torusGeometry args={[1.38, 0.05, 16, 96]} />
          <meshStandardMaterial color={OURO_CLARO} metalness={1} roughness={0.15} emissive={OURO_CLARO} emissiveIntensity={0.6} />
        </mesh>
      </group>
    </group>
  )
}

const Fundo3D: React.FC = () => {
  const f = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const vertical = height > width
  const camZ = interpolate(f, [0, S(3.3), S(65)], [11, 8, 7.2], { ...clamp, easing: ease })
  return (
    <ThreeCanvas width={width} height={height} camera={{ position: [0, 0, camZ], fov: vertical ? 62 : 42 }} gl={{ antialias: true }}>
      <color attach="background" args={['#050507']} />
      <ambientLight intensity={0.25} />
      <pointLight position={[5, 4, 6]} intensity={140} color={OURO_CLARO} />
      <pointLight position={[-6, -3, 4]} intensity={70} color="#ffffff" />
      <pointLight position={[0, 0, -4]} intensity={50} color={OURO} />
      <Aneis f={f} vertical={vertical} />
      <Particulas f={f} />
      <EffectComposer><Bloom intensity={1.25} luminanceThreshold={0.25} luminanceSmoothing={0.3} mipmapBlur /></EffectComposer>
    </ThreeCanvas>
  )
}

// ── Peças HTML ────────────────────────────────────────────────────────────────
const ouroTxt: React.CSSProperties = { backgroundImage: `linear-gradient(180deg, ${OURO_CLARO}, ${OURO})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }

const Grande: React.FC<{ texto: string; de: number; ate: number; size: number; y?: number; ouro?: boolean; peso?: 'titulo' | 'texto' }> = ({ texto, de, ate, size, y = 0, ouro, peso = 'titulo' }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig()
  const o = jan(f, de, ate)
  if (o <= 0) return null
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: `translateY(calc(-50% + ${y}px))`, textAlign: 'center', opacity: o, filter: `blur(${(1 - o) * 10}px)` }}>
      {texto.split(' ').map((p, i) => {
        const s = mola(f, fps, de + i * 0.09)
        return <span key={i} style={{ display: 'inline-block', marginRight: '0.22em', fontFamily: peso === 'titulo' ? fontTitulo : fontTexto, fontWeight: peso === 'titulo' ? 400 : 700, fontSize: size, lineHeight: 1.04, textTransform: peso === 'titulo' ? 'uppercase' : 'none', color: '#fff', opacity: s, transform: `translateY(${(1 - s) * 60}px) rotateX(${(1 - s) * 70}deg)`, textShadow: '0 10px 50px rgba(0,0,0,.7)', ...(ouro ? ouroTxt : {}) }}>{p}</span>
      })}
    </div>
  )
}

const Etiq: React.FC<{ texto: string; de: number; ate: number; y: number; u: number }> = ({ texto, de, ate, y, u }) => {
  const f = useCurrentFrame(); const o = jan(f, de, ate)
  if (o <= 0) return null
  return <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: `translateY(${y}px)`, textAlign: 'center', opacity: o, fontFamily: fontTexto, fontWeight: 600, fontSize: 26 * u, letterSpacing: 8 * u, color: OURO_CLARO, textTransform: 'uppercase' }}>{texto}</div>
}

const Contador: React.FC<{ de: number; ate: number; para: number; u: number; y: number }> = ({ de, ate, para, u, y }) => {
  const f = useCurrentFrame()
  const o = jan(f, de, ate)
  if (o <= 0) return null
  const v = Math.round(interpolate(f, [S(de), S(de + 1.1)], [0, para], { ...clamp, easing: ease }))
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', transform: `translateY(calc(-50% + ${y}px)) scale(${0.85 + 0.15 * o})`, textAlign: 'center', opacity: o }}>
      <span style={{ fontFamily: fontTitulo, fontSize: 300 * u, lineHeight: 1, ...ouroTxt }}>{v} €</span>
      <span style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 64 * u, color: '#fff', marginLeft: 16 * u }}>{tr('/mês')}</span>
    </div>
  )
}

/** 35 € riscado que treme e cai. */
const Riscado: React.FC<{ u: number }> = ({ u }) => {
  const f = useCurrentFrame()
  const o = jan(f, 3.65, 5.4, 10)
  if (o <= 0) return null
  const risco = interpolate(f, [S(4.6), S(5.0)], [0, 1], { ...clamp, easing: ease })
  const cai = interpolate(f, [S(5.1), S(5.6)], [0, 1], { ...clamp, easing: (x) => x * x })
  const treme = f > S(4.9) && f < S(5.2) ? Math.sin(f * 3) * 8 : 0
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: o, transform: `translate(${treme}px, ${cai * 500}px) rotate(${cai * 18}deg)` }}>
      <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 30 * u, letterSpacing: 8 * u, color: '#aaa', textTransform: 'uppercase', marginBottom: 10 * u }}>{tr('O pack de')}</div>
      <div style={{ position: 'relative', fontFamily: fontTitulo, fontSize: 260 * u, color: '#d9d9d9' }}>
        35 €
        <div style={{ position: 'absolute', left: '-6%', top: '52%', height: 18 * u, width: `${112 * risco}%`, background: '#e0483a', borderRadius: 9 * u, transform: 'rotate(-8deg)', boxShadow: '0 0 30px rgba(224,72,58,.7)' }} />
      </div>
      <div style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 44 * u, color: '#e0483a', opacity: risco }}>{tr('termina')}</div>
    </div>
  )
}

// Ícones em traço (SVG), ouro.
const ICONES: Record<string, string> = {
  app: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm4 17h2',
  auto: 'M12 3v3m0 12v3m9-9h-3M6 12H3m14.5-6.5-2 2m-9 9-2 2m13 0-2-2m-9-9-2-2M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  aulas: 'M3 7l9-4 9 4-9 4-9-4zm4 2v5c0 2 2.5 3.5 5 3.5s5-1.5 5-3.5V9m4-2v6',
  charts: 'M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-3m4 3V6',
  scanner: 'M3 7V4h3m12 0h3v3m0 10v3h-3M6 20H3v-3M7 12h10',
  ugc: 'M15 10l5-3v10l-5-3zM3 6h12v12H3z',
  market: 'M4 7h16l-1.5 11a2 2 0 0 1-2 2H7.5a2 2 0 0 1-2-2L4 7zm4 0a4 4 0 0 1 8 0',
  ib: 'M12 2l3 6 6 1-4.5 4.5L18 20l-6-3-6 3 1.5-6.5L3 9l6-1z',
  comunidade: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5m0-5c3 0 8 1 8 5',
}
const Icone: React.FC<{ nome: string; px: number }> = ({ nome, px }) => (
  <svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke={OURO_CLARO} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d={ICONES[nome]} /></svg>
)

const OFERTAS = [
  { nome: 'MTM System', valor: tr('35 €/mês'), icone: 'app', de: 11.63, mes: 35, unico: 0 },
  { nome: 'MTM Auto', valor: tr('25 €/mês'), icone: 'auto', de: 12.86, mes: 25, unico: 0 },
  { nome: tr('Aulas e mentor IA'), valor: tr('incluído'), icone: 'aulas', de: 14.02, mes: 0, unico: 0 },
  { nome: 'MTM Charts', valor: tr('85 €/mês'), icone: 'charts', de: 18.73, mes: 85, unico: 0 },
  { nome: tr('Scanner ao Vivo'), valor: tr('35 €/mês'), icone: 'scanner', de: 21.88, mes: 35, unico: 0 },
  { nome: tr('Marca pessoal e UGC'), valor: tr('15 €/mês'), icone: 'ugc', de: 23.43, mes: 15, unico: 0 },
  { nome: 'Marketplace', valor: tr('até 80 %'), icone: 'market', de: 25.68, mes: 0, unico: 0 },
  { nome: tr('Liderança IB'), valor: '127 €', icone: 'ib', de: 29.69, mes: 0, unico: 127 },
  { nome: tr('Comunidade e cursos'), valor: '310 €', icone: 'comunidade', de: 30.73, mes: 0, unico: 310 },
]

const Grelha: React.FC<{ u: number; vertical: boolean }> = ({ u, vertical }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig()
  const o = jan(f, 11.4, 32.7, 10)
  if (o <= 0) return null
  const t = f / 30
  const ativo = OFERTAS.reduce((a, x, i) => (t >= x.de ? i : a), -1)
  const mes = OFERTAS.filter((x) => t >= x.de).reduce((a, x) => a + x.mes, 0)
  const unico = OFERTAS.filter((x) => t >= x.de).reduce((a, x) => a + x.unico, 0)
  const largura = vertical ? 960 : 1240
  const tile = (largura - 2 * 24) / 3
  return (
    <div style={{ position: 'absolute', left: vertical ? (1080 * u - largura) / 2 : (1920 * u - largura) / 2, top: vertical ? 300 * u : 110 * u, width: largura, opacity: o, perspective: 1600 }}>
      <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 24, letterSpacing: 7, color: OURO_CLARO, textTransform: 'uppercase', marginBottom: 18 }}>{tr('O Premium inclui')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(3, ${tile}px)`, gap: 24 }}>
        {OFERTAS.map((x, i) => {
          const s = mola(f, fps, x.de, 12)
          const brilho = i === ativo ? 1 : 0
          return (
            <div key={x.nome} style={{ height: vertical ? tile * 0.82 : tile * 0.5, borderRadius: 22, padding: 22, boxSizing: 'border-box', background: 'linear-gradient(160deg, rgba(30,26,18,.88), rgba(8,8,10,.92))', border: `2px solid ${brilho ? OURO_CLARO : 'rgba(210,166,60,.35)'}`, boxShadow: brilho ? `0 0 40px rgba(233,196,106,.45)` : '0 10px 30px rgba(0,0,0,.5)', opacity: s, transform: `translateY(${(1 - s) * 80}px) rotateY(${(1 - s) * -50}deg) scale(${0.9 + 0.1 * s + brilho * 0.04})`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <Icone nome={x.icone} px={58} />
              <div>
                <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 25, color: '#e8e8e8', lineHeight: 1.15 }}>{x.nome}</div>
                <div style={{ fontFamily: fontTitulo, fontSize: 46, marginTop: 6, ...ouroTxt }}>{x.valor}</div>
              </div>
            </div>
          )
        })}
      </div>
      <div style={{ marginTop: 26, display: 'flex', alignItems: 'baseline', gap: 18, fontFamily: fontTexto, color: '#cfcfcf', fontSize: 28, fontWeight: 600 }}>
        <span>{tr('Valor de referência:')}</span>
        <span style={{ fontFamily: fontTitulo, fontSize: 48, ...ouroTxt }}>{mes} €{tr('/mês')}{unico ? ` + ${unico} €` : ''}</span>
      </div>
    </div>
  )
}

/** Barras de custo do «porquê». */
const Custos: React.FC<{ u: number }> = ({ u }) => {
  const f = useCurrentFrame()
  const o = jan(f, 32.86, 41.4, 10)
  if (o <= 0) return null
  const barras = [[tr('Servidores'), 36.06, 0.75], [tr('IA'), 37.29, 0.95], [tr('Alojamento'), 37.7, 0.6]] as const
  const aula = jan(f, 38.68, 41.4)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: o, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 34 * u }}>
      <div style={{ fontFamily: fontTitulo, fontSize: 150 * u, ...ouroTxt }}>{tr('PORQUÊ?')}</div>
      <div style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 52 * u, color: '#fff', opacity: interpolate(f, [S(33.6), S(34)], [0, 1], clamp) }}>
        ≈ <span style={ouroTxt}>{tr('30 €/mês')}</span>{tr(' por cliente')}
      </div>
      <div style={{ display: 'flex', gap: 40 * u, alignItems: 'flex-end', height: 260 * u }}>
        {barras.map(([nome, de, h]) => {
          const k = interpolate(f, [S(de), S(de + 0.6)], [0, 1], { ...clamp, easing: ease })
          return (
            <div key={nome} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 * u }}>
              <div style={{ width: 120 * u, height: 220 * u * h * k, borderRadius: 14 * u, background: `linear-gradient(180deg, ${OURO_CLARO}, ${OURO})`, boxShadow: `0 0 ${30 * k}px rgba(233,196,106,.5)` }} />
              <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 28 * u, color: '#ddd', opacity: k }}>{nome}</div>
            </div>
          )
        })}
      </div>
      <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 32 * u, color: '#e8e8e8', opacity: aula, transform: `translateY(${(1 - aula) * 30}px)` }}>
        🎥 Aulas ao vivo: gravação · alojamento · educadores
      </div>
    </div>
  )
}

const Linha: React.FC<{ de: number; texto: React.ReactNode; u: number }> = ({ de, texto, u }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig(); const s = mola(f, fps, de)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18 * u, opacity: s, transform: `translateX(${(1 - s) * -60}px)`, fontFamily: fontTexto, fontWeight: 700, fontSize: 44 * u, color: '#fff' }}>
      <span style={{ width: 46 * u, height: 46 * u, borderRadius: '50%', border: `3px solid ${OURO_CLARO}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: OURO_CLARO, fontSize: 28 * u }}>✓</span>{texto}
    </div>
  )
}

/** Rota corretora → MTM Founder. */
const Founder: React.FC<{ u: number; vertical: boolean }> = ({ u, vertical }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig()
  const cond = jan(f, 41.61, 47.1, 10)
  const moeda = jan(f, 47.25, 53.3, 10)
  const selo = mola(f, fps, 48.65, 10)
  return (
    <>
      {cond > 0 && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 30 * u, opacity: cond }}>
          <div style={{ fontFamily: fontTitulo, fontSize: 140 * u, color: '#fff' }}>{tr('AGORA')}</div>
          <div style={{ display: 'flex', gap: 26 * u, opacity: interpolate(f, [S(43.2), S(43.6)], [0, 1], clamp) }}>
            {['PU Prime', 'TradeQuo'].map((c) => (
              <div key={c} style={{ padding: `${18 * u}px ${34 * u}px`, borderRadius: 18 * u, border: `2px solid ${OURO}`, background: 'rgba(10,10,12,.8)', fontFamily: fontTexto, fontWeight: 700, fontSize: 40 * u, color: '#fff' }}>{c}</div>
            ))}
          </div>
          <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 30 * u, letterSpacing: 6 * u, color: '#bbb', textTransform: 'uppercase', opacity: interpolate(f, [S(43.2), S(43.6)], [0, 1], clamp) }}>{tr('corretoras parceiras')}</div>
          <div style={{ fontFamily: fontTexto, fontWeight: 800, fontSize: 64 * u, color: '#fff', opacity: interpolate(f, [S(45.1), S(45.5)], [0, 1], clamp), transform: `scale(${interpolate(f, [S(45.1), S(45.5)], [1.3, 1], clamp)})` }}>
              ≥ <span style={ouroTxt}>350 €</span>{tr(' na conta, ')}<span style={ouroTxt}>{tr('sempre')}</span>
          </div>
        </div>
      )}
      {moeda > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: moeda }}>
          {(() => {
            const e = interpolate(f, [S(47.25), S(48.4)], [0, 1], { ...clamp, easing: ease })
            const rot = (1 - e) * 720 + Math.sin(f / 25) * 8
            const D = (vertical ? 520 : 470) * u
            return (
              <div style={{ position: 'absolute', left: vertical ? '50%' : '27%', top: vertical ? '30%' : '50%', width: D, height: D, transform: `translate(-50%, -50%) perspective(1400px) rotateY(${rot}deg) scale(${0.3 + 0.7 * e})`, borderRadius: '50%', background: `radial-gradient(circle at 35% 30%, #fff3c4 0%, ${OURO_CLARO} 18%, ${OURO} 55%, #7a5a14 100%)`, boxShadow: `0 0 90px rgba(233,196,106,.55), inset 0 0 0 ${14 * u}px rgba(255,236,170,.35), inset 0 0 40px rgba(60,40,0,.6)`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ fontFamily: fontTexto, fontWeight: 800, fontSize: 34 * u, color: '#2a1d05' }}>{tr('pagas só')}</div>
                <div style={{ fontFamily: fontTitulo, fontSize: 200 * u, color: '#2a1d05', lineHeight: 1, textShadow: '0 2px 0 rgba(255,240,190,.6)' }}>35 €</div>
                <div style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 30 * u, color: '#2a1d05' }}>{tr('por mês')}</div>
              </div>
            )
          })()}
          <div style={{ position: 'absolute', left: vertical ? 0 : '50%', right: vertical ? 0 : '4%', top: vertical ? '50%' : '50%', transform: vertical ? undefined : 'translateY(-60%)', display: 'flex', flexDirection: 'column', alignItems: vertical ? 'center' : 'flex-start', gap: 30 * u }}>
            <div style={{ padding: `${14 * u}px ${44 * u}px`, borderRadius: 999, background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO}, ${OURO})`, fontFamily: fontTitulo, fontSize: 84 * u, color: '#140f05', letterSpacing: 2, opacity: selo, transform: `scale(${0.6 + 0.4 * selo})`, boxShadow: '0 0 60px rgba(233,196,106,.55)' }}>MTM FOUNDER</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 * u }}>
              <Linha de={50.1} u={u} texto={tr('Acesso a tudo')} />
              <Linha de={51.71} u={u} texto={<>+ <span style={ouroTxt}>{tr('Mentoria VIP')}</span></>} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** Medidor do bónus de depósito da corretora. */
const Bonus: React.FC<{ u: number }> = ({ u }) => {
  const f = useCurrentFrame()
  const o = jan(f, 53.44, 57.4, 10)
  if (o <= 0) return null
  const k = interpolate(f, [S(55.57), S(56.6)], [0, 1], { ...clamp, easing: ease })
  const R = 230 * u; const C = Math.PI * R
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: o }}>
      <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 30 * u, letterSpacing: 8 * u, color: OURO_CLARO, textTransform: 'uppercase', marginBottom: 20 * u }}>{tr('E ainda o bónus da corretora')}</div>
      <svg width={R * 2 + 60 * u} height={R + 60 * u} viewBox={`${-R - 30 * u} ${-R - 30 * u} ${R * 2 + 60 * u} ${R + 60 * u}`}>
        <path d={`M ${-R} 0 A ${R} ${R} 0 0 1 ${R} 0`} stroke="rgba(255,255,255,.12)" strokeWidth={34 * u} fill="none" strokeLinecap="round" />
        <path d={`M ${-R} 0 A ${R} ${R} 0 0 1 ${R} 0`} stroke={OURO_CLARO} strokeWidth={34 * u} fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - k)} style={{ filter: 'drop-shadow(0 0 18px rgba(233,196,106,.7))' }} />
      </svg>
      <div style={{ marginTop: 10 * u, fontFamily: fontTitulo, fontSize: 150 * u, lineHeight: 1, ...ouroTxt }}>+{Math.round(100 + 50 * k)} %</div>
      <div style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 40 * u, color: '#fff' }}>{tr('de 100 a 150 % no depósito')}</div>
    </div>
  )
}

const Mantem: React.FC<{ u: number }> = ({ u }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig()
  const o = jan(f, 57.58, 60.0, 8)
  if (o <= 0) return null
  const s = mola(f, fps, 57.7, 10)
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 30 * u, opacity: o }}>
      <svg width={190 * u} height={210 * u} viewBox="0 0 24 26" style={{ transform: `scale(${s})`, filter: 'drop-shadow(0 0 25px rgba(233,196,106,.6))' }}>
        <path d="M12 1l10 4v7c0 6.5-4.3 11.3-10 13C6.3 23.3 2 18.5 2 12V5z" fill="rgba(210,166,60,.15)" stroke={OURO_CLARO} strokeWidth={1.4} />
        <path d="M7 13l3.5 3.5L17 9.5" fill="none" stroke={OURO_CLARO} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={20} strokeDashoffset={20 * (1 - s)} />
      </svg>
      <div style={{ fontFamily: fontTexto, fontWeight: 800, fontSize: 60 * u, color: '#fff', textAlign: 'center' }}>{tr('Packs ativos')}<br /><span style={ouroTxt}>{tr('mantêm as condições')}</span></div>
    </div>
  )
}

const Cta: React.FC<{ u: number }> = ({ u }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig()
  const o = jan(f, 60.13, 99, 10)
  if (o <= 0) return null
  const b = mola(f, fps, 60.77, 9)
  const pulso = 1 + 0.03 * Math.sin(f / 5)
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 34 * u, opacity: o }}>
      <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 32 * u, letterSpacing: 8 * u, color: OURO_CLARO, textTransform: 'uppercase' }}>{tr('A partir de janeiro')}</div>
      <div style={{ fontFamily: fontTitulo, fontSize: (LINGUA === 'pt' ? 200 : 150) * u, color: '#fff', lineHeight: 1 }}>{tr('ATIVA')} <span style={ouroTxt}>{tr('JÁ')}</span></div>
      <div style={{ padding: `${24 * u}px ${56 * u}px`, borderRadius: 999, background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})`, fontFamily: fontTexto, fontWeight: 800, fontSize: 46 * u, color: '#140f05', opacity: b, transform: `scale(${(0.7 + 0.3 * b) * pulso})`, boxShadow: '0 0 60px rgba(233,196,106,.5)' }}>{tr('Fala comigo no WhatsApp →')}</div>
      <div style={{ fontFamily: fontTexto, fontWeight: 700, fontSize: 38 * u, color: '#ddd', opacity: b }}>morethanmoney.pt</div>
    </div>
  )
}

/** Legendas em baixo, palavra a palavra a acender. */
const Legendas: React.FC<{ u: number; vertical: boolean }> = ({ u, vertical }) => {
  const f = useCurrentFrame(); const t = f / 30
  const seg = (LEG as [number, number, string][]).find(([a, b]) => t >= a - 0.05 && t <= b + 0.25)
  if (!seg) return null
  const [a, b, tx] = seg
  const pal = tx.split(' ')
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: (vertical ? 250 : 92) * u, textAlign: 'center' }}>
      <span style={{ display: 'inline-block', padding: `${10 * u}px ${26 * u}px`, borderRadius: 14 * u, background: 'rgba(0,0,0,.55)', fontFamily: fontTexto, fontWeight: 800, fontSize: (vertical ? 50 : 44) * u, color: '#fff' }}>
        {pal.map((p, i) => {
          const aceso = t >= a + ((b - a) * i) / pal.length
          return <span key={i} style={{ marginRight: '0.25em', color: aceso ? '#fff' : 'rgba(255,255,255,.45)', ...(aceso && /€|%|MTM|Founder|Premium|VIP/.test(p) ? ouroTxt : {}) }}>{p}</span>
        })}
      </span>
    </div>
  )
}

export const Video: React.FC = () => {
  const { width, height } = useVideoConfig()
  const vertical = height > width
  const u = Math.min(width, height) / 1080
  const f = useCurrentFrame()
  return (
    <AbsoluteFill style={{ background: '#050507', overflow: 'hidden' }}>
      <style>{FONTES}</style>
      <Fundo3D />
      <AbsoluteFill style={{ transform: vertical ? undefined : undefined }}>
        {/* 0–3,4 s · um só plano */}
        <Etiq texto={tr('A partir de janeiro')} de={0.2} ate={3.4} y={-170 * u} u={u} />
        <Grande texto={tr('Um só plano.')} de={1.3} ate={3.4} size={vertical ? 170 * u : 190 * u} ouro />
        {/* 3,6–8,3 s · 35 € sai, Premium 65 € */}
        <Riscado u={u} />
        <Etiq texto={tr('Fica o Premium')} de={5.55} ate={8.25} y={-230 * u} u={u} />
        <Contador de={6.6} ate={8.25} para={65} u={u} y={0} />
        {/* 8,4–11,4 s */}
        <Grande texto={tr('Não é cobrar mais.')} de={8.37} ate={9.6} size={110 * u} peso="texto" />
        <Grande texto={tr('É juntar tudo num só sítio.')} de={9.66} ate={11.4} size={(vertical ? 92 : 100) * u} peso="texto" ouro />
        {/* 11,6–32,8 s · o que o Premium inclui */}
        <Grelha u={u} vertical={vertical} />
        {/* 32,9–41,4 s · porquê */}
        <Custos u={u} />
        {/* 41,6–53,3 s · MTM Founder */}
        <Founder u={u} vertical={vertical} />
        <Bonus u={u} />
        <Mantem u={u} />
        <Cta u={u} />
      </AbsoluteFill>
      <Clarao em={S(3.5)} dur={10} />
      <Clarao em={S(47.25)} dur={12} />
      <Clarao em={S(60.1)} dur={10} />
      <Legendas u={u} vertical={vertical} />
      {LOGO && <Img src={staticFile(LOGO)} style={{ position: 'absolute', top: 40 * u, left: vertical ? '50%' : 50 * u, transform: vertical ? 'translateX(-50%)' : undefined, height: 150 * u, opacity: interpolate(f, [0, 15], [0, 1], clamp) }} />}
      <div style={{ position: 'absolute', left: 40 * u, right: 40 * u, bottom: 22 * u, textAlign: 'center', fontFamily: fontTexto, fontSize: 17 * u, color: 'rgba(255,255,255,.55)' }}>
        {LINGUA === 'pt' ? 'Conteúdo educativo, não é consultoria financeira. Trading envolve risco de perda de capital. Valores de referência das ofertas. Bónus e condições definidos pela corretora.' : tr('aviso')}
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

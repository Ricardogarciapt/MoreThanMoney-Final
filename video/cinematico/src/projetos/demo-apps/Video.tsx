// Reel de demonstração das apps (17/12/2026), continuação do anúncio dos novos planos.
// Mão humana REAL (clipes Mixkit de ecrã verde) com os ecrãs REAIS da app compostos por video/demo-apps/compor.py.
// Duas partes (≤40 s cada): props {"parte":"p1"|"p2"}. Planos em public/stock/demo-apps/<parte>-<n>.mp4.
// Render: bash video/demo-apps/render.sh
import React, { useMemo } from 'react'
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, getInputProps } from 'remotion'
import { ThreeCanvas } from '@remotion/three'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import { clamp, ease, fontTexto, fontTitulo, rng, Pelicula } from '../../motor/util'
import { OURO, OURO_CLARO, LOGO } from '../../motor/marca'
import ROTEIRO from './roteiro.json'

type Seg = { tipo: 'cgi' | 'video'; dur: number; texto: string; fala?: string; chip?: string; titulo?: string; etiqueta?: string; extra?: string }
type Parte = { segs: Seg[] }
type Lingua = { p1: Parte; p2: Parte; aviso: string }
const LINGUAS = ROTEIRO as unknown as Record<string, Lingua>
const lin = (l?: string) => LINGUAS[l && LINGUAS[l] ? l : 'pt']
const FONTES = `@font-face{font-family:'Anton';src:url('${staticFile('fontes/Anton.ttf')}') format('truetype');}`
export const INICIO = 0.3
export const CAUDA = 1.4
export const duracaoParte = (p: string, l?: string) => INICIO + (lin(l) as unknown as Record<string, Parte>)[p].segs.reduce((a, s) => a + s.dur, 0) + CAUDA

const ouroTxt: React.CSSProperties = { backgroundImage: `linear-gradient(180deg, ${OURO_CLARO}, ${OURO})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }

const Particulas: React.FC<{ f: number }> = ({ f }) => {
  const pos = useMemo(() => {
    const r = rng(7); const n = 900; const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { a[i * 3] = (r() - 0.5) * 30; a[i * 3 + 1] = (r() - 0.5) * 40; a[i * 3 + 2] = -r() * 24 + 2 }
    return a
  }, [])
  return (
    <points rotation={[0, f * 0.0016, 0]}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
      <pointsMaterial size={0.05} color={OURO_CLARO} transparent opacity={0.7} />
    </points>
  )
}

/** Fundo CGI: telemóvel dourado em arame a rodar + anéis + partículas (mesma família do PlanosCgi). */
const Fundo3D: React.FC = () => {
  const f = useCurrentFrame(); const { width, height } = useVideoConfig()
  return (
    <ThreeCanvas width={width} height={height} camera={{ position: [0, 0, 9], fov: 62 }} gl={{ antialias: true }}>
      <color attach="background" args={['#050507']} />
      <ambientLight intensity={0.3} />
      <pointLight position={[5, 4, 6]} intensity={140} color={OURO_CLARO} />
      <pointLight position={[-6, -3, 4]} intensity={60} color="#ffffff" />
      <group rotation={[0.25, f * 0.012, 0.08]} position={[0, -0.6, -1.5]}>
        <mesh>
          <boxGeometry args={[2.6, 5.4, 0.25]} />
          <meshStandardMaterial color={OURO} metalness={1} roughness={0.25} emissive={OURO} emissiveIntensity={0.25} wireframe />
        </mesh>
      </group>
      {[0, 1].map((i) => (
        <mesh key={i} position={[0, -0.6, -3]} rotation={[1.1 + i * 0.6 + f * 0.005, f * 0.007 * (i ? -1 : 1), 0]}>
          <torusGeometry args={[4.2 - i * 0.6, 0.04, 24, 160]} />
          <meshStandardMaterial color={OURO} metalness={0.95} roughness={0.2} emissive={OURO} emissiveIntensity={0.5} />
        </mesh>
      ))}
      <Particulas f={f} />
      <EffectComposer><Bloom intensity={1.2} luminanceThreshold={0.25} luminanceSmoothing={0.3} mipmapBlur /></EffectComposer>
    </ThreeCanvas>
  )
}

const CenaCgi: React.FC<{ s: Seg; u: number }> = ({ s, u }) => {
  const f = useCurrentFrame(); const { fps, durationInFrames } = useVideoConfig()
  const saida = interpolate(f, [durationInFrames - 8, durationInFrames], [1, 0], clamp)
  const pal = (s.titulo || '').split(' ')
  return (
    <AbsoluteFill style={{ opacity: Math.min(saida, interpolate(f, [0, 6], [0, 1], clamp)) }}>
      <Fundo3D />
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 60 * u, gap: 26 * u }}>
        {s.etiqueta && <div style={{ fontFamily: fontTexto, fontWeight: 600, fontSize: 30 * u, letterSpacing: 8 * u, color: OURO_CLARO, textTransform: 'uppercase', textAlign: 'center', opacity: interpolate(f, [4, 14], [0, 1], clamp) }}>{s.etiqueta}</div>}
        <div style={{ textAlign: 'center' }}>
          {pal.map((p, i) => {
            const k = spring({ frame: f - 6 - i * 3, fps, config: { damping: 13, stiffness: 150 } })
            const dourado = /^[A-ZÀ-Ú€0-9]/.test(p) && /€|TUDO|METADE|PRÓPRIA|TOUT|MOITIÉ|PROPRE|EVERYTHING|HALF|OWN|MTM|PREMIUM|FOUNDER/.test(p)
            return <span key={i} style={{ display: 'inline-block', marginRight: '0.22em', fontFamily: fontTitulo, fontSize: Math.min(150, 1500 / Math.max(...pal.map((w) => w.length), 1)) * u, lineHeight: 1.02, color: '#fff', textTransform: 'uppercase', opacity: k, transform: `translateY(${(1 - k) * 60}px) rotateX(${(1 - k) * 70}deg)`, filter: `blur(${(1 - k) * 10}px)`, textShadow: '0 10px 50px rgba(0,0,0,.7)', ...(dourado ? ouroTxt : {}) }}>{p}</span>
          })}
        </div>
        {s.extra && <div style={{ marginTop: 10 * u, padding: `${20 * u}px ${48 * u}px`, borderRadius: 999, background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})`, fontFamily: fontTexto, fontWeight: 800, fontSize: 44 * u, color: '#140f05', transform: `scale(${spring({ frame: f - 18, fps, config: { damping: 10 } })})`, boxShadow: '0 0 60px rgba(233,196,106,.5)' }}>{s.extra}</div>}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

const CenaVideo: React.FC<{ s: Seg; src: string; u: number }> = ({ s, src, u }) => {
  const f = useCurrentFrame(); const { fps, durationInFrames } = useVideoConfig()
  const entra = interpolate(f, [0, 8], [0, 1], { ...clamp, easing: ease })
  const zoom = interpolate(f, [0, durationInFrames], [1.0, 1.06], clamp)
  const chip = spring({ frame: f - 4, fps, config: { damping: 12 } })
  return (
    <AbsoluteFill style={{ opacity: entra, transform: `translateX(${(1 - entra) * 60}px)` }}>
      <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
        <OffthreadVideo src={staticFile(src)} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 70%, rgba(0,0,0,.65) 100%)' }} />
      {s.chip && (
        <div style={{ position: 'absolute', top: 230 * u, left: 0, right: 0, textAlign: 'center' }}>
          <span style={{ display: 'inline-block', padding: `${14 * u}px ${34 * u}px`, borderRadius: 999, border: `2px solid ${OURO_CLARO}`, background: 'rgba(5,5,7,.72)', fontFamily: fontTitulo, fontSize: 58 * u, letterSpacing: 2 * u, color: '#fff', opacity: chip, transform: `scale(${0.8 + 0.2 * chip})`, boxShadow: '0 0 40px rgba(233,196,106,.35)' }}>
            <span style={ouroTxt}>{s.chip}</span>
          </span>
        </div>
      )}
    </AbsoluteFill>
  )
}

/** Legenda da frase: blocos de até 5 palavras, palavra a palavra a acender. */
const Legenda: React.FC<{ texto: string; dur: number; u: number }> = ({ texto, dur, u }) => {
  const f = useCurrentFrame(); const t = f / 30
  const pal = texto.split(' '); const falar = Math.max(0.5, dur - 0.35)
  const blocos: string[][] = []; for (let i = 0; i < pal.length; i += 5) blocos.push(pal.slice(i, i + 5))
  const pesos = pal.map((p) => p.replace(/[^\p{L}\p{N}]/gu, '').length + 2); const totalPeso = pesos.reduce((a, b) => a + b, 0)
  let acc = 0; let idx = pal.length - 1
  for (let i = 0; i < pal.length; i++) { acc += (pesos[i] / totalPeso) * falar; if (t < acc) { idx = i; break } }
  const b = Math.floor(idx / 5)
  if (t > falar + 0.25) return null
  return (
    <div style={{ position: 'absolute', left: 50 * u, right: 50 * u, bottom: 250 * u, textAlign: 'center' }}>
      <span style={{ display: 'inline-block', padding: `${12 * u}px ${28 * u}px`, borderRadius: 16 * u, background: 'rgba(0,0,0,.6)', fontFamily: fontTexto, fontWeight: 800, fontSize: 52 * u, lineHeight: 1.2, color: '#fff' }}>
        {blocos[b].map((p, i) => {
          const aceso = b * 5 + i <= idx
          return <span key={i} style={{ marginRight: '0.25em', color: aceso ? '#fff' : 'rgba(255,255,255,.45)', ...(aceso && /€|MTM|Premium|Founder|Charts|Auto|scanner/i.test(p) ? ouroTxt : {}) }}>{p}</span>
        })}
      </span>
    </div>
  )
}

export const Video: React.FC = () => {
  const { width, height } = useVideoConfig()
  const u = Math.min(width, height) / 1080
  const f = useCurrentFrame()
  const props = getInputProps() as { parte?: string; lingua?: string }
  const parte = String(props.parte || 'p1'); const L = lin(props.lingua)
  const segs = (L as unknown as Record<string, Parte>)[parte].segs
  let t = INICIO
  const blocos = segs.map((s, i) => { const de = t; t += s.dur; return { s, de, i } })
  return (
    <AbsoluteFill style={{ background: '#050507', overflow: 'hidden' }}>
      <style>{FONTES}</style>
      {blocos.map(({ s, de, i }) => {
        const fim = i === blocos.length - 1 ? s.dur + CAUDA : s.dur
        return (
          <Sequence key={i} from={Math.round(de * 30) - (i === 0 ? 9 : 0)} durationInFrames={Math.round(fim * 30) + (i === 0 ? 9 : 0) + 6}>
            {s.tipo === 'cgi' ? <CenaCgi s={s} u={u} /> : <CenaVideo s={s} u={u} src={`stock/demo-apps/${parte}-${i + 1}.mp4`} />}
          </Sequence>
        )
      })}
      {blocos.map(({ s, de, i }) => (
        <Sequence key={`l${i}`} from={Math.round(de * 30)} durationInFrames={Math.round(s.dur * 30)}>
          <Legenda texto={s.texto} dur={s.dur} u={u} />
        </Sequence>
      ))}
      {LOGO && <Img src={staticFile(LOGO)} style={{ position: 'absolute', top: 50 * u, left: '50%', transform: 'translateX(-50%)', height: 130 * u, opacity: interpolate(f, [0, 15], [0, 1], clamp) }} />}
      <div style={{ position: 'absolute', left: 40 * u, right: 40 * u, bottom: 40 * u, textAlign: 'center', fontFamily: fontTexto, fontSize: 19 * u, color: 'rgba(255,255,255,.6)' }}>
        {L.aviso}
      </div>
      <Pelicula />
    </AbsoluteFill>
  )
}

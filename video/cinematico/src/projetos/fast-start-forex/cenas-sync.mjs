// Sincroniza as cenas dos vídeos 2 a 4 com a narração: cada cena começa quando a voz começa o 1.º parágrafo dela.
//   node cenas-sync.mjs v2|v3|v4 <pasta do curso>   → out/fast-start-vN.json (props do Remotion) e imprime o áudio a usar
// Com frases/<vN>/tempos.json usa os tempos exactos de cada frase; senão procura a pausa mais próxima da estimativa
// proporcional ao texto (silencedetect do ffmpeg).
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'
const [v, CURSO] = process.argv.slice(2)
const AQUI = path.dirname(new URL(import.meta.url).pathname)
const G = JSON.parse(fs.readFileSync(path.join(AQUI, 'guioes-v2-v4.json'), 'utf8'))[v]
const FPS = 30
const pars = fs.readFileSync(path.join(CURSO, 'narracao', G.narracao), 'utf8').split('\n').map(s => s.trim()).filter(Boolean)
const norm = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
const dur = f => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString())

let audio, inicioPar
const tempos = path.join(CURSO, 'audio/frases', v, 'tempos.json')
if (fs.existsSync(tempos)) {
  const T = JSON.parse(fs.readFileSync(tempos, 'utf8'))
  audio = path.join(CURSO, 'audio/frases', v, 'narracao-frases.wav')
  inicioPar = []; let k = 0
  for (const p of pars) {
    const np = norm(p)
    while (k < T.frases.length && !np.includes(norm(T.frases[k].texto).slice(0, 40))) k++
    inicioPar.push(k < T.frases.length ? T.frases[k].inicio : null)
    while (k < T.frases.length && np.includes(norm(T.frases[k].texto).slice(0, 40))) k++
  }
} else {
  audio = path.join(CURSO, 'audio', G.narracao.replace('.txt', '.mp3'))
  const total = dur(audio)
  const log = execFileSync('sh', ['-c', 'ffmpeg -hide_banner -i "$1" -af silencedetect=noise=-35dB:d=0.4 -f null - 2>&1', 'sh', audio]).toString()
  const ini = [...log.matchAll(/silence_start: ([\d.]+)/g)].map(m => +m[1])
  const fim = [...log.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1])
  const pausas = fim.map((f, i) => ({ meio: ((ini[i] ?? f) + f) / 2, fim: f })).filter(p => p.fim < total - 1)
  const chars = pars.map(p => p.length), soma = chars.reduce((a, b) => a + b, 0)
  let acc = 0
  inicioPar = pars.map((_, i) => {
    const est = (acc / soma) * total; acc += chars[i]
    if (i === 0) return 0
    const perto = pausas.reduce((b, p) => (Math.abs(p.fim - est) < Math.abs(b.fim - est) ? p : b), { fim: Infinity })
    return Math.abs(perto.fim - est) < 6 ? perto.fim - 0.15 : est
  })
}
const total = dur(audio) + 0.8
const marcas = G.cenas.map((c, i) => (i === 0 ? 0 : inicioPar[c.par[0] - 1]))
if (marcas.some(m => m == null)) throw new Error('parágrafo sem tempo: ' + JSON.stringify(marcas))
const cenas = G.cenas.map((c, i) => {
  const de = marcas[i], ate = i + 1 < marcas.length ? marcas[i + 1] : total
  const { par, ...resto } = c
  return { ...resto, dur: Math.round((ate - de) * FPS) }
})
fs.mkdirSync(path.join(AQUI, '../../../out'), { recursive: true })
const saida = path.join(AQUI, `../../../out/fast-start-${v}.json`)
fs.writeFileSync(saida, JSON.stringify({ bloco: G.bloco, cenas }))
console.log(JSON.stringify({ audio, saida, total: +total.toFixed(2), marcas: marcas.map(m => +m.toFixed(1)) }))

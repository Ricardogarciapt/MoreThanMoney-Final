// Fast Start Forex em inglês: voz clone do Ricardo (Fish) parágrafo a parágrafo + props com os tempos exactos.
//   node en-build.mjs v1|v2|v3|v4 <ficheiro EN, uma linha por parágrafo> <pasta de trabalho>
// Na nuvem o proxy injecta a chave da Fish (Authorization: Bearer proxy). Áudio em cache por parágrafo.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'
const [v, TXT, TRAB] = process.argv.slice(2)
const AQUI = path.dirname(new URL(import.meta.url).pathname)
const GJ = JSON.parse(fs.readFileSync(path.join(AQUI, 'guioes-en.json'), 'utf8')), G = GJ[v]
const VOZ = '1e0fa8b490c744acba94da72710e6db2', FPS = 30, PAUSA = 0.45
const pars = fs.readFileSync(TXT, 'utf8').split('\n').map(s => s.trim()).filter(Boolean)
const dir = path.join(TRAB, v); fs.mkdirSync(dir, { recursive: true })
const durDe = f => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString())
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=mono`, '-t', String(PAUSA), path.join(dir, 'pausa.wav')])
const lista = [], inicios = []; let t = 0
for (const [i, texto] of pars.entries()) {
  const mp3 = path.join(dir, `p${String(i + 1).padStart(2, '0')}.mp3`), wav = mp3.replace('.mp3', '.wav')
  if (!fs.existsSync(mp3)) {
    const body = JSON.stringify({ text: texto, reference_id: VOZ, format: 'mp3', mp3_bitrate: 192, normalize: true, latency: 'normal' })
    for (let k = 0; k < 3; k++) {
      const code = execFileSync('curl', ['-s', '-o', mp3, '-w', '%{http_code}', '--max-time', '300', 'https://api.fish.audio/v1/tts', '-H', 'Authorization: Bearer proxy', '-H', 'Content-Type: application/json', '-H', 'model: s2.1-pro-free', '--data-binary', body]).toString()
      if (code === '200') break
      fs.rmSync(mp3, { force: true }); if (k === 2) throw new Error(`fish ${code} no parágrafo ${i + 1}`)
    }
  }
  // wav PCM: duração exacta (o cabeçalho dos mp3 engana)
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp3, '-ar', '48000', '-ac', '1', wav])
  inicios.push(t); lista.push(wav, path.join(dir, 'pausa.wav')); t += durDe(wav) + PAUSA
}
fs.writeFileSync(path.join(dir, 'lista.txt'), lista.map(f => `file '${f}'`).join('\n'))
const audio = path.join(dir, 'narracao-en.wav')
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'lista.txt'), '-c', 'copy', audio])
const total = durDe(audio) + 0.6
const marcas = G.cenas.map((c, i) => (i === 0 ? 0 : inicios[c.par[0] - 1] - 0.1))
const cenas = G.cenas.map((c, i) => { const { par, ...r } = c; const ate = i + 1 < marcas.length ? marcas[i + 1] : total; return { ...r, dur: Math.round((ate - marcas[i]) * FPS) } })
const saida = path.join(AQUI, `../../../out/fast-start-en-${v}.json`)
fs.mkdirSync(path.dirname(saida), { recursive: true })
fs.writeFileSync(saida, JSON.stringify({ bloco: G.bloco, aviso: GJ.aviso, cenas }))
console.log(JSON.stringify({ v, audio, saida, total: +total.toFixed(1), paragrafos: pars.length }))

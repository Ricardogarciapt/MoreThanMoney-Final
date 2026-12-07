// Render frame a frame da página da aula (Three.js + DOM) com Playwright, em paralelo.
// uso: node render.js <linha.json relativo a v2> <saida.mp4> [workers] | node render.js <linha> --frames t1,t2,... (pré-visualização)
const { chromium } = require('playwright')
const { spawn } = require('child_process')
const fs = require('fs')
const [, , linha, out, w = '4'] = process.argv
const L = JSON.parse(fs.readFileSync('/tmp/aida-work/v2/' + linha))
const URL = `http://127.0.0.1:8765/web/index.html?l=../${linha}`
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']

async function abrir(browser) {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  p.on('pageerror', e => console.error('pageerror', e.message))
  await p.goto(URL); await p.waitForFunction('window.pronto === true', null, { timeout: 60000 })
  return p
}

;(async () => {
  const browser = await chromium.launch({ args: ARGS })
  if (out === '--frames') {
    const p = await abrir(browser)
    for (const t of process.argv[5].split(',').map(Number)) {
      await p.evaluate(t => window.renderAt(t), t)
      await p.screenshot({ path: `/tmp/aida-work/v2/prev-${t}.jpg`, type: 'jpeg', quality: 80 })
    }
    await browser.close(); return
  }
  const total = Math.ceil(L.dur * L.fps), nw = +w, tam = Math.ceil(total / nw)
  const t0 = Date.now()
  await Promise.all([...Array(nw)].map(async (_, k) => {
    const a = k * tam, b = Math.min(total, a + tam)
    const p = await abrir(browser)
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(L.fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', `${out}.part${k}.mp4`])
    for (let f = a; f < b; f++) {
      await p.evaluate(t => window.renderAt(t), f / L.fps)
      const buf = await p.screenshot({ type: 'jpeg', quality: 90 })
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
      if (k === 0 && f % 250 === 0) console.log(`frame ${f}/${b} · ${((Date.now() - t0) / 1000).toFixed(0)} s`)
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r))
  }))
  await browser.close()
  fs.writeFileSync(`${out}.parts.txt`, [...Array(nw)].map((_, k) => `file '${out}.part${k}.mp4'`).join('\n'))
  console.log('feito', ((Date.now() - t0) / 1000).toFixed(0), 's')
})()

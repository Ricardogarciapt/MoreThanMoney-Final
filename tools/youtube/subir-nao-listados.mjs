// Sobe vídeos ao YouTube do canal MTM como NÃO LISTADOS, pela API (sem limite de tamanho do browser).
// Uso (no Mac, na raiz do repositório): node tools/youtube/subir-nao-listados.mjs <lista.json>
//   lista.json = [{ "ficheiro": "public/...mp4", "titulo": "...", "descricao": "...", "lingua": "pt-PT"|"en" }]
// Credenciais YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN: do ambiente, de $MTM_ENV ou dos .env.local vizinhos
// (as mesmas de video/bootcamp/publicar-youtube.mjs). Grava os ids em <lista>.publicados.json e salta os já subidos.
import fs from 'node:fs'; import path from 'node:path'
const RAIZ = process.cwd()
for (const f of [process.env.MTM_ENV, path.join(RAIZ, '.env.local'), path.join(RAIZ, '../SITE-MORETHANMONEY-FINAL/.env.local'), path.join(RAIZ, '../SITE-MORETHANMONEY-FINAL/.env.vercel')].filter(Boolean)) {
  if (!fs.existsSync(f)) continue
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) { const m = l.match(/^\s*(YOUTUBE_[A-Z_]+)\s*=\s*"?([^"\n]*)"?/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim() }
}
const LISTA = process.argv[2]; if (!LISTA) { console.log('uso: node tools/youtube/subir-nao-listados.mjs <lista.json>'); process.exit(1) }
const itens = JSON.parse(fs.readFileSync(LISTA, 'utf8'))
const REG = LISTA.replace(/\.json$/, '') + '.publicados.json'
const pub = fs.existsSync(REG) ? JSON.parse(fs.readFileSync(REG, 'utf8')) : {}
const { YOUTUBE_CLIENT_ID: c, YOUTUBE_CLIENT_SECRET: s, YOUTUBE_REFRESH_TOKEN: r } = process.env
if (!c || !s || !r) { console.log('ERRO credenciais YOUTUBE_* não encontradas (põe MTM_ENV=<ficheiro .env>)'); process.exit(2) }
const tk = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: c, client_secret: s, refresh_token: r, grant_type: 'refresh_token' }) })).json()
if (!tk.access_token) { console.log('ERRO token do YouTube'); process.exit(2) }
const H = { Authorization: `Bearer ${tk.access_token}` }
for (const it of itens) {
  if (pub[it.ficheiro]) { console.log('já subido', it.ficheiro, pub[it.ficheiro].url); continue }
  const video = fs.readFileSync(path.join(RAIZ, it.ficheiro))
  console.log(`a subir ${it.ficheiro} (${(video.length / 1e6).toFixed(0)} MB)`)
  const abre = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST',
    headers: { ...H, 'content-type': 'application/json', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(video.length) },
    body: JSON.stringify({ snippet: { title: it.titulo.slice(0, 100), description: (it.descricao || '').slice(0, 5000), categoryId: '27', defaultLanguage: it.lingua || 'pt-PT', defaultAudioLanguage: it.lingua || 'pt-PT' }, status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: false } }) })
  if (!abre.ok) { console.log('ERRO abrir upload', abre.status, (await abre.text()).slice(0, 200)); process.exit(3) }
  const up = await fetch(abre.headers.get('location'), { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: video })
  if (!up.ok) { console.log('ERRO upload', up.status, (await up.text()).slice(0, 200)); process.exit(3) }
  const { id } = await up.json()
  pub[it.ficheiro] = { id, url: `https://youtu.be/${id}`, titulo: it.titulo }
  fs.writeFileSync(REG, JSON.stringify(pub, null, 2))
  console.log('feito', pub[it.ficheiro].url)
}
console.log(JSON.stringify(pub, null, 2))

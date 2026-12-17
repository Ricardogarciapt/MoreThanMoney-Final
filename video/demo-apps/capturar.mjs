// Capturas REAIS da app para o reel de demonstração (17/12/2026).
// Corre no Mac (precisa de .env.local com SUPABASE_SERVICE_ROLE_KEY e de rede para morethanmoney.pt):
//   DEMO_EMAIL=<email admin> node video/demo-apps/capturar.mjs [pasta-saida]
// Por cada ecrã grava: <id>.png (ecrã normal 390×844 @3x), <id>-longo.png (mesmo ecrã com a janela
// muito alta, para o deslize no vídeo) e <id>.json (alturas do cabeçalho e da barra de baixo, em px CSS).
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'

const SITE = process.env.DEMO_SITE || 'https://www.morethanmoney.pt'
const REF = 'iwscxotvmtkphajmasof'
const URL_SB = `https://${REF}.supabase.co`
const SAIDA = path.resolve(process.argv[2] || 'video/demo-apps/capturas')
fs.mkdirSync(SAIDA, { recursive: true })

// .env.local → process.env (sem dependências)
for (const f of ['.env.local', '.env']) {
  if (!fs.existsSync(f)) continue
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2]
  }
}
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const EMAIL = process.env.DEMO_EMAIL
if (!SERVICE || !ANON || !EMAIL) throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_ANON_KEY ou DEMO_EMAIL')

// Sessão da própria conta: link mágico gerado pelo admin e trocado logo por sessão (nada é enviado por email).
const admin = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
const { data: link, error: e1 } = await admin.auth.admin.generateLink({ type: 'magiclink', email: EMAIL })
if (e1) throw e1
const anon = createClient(URL_SB, ANON, { auth: { persistSession: false } })
const { data: ver, error: e2 } = await anon.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'magiclink' })
if (e2) throw e2
const sessao = ver.session
const chave = `sb-${REF}-auth-token`
const valor = 'base64-' + Buffer.from(JSON.stringify(sessao)).toString('base64url')
const pedacos = []; for (let i = 0; i < valor.length; i += 3180) pedacos.push(valor.slice(i, i + 3180))
const dominio = new URL(SITE).hostname
const cookies = (pedacos.length === 1 ? [[chave, valor]] : pedacos.map((p, i) => [`${chave}.${i}`, p]))
  .map(([name, value]) => ({ name, value, domain: dominio, path: '/', secure: true, sameSite: 'Lax' }))

const ECRAS = (process.env.DEMO_ECRAS && JSON.parse(process.env.DEMO_ECRAS)) || [
  { id: 'feed', url: '/app-mobile?tab=social' },
  { id: 'chats', url: '/app-mobile?tab=chat' },
  { id: 'scanner', url: '/app-mobile?tab=scanner' },
  { id: 'alertas', url: '/app-mobile?tab=trading-alerts' },
  { id: 'mtmauto', url: '/mtmauto' },
  { id: 'mtmcharts', url: '/mtmcharts' },
  { id: 'scanners', url: '/scanner' },
  { id: 'scannerv2', url: '/scannerV2' },
  { id: 'mtmcharts-desktop', url: '/mtmcharts', desktop: true },
]

const browser = await chromium.launch()
async function contexto(desktop, altura) {
  const ctx = await browser.newContext(desktop
    ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'dark', locale: 'pt-PT' }
    : { viewport: { width: 390, height: altura }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'pt-PT',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' })
  await ctx.addCookies(cookies)
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v) } catch {} }, [chave, JSON.stringify(sessao)])
  return ctx
}
async function abrir(ctx, url) {
  const p = await ctx.newPage()
  await p.goto(SITE + url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {})
  await p.waitForTimeout(Number(process.env.DEMO_ESPERA || 6000))
  return p
}

for (const e of ECRAS) {
  try {
    const ctx = await contexto(e.desktop, 844)
    const p = await abrir(ctx, e.url)
    await p.screenshot({ path: path.join(SAIDA, `${e.id}.png`) })
    // cabeçalho/rodapé fixos (para o vídeo os manter parados enquanto o meio desliza)
    const medidas = await p.evaluate(() => {
      let topo = 0, fundo = 0
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el); if (cs.position !== 'fixed' && cs.position !== 'sticky') continue
        const r = el.getBoundingClientRect(); if (r.width < innerWidth * 0.8 || r.height > innerHeight * 0.4 || r.height < 20) continue
        if (r.top <= 2) topo = Math.max(topo, r.bottom)
        if (r.bottom >= innerHeight - 2) fundo = Math.max(fundo, innerHeight - r.top)
      }
      return { topo, fundo, url: location.href, titulo: document.title }
    })
    fs.writeFileSync(path.join(SAIDA, `${e.id}.json`), JSON.stringify({ ...e, ...medidas }, null, 2))
    await ctx.close()
    if (!e.desktop) {
      const ctx2 = await contexto(false, Number(process.env.DEMO_ALTURA || 3000))
      const p2 = await abrir(ctx2, e.url)
      await p2.screenshot({ path: path.join(SAIDA, `${e.id}-longo.png`) })
      await ctx2.close()
    }
    console.log('ok', e.id, medidas.url)
  } catch (err) { console.log('falhou', e.id, String(err).slice(0, 200)) }
}
await browser.close()
console.log('capturas em', SAIDA)

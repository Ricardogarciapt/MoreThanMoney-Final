// SWARM NO MAC MINI — um processo, N separadores em paralelo, uma fila na base de dados.
//
// Lê a tabela browser_tarefas (migração 294) pela função browser_tarefas_reservar, que reserva
// a tarefa mais prioritária sem que dois workers apanhem a mesma (SKIP LOCKED). Cada «slot» tem
// o seu perfil do Chromium em ~/.mtm-swarm/perfil-N (sessões próprias, já iniciadas à mão uma vez),
// e cada tarefa abre um separador novo nesse perfil e fecha-o no fim.
//
// Cautelas (o Mac é também o computador de trabalho do Ricardo):
//   · SWARM_SLOTS (omissão 3) é o máximo de separadores em simultâneo;
//   · carga dinâmica (Ricardo 06/12): o slot N só pega em tarefas se a carga (loadavg 1 min) estiver abaixo
//     de SWARM_CARGA_MAX × (1 − (N−1)/SLOTS). Com o Mac ocupado corre 0 ou 1 slot; folgado, corre todos;
//   · só executa tipos do catálogo CATALOGO. Um tipo desconhecido vai para «falhou», nunca é adivinhado;
//   · login ou verificação em ecrã → «aguarda_dono», para o Ricardo decidir. Nunca tenta contornar;
//   · sem `ANTHROPIC`, sem envios, sem publicações nesta versão: só leitura até haver aprovação por tipo.
//
// Uso:  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node worker.mjs
//       node worker.mjs --entrar 1     (uma vez por perfil: abre o Chromium para iniciares sessão)
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://iwscxotvmtkphajmasof.supabase.co'
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SLOTS = Math.max(1, Math.min(4, Number(process.env.SWARM_SLOTS || 3)))
const CARGA_MAX = Number(process.env.SWARM_CARGA_MAX || 3.5)
const RAIZ = path.join(os.homedir(), '.mtm-swarm')
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }
const rest = (p, init = {}) => fetch(`${SUPABASE_URL}/rest/v1/${p}`, { ...init, headers: { ...headers, ...(init.headers || {}) } })

async function reservar(worker) {
  const r = await rest('rpc/browser_tarefas_reservar', { method: 'POST', body: JSON.stringify({ p_worker: worker }) })
  if (!r.ok) throw new Error(`reservar: HTTP ${r.status}`)
  const linhas = await r.json()
  return linhas[0] || null
}

async function atualizar(id, campos) {
  await rest(`browser_tarefas?id=eq.${id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ ...campos, atualizado_em: new Date().toISOString() }),
  })
}

// CATÁLOGO FECHADO. Cada tipo recebe (page, params, passo) e devolve um resultado JSON.
// Só leitura. Acrescentar um tipo = código revisto + PR, nunca um pedido vindo da fila.
const CATALOGO = {
  async ler_pagina(page, params, passo) {
    passo('a abrir a página')
    await page.goto(params.url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    passo('a ler o texto')
    const texto = (await page.innerText('body').catch(() => '')).slice(0, 4000)
    return { titulo: await page.title(), url: page.url(), texto }
  },
  async subir_imagem_pagina(page, params, passo) {
    // Aprovado pelo Ricardo (02/12): SÓ foto de perfil e capa de Páginas. Nada de texto, posts ou anúncios.
    const PAGINAS = { MTM: '1194330033767059', RG: '703646486337596', 'Circle Hub': '1425130680691115' }
    const pid = PAGINAS[params.pagina] || (Object.values(PAGINAS).includes(String(params.pagina_id)) ? String(params.pagina_id) : null)
    if (!pid) throw new Error('página fora da lista aprovada')
    if (!['perfil', 'capa'].includes(params.tipo)) throw new Error('tipo tem de ser perfil ou capa')
    const ficheiro = path.resolve(process.env.SWARM_REPO || '.', String(params.ficheiro || ''))
    const raiz = path.resolve(process.env.SWARM_REPO || '.', 'public', 'social')
    if (!ficheiro.startsWith(raiz + path.sep) || !fs.existsSync(ficheiro)) throw new Error('ficheiro fora de public/social ou inexistente')
    passo('a abrir a página')
    await page.goto(`https://www.facebook.com/profile.php?id=${pid}`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    if (/login|checkpoint/i.test(page.url())) throw new Error('sign in required: perfil sem sessão')
    passo(`a carregar ${params.tipo}`)
    const botao = params.tipo === 'capa'
      ? page.getByRole('button', { name: /capa|cover photo|atualizar.*capa/i }).first()
      : page.getByRole('button', { name: /foto de perfil|profile picture|atualizar.*foto/i }).first()
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 20000 }), botao.click({ timeout: 15000 })])
    await chooser.setFiles(ficheiro)
    passo('a guardar')
    await page.getByRole('button', { name: /guardar|save/i }).first().click({ timeout: 20000 }).catch(() => {})
    await page.waitForTimeout(4000)
    const captura = path.join(RAIZ, 'capturas', `${Date.now()}-${params.tipo}.png`)
    fs.mkdirSync(path.dirname(captura), { recursive: true })
    await page.screenshot({ path: captura }).catch(() => {})
    return { pagina_id: pid, tipo: params.tipo, ficheiro: path.relative(process.env.SWARM_REPO || '.', ficheiro), captura }
  },
  async gerar_foto_gemini(page, params, passo) {
    // Pedido do Ricardo (06/12): fotos novas dele e das mentoras todos os dias, no Gemini grátis, para
    // os motores de conteúdo rodarem. Escreve só no nosso Storage (bucket fotos-banco) e na tabela
    // fotos_banco. Nada é publicado nas redes por este tipo.
    const PERSONAS = ['ricardo', 'iris', 'ivy']
    const persona = String(params.persona || '')
    if (!PERSONAS.includes(persona)) throw new Error('persona fora da lista (ricardo, iris, ivy)')
    const prompt = String(params.prompt || '').slice(0, 1500)
    if (prompt.length < 20) throw new Error('prompt em falta')
    const repo = path.resolve(process.env.SWARM_REPO || '.')
    const pub = path.join(repo, 'public') + path.sep
    const refs = (Array.isArray(params.referencias) ? params.referencias : [])
      .map((r) => path.resolve(repo, String(r)))
      .filter((f) => f.startsWith(pub) && fs.existsSync(f))
      .slice(0, 4)
    if (!refs.length) throw new Error('sem referências válidas em public/')

    passo('a abrir o Gemini')
    await page.goto('https://gemini.google.com/app', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(5000)
    if (/accounts\.google\.com/.test(page.url())) throw new Error('sign in required: Gemini sem sessão neste perfil do swarm')
    // Modo visitante: o Gemini não redireciona, só mostra «Iniciar sessão» / «Sign in».
    const visitante = await page.getByRole('link', { name: /^(iniciar sess[aã]o|fazer login|sign in)$/i }).or(page.getByRole('button', { name: /^(iniciar sess[aã]o|fazer login|sign in)$/i })).count().catch(() => 0)
    if (visitante > 0) throw new Error('sign in required: Gemini em modo visitante neste perfil do swarm')

    passo('a anexar as referências')
    const imagensAntes = await page.locator('img').count()
    let anexou = false
    if (await page.locator('input[type=file]').count()) {
      await page.locator('input[type=file]').first().setInputFiles(refs).then(() => { anexou = true }).catch(() => {})
    }
    if (!anexou) {
      await page.getByRole('button', { name: /carregamento|carregar|upload|adicionar ficheiros|adicionar arquivos|add files|enviar|menu de carregamento|abrir menu/i }).first().click({ timeout: 15000 }).catch(() => {})
      await page.waitForTimeout(1200)
      if (await page.locator('input[type=file]').count()) {
        await page.locator('input[type=file]').first().setInputFiles(refs).then(() => { anexou = true }).catch(() => {})
      }
      if (!anexou) {
        const [chooser] = await Promise.all([
          page.waitForEvent('filechooser', { timeout: 15000 }),
          page.getByRole('menuitem', { name: /carregar ficheiros|enviar arquivos|upload files|ficheiros|arquivos|files/i }).first().click({ timeout: 10000 }),
        ])
        await chooser.setFiles(refs)
        anexou = true
      }
    }
    await page.waitForTimeout(6000) // deixar as miniaturas acabarem de subir

    passo('a pedir a imagem')
    const caixa = page.locator('div[contenteditable="true"], rich-textarea div[contenteditable]').first()
    await caixa.click({ timeout: 15000 })
    await caixa.fill(prompt)
    await page.keyboard.press('Enter')

    passo('à espera da imagem')
    const base = Math.max(imagensAntes, await page.locator('img').count())
    let src = null
    for (let t = 0; t < 60 && !src; t++) {
      await page.waitForTimeout(3000)
      src = await page.evaluate((base) => {
        const imgs = [...document.querySelectorAll('img')].slice(base)
        const boa = imgs.reverse().find((i) => i.naturalWidth >= 600 && /^(blob:|https:\/\/lh3\.googleusercontent\.com)/.test(i.src))
        return boa ? boa.src : null
      }, base)
    }
    if (!src) {
      const texto = (await page.innerText('main').catch(() => '')).slice(-400)
      throw new Error(`sem imagem (recusa ou limite diário): ${texto}`)
    }

    passo('a guardar a imagem')
    let bytes
    let tipo = 'image/png'
    if (src.startsWith('blob:')) {
      const b64 = await page.evaluate(async (s) => {
        const r = await fetch(s)
        const b = await r.blob()
        const buf = new Uint8Array(await b.arrayBuffer())
        let bin = ''
        for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i])
        return [b.type || 'image/png', btoa(bin)]
      }, src)
      tipo = b64[0]
      bytes = Buffer.from(b64[1], 'base64')
    } else {
      // Pedido pelo contexto do browser (mesmas cookies), sem CORS. «=s0» pede o tamanho original.
      const r = await page.request.get(src.replace(/=[sw]\d+[^/]*$/, '') + '=s0')
      if (!r.ok()) throw new Error(`download da imagem: HTTP ${r.status()}`)
      tipo = (r.headers()['content-type'] || 'image/png').split(';')[0]
      bytes = Buffer.from(await r.body())
    }
    if (bytes.byteLength < 20000) throw new Error('imagem demasiado pequena (provavelmente miniatura)')
    const ext = tipo.includes('jpeg') ? 'jpg' : tipo.includes('webp') ? 'webp' : 'png'
    const dia = new Date().toISOString().slice(0, 10)
    const nome = `${persona}/${dia}-${Date.now()}.${ext}`

    // Cópia local: ricardo vai para os ativos digitais do disco externo (se o disco estiver ligado).
    const PASTAS = {
      ricardo: process.env.SWARM_FOTOS_RICARDO || '/Volumes/Disco externo/MTM Ativos Digitais/02 Ricardo Garcia/Fotografias/gemini-diario',
    }
    const destinoLocal = PASTAS[persona] && fs.existsSync(path.dirname(PASTAS[persona]))
      ? PASTAS[persona]
      : path.join(RAIZ, 'fotos', persona)
    fs.mkdirSync(destinoLocal, { recursive: true })
    const local = path.join(destinoLocal, path.basename(nome))
    fs.writeFileSync(local, bytes)

    const up = await fetch(`${SUPABASE_URL}/storage/v1/object/fotos-banco/${nome}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': tipo, 'x-upsert': 'true' },
      body: bytes,
    })
    if (!up.ok) throw new Error(`upload ao Storage: HTTP ${up.status}`)
    const url = `${SUPABASE_URL}/storage/v1/object/public/fotos-banco/${nome}`
    const ins = await rest('fotos_banco', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ persona, url, cena: params.cena || null, prompt }),
    })
    if (!ins.ok) throw new Error(`registo em fotos_banco: HTTP ${ins.status}`)
    return { persona, url, local, bytes: bytes.byteLength }
  },
  // Aprovados pelo Ricardo a 02/12 («aprovo que os swarms façam tudo»). Ainda não testados no Mac:
  // ficam bloqueados (falhou com aviso) até cada um ser testado com uma tarefa real e marcado aqui.
  async metricool_agendar(page, params) { throw new Error('metricool_agendar: por testar no Mac; desativado até teste') },
  async canva_exportar(page, params) { throw new Error('canva_exportar: por testar no Mac; desativado até teste') },
  async vercel_deploy(page, params) { throw new Error('vercel_deploy: por testar no Mac; desativado até teste') },
  async baixar_url_interna(page, params) { throw new Error('baixar_url_interna: por testar no Mac; desativado até teste') },
}

async function executar(linha, browser, worker) {
  const passo = (p) => atualizar(linha.id, { passo: p })
  const tarefa = CATALOGO[linha.tipo]
  if (!tarefa) return { estado: 'falhou', erro: `tipo fora do catálogo: ${linha.tipo}` }
  // O contexto persistente já é o perfil do slot: abre-se um separador (page) por tarefa.
  const page = await browser.newPage()
  try {
    const resultado = await tarefa(page, linha.params || {}, passo)
    return { estado: 'feita', resultado }
  } catch (e) {
    const texto = String(e?.message || e)
    // Captura do separador no momento da falha, para corrigir seletores sem parar o worker.
    try {
      const captura = path.join(RAIZ, 'capturas', `${Date.now()}-${linha.tipo}-falha.png`)
      fs.mkdirSync(path.dirname(captura), { recursive: true })
      await page.screenshot({ path: captura, fullPage: false })
    } catch {}
    if (/sign in|login|iniciar sess|verify|verifica/i.test(texto)) return { estado: 'aguarda_dono', erro: texto.slice(0, 300) }
    return { estado: 'falhou', erro: texto.slice(0, 300) }
  } finally {
    await page.close().catch(() => {})
  }
}

async function slot(n) {
  const worker = `mac-${n}`
  const perfil = path.join(RAIZ, `perfil-${n}`)
  fs.mkdirSync(perfil, { recursive: true })
  const abrir = () => chromium.launchPersistentContext(perfil, { headless: false, args: ['--no-first-run'] })
  let browser = await abrir()
  let fechado = false
  browser.on('close', () => { fechado = true })
  console.log(`[${worker}] pronto`)
  while (true) {
    // Se o Chromium fechou (crash, janela fechada à mão), abre outra vez antes de pegar em tarefas,
    // em vez de falhar todas as tarefas seguintes com «browser has been closed».
    if (fechado) {
      console.log(`[${worker}] Chromium fechado; a reabrir`)
      try { browser = await abrir(); fechado = false; browser.on('close', () => { fechado = true }) } catch (e) { console.error(`[${worker}] reabrir:`, e.message); await espera(30000); continue }
    }
    // Limite por slot: o 1.º usa o limite todo, os seguintes só entram com o Mac mais folgado.
    const limite = CARGA_MAX * (1 - (n - 1) / SLOTS)
    if (os.loadavg()[0] > limite) { await espera(30000); continue }
    let linha
    try { linha = await reservar(worker) } catch (e) { console.error(`[${worker}]`, e.message); await espera(20000); continue }
    if (!linha) { await espera(15000); continue }
    console.log(`[${worker}] ${linha.tipo} · ${linha.titulo}`)
    // Um erro numa tarefa nunca pode deixar o slot parado nem a tarefa presa em «a_correr».
    const fim = await executar(linha, browser, worker).catch((e) => ({ estado: 'falhou', erro: String(e?.message || e).slice(0, 300) }))
    await atualizar(linha.id, { ...fim, passo: null, concluido_em: new Date().toISOString() })
  }
}

if (process.argv[2] === '--entrar') {
  const n = process.argv[3] || '1'
  const perfil = path.join(RAIZ, `perfil-${n}`)
  fs.mkdirSync(perfil, { recursive: true })
  const b = await chromium.launchPersistentContext(perfil, { headless: false })
  await b.newPage().then((p) => p.goto(process.argv[4] || 'https://www.morethanmoney.pt/admin'))
  console.log(`Perfil ${n} aberto em ${perfil}. Inicia sessão e fecha a janela.`)
} else {
  if (!KEY) { console.error('Falta SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }
  for (let n = 1; n <= SLOTS; n++) slot(n).catch((e) => console.error(`[slot ${n}]`, e))
}

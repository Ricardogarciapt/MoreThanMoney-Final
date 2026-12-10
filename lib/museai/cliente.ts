import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

/**
 * Cliente da API da muse.ai (alojamento de vídeo). A muse.ai mudou de nome para skiv.com (mesma conta,
 * mesmas chaves e respostas; os redirects de muse.ai são só de transição). Documentação: https://skiv.com/api
 *
 * · Conta e vídeos em https://skiv.com/api/... ; análise (transcrição, cenas, rostos…) em https://api.skiv.com/...
 *   (`MUSEAI_BASE` / `MUSEAI_ANALISE` mudam os anfitriões se voltar a mudar).
 * · Autenticação: cabeçalho `Key: <chave>`. A chave cria-se na muse.ai em Settings → API.
 * · A chave vem da env `MUSEAI_API_KEY` ou, em falta, de `integracoes_privadas.museai_api_key`
 *   (gravada no ecrã /admin/museai; só a service role lê). Nunca em site_settings, que é público.
 * · A muse.ai não tem webhooks: o estado de ingestão lê-se com `video(svid)` (campo `ingesting`).
 */

export const MUSE_SITE = (process.env.MUSEAI_SITE || 'https://skiv.com').replace(/\/$/, '')
export const MUSE_BASE = (process.env.MUSEAI_BASE || `${MUSE_SITE}/api`).replace(/\/$/, '')
export const MUSE_ANALISE = (process.env.MUSEAI_ANALISE || 'https://api.skiv.com').replace(/\/$/, '')
export const CHAVE_API = 'museai_api_key'
export const CHAVE_MCP = 'museai_mcp_token'

export type Visibilidade = 'private' | 'hidden' | 'password' | 'unlisted' | 'public'
export const VISIBILIDADES: Visibilidade[] = ['private', 'hidden', 'password', 'unlisted', 'public']

export interface VideoMuse {
  fid: string
  svid: string
  filename?: string
  title?: string
  description?: string
  url?: string
  duration?: number
  width?: number
  height?: number
  size?: number
  tcreated?: number
  visibility?: Visibilidade
  media?: 'video' | 'audio'
  ingesting?: boolean
  views?: number
  twatched?: number
}

export class ErroMuse extends Error {
  constructor(public estado: number, mensagem: string) {
    super(mensagem)
  }
}

const MENSAGENS: Record<number, string> = {
  400: 'pedido inválido (falta algum parâmetro)',
  401: 'a chave da muse.ai foi recusada — gera outra em muse.ai → Settings → API e grava-a em /admin/museai',
  402: 'sem créditos suficientes na muse.ai',
  404: 'não encontrado na muse.ai',
  429: 'limite de pedidos da muse.ai atingido, tenta daqui a pouco',
}

// ── Segredos em integracoes_privadas ───────────────────────────────────────────────────────────

const cache = new Map<string, { v: string; ate: number }>()

export async function lerPrivado(chave: string): Promise<string> {
  const c = cache.get(chave)
  if (c && c.ate > Date.now()) return c.v
  let v = ''
  try {
    const { data } = await getSupabaseAdmin().from('integracoes_privadas').select('valor').eq('chave', chave).maybeSingle()
    const bruto = data?.valor as unknown
    v = (typeof bruto === 'string' ? bruto : (bruto as { token?: string } | null)?.token ?? '').trim()
  } catch {
    v = ''
  }
  cache.set(chave, { v, ate: Date.now() + 60_000 })
  return v
}

export async function gravarPrivado(chave: string, valor: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('integracoes_privadas')
    .upsert({ chave, valor: { token: valor }, atualizado_em: new Date().toISOString() }, { onConflict: 'chave' })
  if (error) throw new Error(`não consegui gravar ${chave}: ${error.message}`)
  cache.delete(chave)
}

export async function chaveApi(): Promise<string> {
  return process.env.MUSEAI_API_KEY?.trim() || (await lerPrivado(CHAVE_API))
}

// ── Pedidos ────────────────────────────────────────────────────────────────────────────────────

async function pedir<T>(url: string, init: RequestInit = {}, chave?: string): Promise<T> {
  const k = chave ?? (await chaveApi())
  if (!k) throw new ErroMuse(503, 'muse.ai por ligar: falta a chave da API (grava-a em /admin/museai)')
  const r = await fetch(url, { ...init, headers: { Key: k, ...(init.headers ?? {}) }, cache: 'no-store' })
  const texto = await r.text()
  let j: unknown = null
  try {
    j = texto ? JSON.parse(texto) : null
  } catch {
    j = texto
  }
  if (!r.ok) {
    const det = (j as { error?: string } | null)?.error
    throw new ErroMuse(r.status, `muse.ai ${r.status}: ${MENSAGENS[r.status] ?? 'erro'}${det ? ` (${det})` : ''}`)
  }
  return j as T
}

const json = (corpo: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(corpo),
})

// Vídeos
export const listarVideos = () => pedir<VideoMuse[]>(`${MUSE_BASE}/files/videos`)
export const lerVideo = (svid: string) => pedir<VideoMuse>(`${MUSE_BASE}/files/videos/${encodeURIComponent(svid)}`)
export const apagarVideo = (fid: string) => pedir<unknown>(`${MUSE_BASE}/files/delete/${encodeURIComponent(fid)}`, { method: 'DELETE' })

export function editarVideo(fid: string, dados: { title?: string; description?: string; visibility?: Visibilidade; domains?: string[] }) {
  return pedir<unknown>(`${MUSE_BASE}/files/set/${encodeURIComponent(fid)}`, json(dados))
}

export function capaDoFrame(fid: string, segundos: number) {
  return pedir<unknown>(`${MUSE_BASE}/files/set/${encodeURIComponent(fid)}/cover?t=${Number(segundos)}`, { method: 'POST' })
}

export function cortarVideo(o: { svid: string; inicio: number; fim: number; titulo?: string; descricao?: string; visibilidade?: Visibilidade }) {
  const f = new FormData()
  f.set('svid', o.svid)
  f.set('start', String(o.inicio))
  f.set('end', String(o.fim))
  if (o.titulo) f.set('title', o.titulo)
  if (o.descricao) f.set('description', o.descricao)
  if (o.visibilidade) f.set('visibility', o.visibilidade)
  return pedir<VideoMuse & { cut_svid?: string }>(`${MUSE_BASE}/files/cut`, { method: 'POST', body: f })
}

/** Limite de segurança: a função da Vercel tem o vídeo inteiro em memória. */
export const MAX_ENVIO_BYTES = 500 * 1024 * 1024

/**
 * Envia um vídeo para a muse.ai a partir de um URL público (ex.: um .mp4 do próprio site, do Supabase
 * Storage ou do motor de vídeo). A muse.ai só aceita multipart, por isso o servidor descarrega e reenvia.
 */
export async function enviarDeUrl(o: { url: string; nome?: string; colecao?: string; visibilidade?: Visibilidade; titulo?: string; descricao?: string }) {
  const u = new URL(o.url)
  if (u.protocol !== 'https:') throw new Error('só URLs https')
  const r = await fetch(u, { cache: 'no-store' })
  if (!r.ok) throw new Error(`não consegui descarregar o vídeo (${r.status})`)
  const tamanho = Number(r.headers.get('content-length') ?? 0)
  if (tamanho > MAX_ENVIO_BYTES) throw new Error(`vídeo com ${Math.round(tamanho / 1e6)} MB: acima do limite de ${MAX_ENVIO_BYTES / 1e6} MB`)
  const bytes = await r.arrayBuffer()
  if (bytes.byteLength < 1000) throw new Error('o URL não devolveu um vídeo')
  const nome = o.nome || decodeURIComponent(u.pathname.split('/').pop() || 'video.mp4')
  const f = new FormData()
  f.set('file', new Blob([bytes], { type: r.headers.get('content-type') || 'video/mp4' }), nome)
  const q = new URLSearchParams()
  if (o.colecao) q.set('collection', o.colecao)
  q.set('visibility', o.visibilidade ?? 'unlisted')
  const v = await pedir<VideoMuse>(`${MUSE_BASE}/files/upload?${q}`, { method: 'POST', body: f })
  if (o.titulo || o.descricao) {
    await editarVideo(v.fid, { title: o.titulo, description: o.descricao }).catch(() => undefined)
  }
  return { ...v, title: o.titulo ?? v.title, description: o.descricao ?? v.description }
}

// Pesquisa (dentro dos vídeos: falas, texto, objetos)
export const pesquisar = (q: string) => pedir<unknown>(`${MUSE_BASE}/search?q=${encodeURIComponent(q)}`)

/** Transcrição de um vídeo já alojado (rota da documentação de migração; confirma-se no 1.º uso real). */
export const transcricaoDoVideo = (svid: string) => pedir<unknown>(`${MUSE_BASE}/files/i/speech/${encodeURIComponent(svid)}`)

// Coleções
export const listarColecoes = () => pedir<unknown[]>(`${MUSE_BASE}/files/collections`)
export const lerColecao = (scid: string) => pedir<unknown>(`${MUSE_BASE}/files/collections/${encodeURIComponent(scid)}`)
export const criarColecao = (nome: string, visibilidade: Visibilidade, pai?: string) =>
  pedir<{ scid: string }>(`${MUSE_BASE}/files/collections`, json({ name: nome, visibility: visibilidade, ...(pai ? { parent: pai } : {}) }))
export const juntarAColecao = (scid: string, svid: string) => pedir<unknown>(`${MUSE_BASE}/files/collections/${encodeURIComponent(scid)}/add`, json({ svid }))
export const tirarDaColecao = (scid: string, svid: string) =>
  pedir<unknown>(`${MUSE_BASE}/files/collections/${encodeURIComponent(scid)}/${encodeURIComponent(svid)}`, { method: 'DELETE' })

// Legendas
export const listarLegendas = (svid: string) => pedir<Record<string, string>>(`${MUSE_BASE}/files/subtitles/${encodeURIComponent(svid)}`)
export function enviarLegendas(svid: string, conteudo: string, nome: string, formato: 'srt' | 'vtt') {
  const f = new FormData()
  f.set('subtitles', new Blob([conteudo], { type: formato === 'vtt' ? 'text/vtt' : 'application/x-subrip' }), `legendas.${formato}`)
  return pedir<unknown>(`${MUSE_BASE}/files/subtitles/${encodeURIComponent(svid)}?name=${encodeURIComponent(nome)}`, { method: 'POST', body: f })
}

// Análise (assíncrona: POST devolve id, GET até status=done; resultados ficam 1 h)
export const ANALISES = ['speech', 'sounds', 'faces', 'actions', 'scenes'] as const
export type Analise = (typeof ANALISES)[number]

export async function iniciarAnalise(tipo: Analise, urlVideo: string) {
  const r = await fetch(new URL(urlVideo), { cache: 'no-store' })
  if (!r.ok) throw new Error(`não consegui descarregar o ficheiro (${r.status})`)
  const bytes = await r.arrayBuffer()
  if (bytes.byteLength > MAX_ENVIO_BYTES) throw new Error('ficheiro acima do limite')
  const f = new FormData()
  f.set('file', new Blob([bytes], { type: r.headers.get('content-type') || 'video/mp4' }), 'ficheiro.mp4')
  return pedir<{ id: string; status?: string }>(`${MUSE_ANALISE}/${tipo}`, { method: 'POST', body: f })
}
export const resultadoAnalise = (tipo: Analise, id: string) => pedir<Record<string, unknown>>(`${MUSE_ANALISE}/${tipo}/${encodeURIComponent(id)}`)

// ── Ajudas ─────────────────────────────────────────────────────────────────────────────────────

export const urlEmbed = (svid: string) => `${MUSE_SITE}/embed/${svid}`
export const urlPagina = (svid: string) => `${MUSE_SITE}/v/${svid}`

export function codigoEmbed(svid: string, titulo = 'Vídeo') {
  return `<iframe src="${urlEmbed(svid)}" style="width:100%;aspect-ratio:16/9;border:0" allow="fullscreen; autoplay" allowfullscreen title="${titulo.replace(/"/g, '&quot;')}"></iframe>`
}

export function resumo(v: VideoMuse) {
  return {
    svid: v.svid,
    fid: v.fid,
    titulo: v.title || v.filename,
    duracaoSeg: v.duration ? Math.round(v.duration) : undefined,
    visibilidade: v.visibility,
    aProcessar: v.ingesting || undefined,
    visualizacoes: v.views,
    criadoEm: v.tcreated ? new Date(v.tcreated * 1000).toISOString() : undefined,
    pagina: urlPagina(v.svid),
    embed: urlEmbed(v.svid),
    ficheiro: v.url,
  }
}

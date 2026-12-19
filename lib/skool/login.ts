import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { cifrar, cifraDisponivel, decifrar } from '@/lib/mtmfunded/credenciais'
import { guardarSessao, lerSessao } from './cliente'

/**
 * Login automático do Skool: a AIDA renova a sessão sozinha, sem cookies colados à mão.
 *
 * As credenciais (email + palavra-passe) ficam em `integracoes_privadas` (chave `skool_login`),
 * cifradas com AES-256-GCM (`lib/mtmfunded/credenciais.ts`). Nunca em código, nunca em site_settings.
 *
 * ⚠️ O endpoint abaixo NÃO está verificado contra o Skool: o ambiente de desenvolvimento não
 * consegue falar com skool.com. O primeiro teste real é em produção. Se o WAF da Skool recusar
 * um login só por HTTP (código 403 ou página de desafio), `entrarNoSkool` devolve erro claro e
 * a renovação pelo browser do Mac fica como alternativa.
 */

const WWW = 'https://www.skool.com'
// NÃO VERIFICADOS: o `/api/auth/login` deu 404 no primeiro teste. Experimentam-se por ordem e
// ignora-se o 404; o primeiro que não seja 404 é o que se usa, e fica registado no erro se falhar.
const ENDPOINTS_LOGIN = [
  'https://api2.skool.com/login',
  'https://api2.skool.com/auth/login',
  'https://api2.skool.com/api/auth/login',
  `${WWW}/api/auth/login`,
]
const CHAVE_LOGIN = 'skool_login'
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const IDADE_MAX_MS = 2 * 24 * 60 * 60 * 1000 // renova ao fim de 2 dias (cookie WAF dura ~3,5)

export interface CredenciaisSkool {
  email: string
  password: string
}

/** Guarda as credenciais cifradas. Não testa o login: isso é `renovarSessaoSkool`. */
export async function guardarCredenciaisSkool(c: CredenciaisSkool): Promise<void> {
  if (!cifraDisponivel()) throw new Error('Falta a chave de cifra no servidor — sem ela não guardo a palavra-passe.')
  const email = c.email.trim()
  const password = c.password
  if (!email.includes('@') || password.length < 4) throw new Error('Email ou palavra-passe em falta.')
  const valor = { email: cifrar(email), password: cifrar(password), atualizadoEm: new Date().toISOString() }
  const { error } = await getSupabaseAdmin()
    .from('integracoes_privadas')
    .upsert({ chave: CHAVE_LOGIN, valor, atualizado_em: new Date().toISOString() }, { onConflict: 'chave' })
  if (error) throw new Error(`Não consegui guardar as credenciais: ${error.message}`)
}

async function lerCredenciaisSkool(): Promise<CredenciaisSkool | null> {
  const { data } = await getSupabaseAdmin().from('integracoes_privadas').select('valor').eq('chave', CHAVE_LOGIN).maybeSingle()
  const v = data?.valor as { email?: string; password?: string } | undefined
  const email = decifrar(v?.email)
  const password = decifrar(v?.password)
  if (!email || !password) return null
  return { email, password }
}

/** Faz o login e devolve o cabeçalho Cookie (auth_token, client_id, aws-waf-token). */
export async function entrarNoSkool(c: CredenciaisSkool): Promise<string> {
  const tentados: string[] = []
  for (const url of ENDPOINTS_LOGIN) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': UA, origin: WWW, referer: `${WWW}/login` },
      body: JSON.stringify({ email: c.email, password: c.password }),
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    })
    tentados.push(`${url.replace(/^https:\/\//, '')} → ${res.status}`)
    if (res.status === 404) continue
    if (res.status === 403) throw new Error(`O Skool recusou o login por HTTP (WAF). Tentados: ${tentados.join('; ')}`)
    if (!res.ok) throw new Error(`Login no Skool falhou. Tentados: ${tentados.join('; ')}`)
    const pares = (res.headers.getSetCookie?.() ?? []).map((s) => s.split(';')[0].trim())
    const uteis = pares.filter((p) => /^(auth_token|client_id|aws-waf-token)=/.test(p))
    if (!uteis.some((p) => p.startsWith('auth_token='))) throw new Error(`O Skool respondeu sem auth_token. Tentados: ${tentados.join('; ')}`)
    return uteis.join('; ')
  }
  throw new Error(`Nenhum endereço de login do Skool existe (todos 404). Tentados: ${tentados.join('; ')}`)
}

/** Renova a sessão com as credenciais guardadas e grava o cookie novo. */
export async function renovarSessaoSkool(): Promise<{ ok: true } | { ok: false; erro: string }> {
  const c = await lerCredenciaisSkool()
  if (!c) return { ok: false, erro: 'Sem credenciais do Skool guardadas (ou não consigo decifrá-las).' }
  try {
    const cookie = await entrarNoSkool(c)
    await guardarSessao(cookie)
    return { ok: true }
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : 'falhou' }
  }
}

/** Para o cron: renova só se a sessão tiver mais de IDADE_MAX_MS ou não existir. */
export async function renovarSeNecessario(): Promise<{ renovou: boolean; erro?: string }> {
  const s = await lerSessao().catch(() => null)
  const idade = s?.atualizadaEm ? Date.now() - new Date(s.atualizadaEm).getTime() : Infinity
  if (s && idade < IDADE_MAX_MS) return { renovou: false }
  const r = await renovarSessaoSkool()
  return r.ok ? { renovou: true } : { renovou: false, erro: r.erro }
}

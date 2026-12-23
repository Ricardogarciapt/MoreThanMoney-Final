/**
 * IMPORTAÇÃO EM MASSA DE LEADS — formato `morethanmoney-backoffice-import-v1`.
 *
 * Pedido do Ricardo (23/12): um ficheiro JSON (ou o JSON colado) com centenas de pessoas que
 * interagiram no Instagram entra no Pipeline de uma vez, um negócio por pessoa. Este ficheiro é
 * PURO (sem base de dados): lê, valida e transforma cada linha. A rota
 * `app/api/backoffice/negocios/importar` faz a deduplicação contra a base e a escrita.
 *
 * Regras da especificação, e onde vivem aqui:
 *  · rejeita a linha sem nome NEM username (`linhaParaNegocio`);
 *  · telefone/email a null aceitam-se e NUNCA se inventam — só entra o que veio;
 *  · deduplicação: primeiro o `instagram_user_id`, depois o username sem @ em minúsculas;
 *  · nunca apaga nem altera negócios existentes — um duplicado conta-se e ignora-se.
 *
 * A CHAVE É A MESMA DA INGESTÃO AUTOMÁTICA (`ig-pessoa:<username>`, lib/backoffice-dia-ingestao.ts).
 * Se fosse outra, a ingestão diária do Instagram criava um segundo negócio para a mesma pessoa no
 * dia em que ela comentasse outra vez.
 */

export const FORMATO_IMPORTACAO = 'morethanmoney-backoffice-import-v1'
export const MAX_LINHAS_IMPORTACAO = 5000

export interface LinhaImportada {
  /** Linha no ficheiro, a contar de 1 (é o que aparece no relatório de erros). */
  linha: number
  /** Chave de deduplicação na base (`vendas_negocios.chave_origem`). */
  chave_origem: string
  /** Username sem @ em minúsculas, ou null. */
  username: string | null
  /** instagram_user_id, ou null. */
  igId: string | null
  registo: Record<string, unknown>
}

export interface ErroImportacao {
  linha: number
  motivo: string
}

function texto(v: unknown, max = 200): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) v = String(v)
  if (typeof v !== 'string') return null
  const t = v.trim()
  if (!t || t.toLowerCase() === 'null') return null
  return t.slice(0, max)
}

/** Username como o Instagram o escreve: sem @, minúsculas, só letras, números, ponto e _. */
export function normalizarUsername(v: unknown): string | null {
  const t = texto(v, 60)
  if (!t) return null
  const u = t.replace(/^@+/, '').trim().toLowerCase()
  return /^[a-z0-9._]{1,30}$/.test(u) ? u : null
}

function normalizarIgId(v: unknown): string | null {
  const t = texto(v, 40)
  return t && /^\d{3,30}$/.test(t) ? t : null
}

function dataValida(v: unknown): string | null {
  const t = texto(v, 10)
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return null
  return Number.isFinite(Date.parse(`${t}T00:00:00Z`)) ? t : null
}

/**
 * Aceita o que o muse/AIDA possa mandar: a lista directa, ou um objecto com a lista em `leads`,
 * `dados`, `items` ou `exemplo_leads` (o ficheiro da especificação), ou o primeiro array de objectos.
 */
export function extrairLeads(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json
  if (!json || typeof json !== 'object') return null
  const o = json as Record<string, unknown>
  for (const k of ['leads', 'dados', 'items', 'registos', 'exemplo_leads']) {
    if (Array.isArray(o[k])) return o[k] as unknown[]
  }
  for (const v of Object.values(o)) {
    if (Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x))) return v
  }
  return null
}

/** Uma linha do ficheiro → a linha de `vendas_negocios`, ou o motivo da recusa. */
export function linhaParaNegocio(
  bruto: unknown,
  linha: number,
): { ok: true; valor: LinhaImportada } | { ok: false; erro: ErroImportacao } {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
    return { ok: false, erro: { linha, motivo: 'Não é um objecto JSON.' } }
  }
  const l = bruto as Record<string, unknown>
  const usernameBruto = texto(l.username, 60)
  const username = normalizarUsername(l.username)
  if (usernameBruto && !username) {
    return { ok: false, erro: { linha, motivo: `Username inválido: ${usernameBruto}` } }
  }
  const nome = texto(l.nome, 120) ?? username
  if (!nome) return { ok: false, erro: { linha, motivo: 'Sem nome nem username.' } }

  const igId = normalizarIgId(l.instagram_user_id)
  const email = texto(l.email, 200)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, erro: { linha, motivo: `Email inválido: ${email}` } }
  }
  const telefone = texto(l.telefone, 40)

  const chave_origem = username
    ? `ig-pessoa:${username}`
    : igId
      ? `ig-id:${igId}`
      : `import:${nome.toLowerCase().replace(/\s+/g, ' ')}`

  const posts = Array.isArray(l.posts_ids)
    ? (l.posts_ids as unknown[]).map((p) => texto(p, 40)).filter((p): p is string => !!p).slice(0, 20)
    : []
  const prioridade = texto(l.prioridade, 20)?.toLowerCase()
  const interacao = texto(l.tipo_interacao, 40)?.toLowerCase()
  const conta = texto(l.origem_conta, 60)
  const data = dataValida(l.data_primeira_interacao)

  const etiquetas = ['importado']
  if (prioridade === 'alta' || prioridade === 'normal') etiquetas.push(`prioridade:${prioridade}`)
  if (interacao) etiquetas.push(`interacao:${interacao}`)
  if (conta) etiquetas.push(`conta:${conta.startsWith('@') ? conta.toLowerCase() : `@${conta.toLowerCase()}`}`)
  if (igId) etiquetas.push(`ig-id:${igId}`)

  const extra: string[] = []
  if (data) extra.push(`Primeira interação: ${data}`)
  if (posts.length) extra.push(`Posts: ${posts.join(', ')}`)
  const notas = texto(l.notas, 1500)
  const nota = [notas, extra.join(' · ')].filter(Boolean).join('\n').slice(0, 2000) || null

  return {
    ok: true,
    valor: {
      linha,
      chave_origem,
      username,
      igId,
      registo: {
        chave_origem,
        nome,
        email,
        telefone,
        instagram_handle: username,
        origem: (texto(l.origem, 60) ?? (username ? 'instagram' : 'importacao')).toLowerCase(),
        // Nasce sempre lead: um negócio não nasce a meio do percurso (validarNegocioNovo).
        estado: 'lead',
        nota,
        etiquetas,
      },
    },
  }
}

/**
 * Lê o ficheiro inteiro e separa: linhas válidas, duplicados dentro do próprio ficheiro, erros.
 * A deduplicação dentro do ficheiro segue a regra: primeiro o id, depois o username.
 */
export function prepararImportacao(json: unknown): {
  validas: LinhaImportada[]
  duplicadosNoFicheiro: number
  erros: ErroImportacao[]
  erroGeral?: string
} {
  const lista = extrairLeads(json)
  if (!lista) return { validas: [], duplicadosNoFicheiro: 0, erros: [], erroGeral: 'Não encontrei a lista de leads no JSON.' }
  if (lista.length > MAX_LINHAS_IMPORTACAO) {
    return {
      validas: [],
      duplicadosNoFicheiro: 0,
      erros: [],
      erroGeral: `São ${lista.length} linhas; o máximo por importação é ${MAX_LINHAS_IMPORTACAO}. Divide o ficheiro.`,
    }
  }
  const validas: LinhaImportada[] = []
  const erros: ErroImportacao[] = []
  const ids = new Set<string>()
  const chaves = new Set<string>()
  let duplicadosNoFicheiro = 0
  lista.forEach((bruto, i) => {
    const r = linhaParaNegocio(bruto, i + 1)
    if (!r.ok) {
      erros.push(r.erro)
      return
    }
    const v = r.valor
    if ((v.igId && ids.has(v.igId)) || chaves.has(v.chave_origem)) {
      duplicadosNoFicheiro++
      return
    }
    if (v.igId) ids.add(v.igId)
    chaves.add(v.chave_origem)
    validas.push(v)
  })
  return { validas, duplicadosNoFicheiro, erros }
}

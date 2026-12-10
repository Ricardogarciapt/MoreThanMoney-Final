import type { Ferramenta } from '@/lib/mcp/ferramentas'
import {
  ANALISES, VISIBILIDADES, apagarVideo, capaDoFrame, chaveApi, codigoEmbed, criarColecao, cortarVideo, editarVideo,
  enviarDeUrl, enviarLegendas, iniciarAnalise, juntarAColecao, lerColecao, lerVideo, listarColecoes, listarLegendas,
  listarVideos, pesquisar, resultadoAnalise, resumo, tirarDaColecao, transcricaoDoVideo, MUSE_BASE,
  type Analise, type Visibilidade,
} from './cliente'

/**
 * Ferramentas da muse.ai (skiv.com) para o Claude e para os agentes.
 *
 * · `FERRAMENTAS_MUSEAI_LEITURA` entra em lib/mcp/ferramentas.ts: os 12 agentes do Dashboard, o /api/mcp e o
 *   back-office passam a ver a videoteca (listar, ler, pesquisar, código de embed). Só leitura.
 * · `FERRAMENTAS_MUSEAI` (leitura + escrita) é o conector próprio /api/mcp/museai.
 *   Enviar, editar, cortar e organizar fica sempre «não listado» por omissão.
 *   Pôr público ou apagar exige `confirmar: true`, depois de o Ricardo aprovar.
 */

const s = (v: unknown) => String(v ?? '').trim()
const n = (v: unknown) => Number(v)
const vis = (v: unknown, omissao?: Visibilidade): Visibilidade | undefined =>
  VISIBILIDADES.includes(v as Visibilidade) ? (v as Visibilidade) : omissao
const obrig = (v: unknown, nome: string) => {
  const t = s(v)
  if (!t) throw new Error(`falta ${nome}`)
  return t
}
function exigeConfirmar(args: Record<string, unknown>, o_que: string) {
  if (args.confirmar !== true) throw new Error(`${o_que} é visível ou irreversível: mostra ao Ricardo e repete com confirmar=true.`)
}

const p = (props: Record<string, unknown>, req: string[] = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false })
const SVID = { type: 'string', description: 'ID curto do vídeo (svid), ex. VBdrD8v' }
const FID = { type: 'string', description: 'ID do ficheiro (fid), vem em museai_videos/museai_video' }
const VIS = { type: 'string', enum: VISIBILIDADES, description: 'private | hidden | password | unlisted | public' }
const CONF = { type: 'boolean', description: 'true só depois de o Ricardo aprovar' }

export const FERRAMENTAS_MUSEAI_LEITURA: Ferramenta[] = [
  {
    nome: 'museai_estado',
    descricao: 'Diz se a muse.ai (skiv.com) está ligada e quantos vídeos há. Começa por aqui.',
    esquema: p({}),
    correr: async () => {
      if (!(await chaveApi())) return { ligada: false, falta: 'chave da API em /admin/museai (ou env MUSEAI_API_KEY)' }
      const v = await listarVideos()
      return { ligada: true, api: MUSE_BASE, videos: v.length, aProcessar: v.filter((x) => x.ingesting).length }
    },
  },
  {
    nome: 'museai_videos',
    descricao: 'Lista os vídeos da conta muse.ai do Ricardo (mais recentes primeiro): título, svid, duração, visibilidade, visualizações, página e embed.',
    esquema: p({ limite: { type: 'number', description: 'por omissão 30' }, procurar: { type: 'string', description: 'filtra pelo título' } }),
    correr: async (a) => {
      const q = s(a.procurar).toLowerCase()
      const todos = (await listarVideos())
        .filter((v) => !q || `${v.title ?? ''} ${v.filename ?? ''}`.toLowerCase().includes(q))
        .sort((x, y) => (y.tcreated ?? 0) - (x.tcreated ?? 0))
      return { total: todos.length, videos: todos.slice(0, Math.min(n(a.limite) || 30, 200)).map(resumo) }
    },
  },
  {
    nome: 'museai_video',
    descricao: 'Detalhe de um vídeo (inclui se ainda está a processar, legendas e o código de embed pronto a colar numa página ou aula).',
    esquema: p({ svid: SVID }, ['svid']),
    correr: async (a) => {
      const svid = obrig(a.svid, 'svid')
      const v = await lerVideo(svid)
      const legendas = await listarLegendas(svid).catch(() => ({}))
      return { ...resumo(v), descricao: v.description, largura: v.width, altura: v.height, legendas, codigoEmbed: codigoEmbed(svid, v.title) }
    },
  },
  {
    nome: 'museai_pesquisar',
    descricao: 'Pesquisa DENTRO dos vídeos (o que se diz, texto no ecrã, objetos). Útil para achar o momento certo para um reel ou aula.',
    esquema: p({ q: { type: 'string' } }, ['q']),
    correr: async (a) => await pesquisar(obrig(a.q, 'q')),
  },
  {
    nome: 'museai_colecoes',
    descricao: 'Lista as coleções (pastas) da muse.ai, ou o conteúdo de uma com scid.',
    esquema: p({ scid: { type: 'string' } }),
    correr: async (a) => (s(a.scid) ? await lerColecao(s(a.scid)) : await listarColecoes()),
  },
  {
    nome: 'museai_embed',
    descricao: 'Código <iframe> responsivo de um vídeo da muse.ai, para páginas do site, aulas do LMS ou landings.',
    esquema: p({ svid: SVID, titulo: { type: 'string' } }, ['svid']),
    correr: async (a) => ({ codigo: codigoEmbed(obrig(a.svid, 'svid'), s(a.titulo) || 'Vídeo') }),
  },
]

const ESCRITA: Ferramenta[] = [
  {
    nome: 'museai_enviar',
    descricao:
      'Envia um vídeo para a muse.ai a partir de um URL https (mp4 do site, Supabase Storage, motor de vídeo, project-files publicados). ' +
      'Fica NÃO LISTADO por omissão. Máx. 500 MB. Devolve svid, página e embed. A muse.ai processa uns minutos (aProcessar=true).',
    esquema: p({ url: { type: 'string' }, titulo: { type: 'string' }, descricao: { type: 'string' }, colecao: { type: 'string', description: 'scid' }, visibilidade: VIS, confirmar: CONF }, ['url']),
    correr: async (a) => {
      const v = vis(a.visibilidade, 'unlisted')
      if (v === 'public') exigeConfirmar(a, 'Publicar um vídeo')
      return resumo(await enviarDeUrl({ url: obrig(a.url, 'url'), titulo: s(a.titulo) || undefined, descricao: s(a.descricao) || undefined, colecao: s(a.colecao) || undefined, visibilidade: v }))
    },
  },
  {
    nome: 'museai_editar',
    descricao: 'Muda título, descrição, visibilidade ou domínios onde o embed pode tocar (ex. ["morethanmoney.pt"]). Pôr public exige confirmar=true.',
    esquema: p({ fid: FID, titulo: { type: 'string' }, descricao: { type: 'string' }, visibilidade: VIS, dominios: { type: 'array', items: { type: 'string' } }, confirmar: CONF }, ['fid']),
    correr: async (a) => {
      const v = vis(a.visibilidade)
      if (v === 'public') exigeConfirmar(a, 'Pôr o vídeo público')
      const dados = {
        ...(s(a.titulo) ? { title: s(a.titulo) } : {}),
        ...(a.descricao !== undefined ? { description: s(a.descricao) } : {}),
        ...(v ? { visibility: v } : {}),
        ...(Array.isArray(a.dominios) ? { domains: (a.dominios as unknown[]).map(s).filter(Boolean) } : {}),
      }
      if (!Object.keys(dados).length) throw new Error('nada para mudar')
      await editarVideo(obrig(a.fid, 'fid'), dados)
      return { ok: true, mudou: Object.keys(dados) }
    },
  },
  {
    nome: 'museai_capa',
    descricao: 'Põe como capa o frame do segundo indicado.',
    esquema: p({ fid: FID, segundo: { type: 'number' } }, ['fid', 'segundo']),
    correr: async (a) => {
      await capaDoFrame(obrig(a.fid, 'fid'), n(a.segundo) || 0)
      return { ok: true }
    },
  },
  {
    nome: 'museai_cortar',
    descricao: 'Cria um clip novo (não listado) a partir de um vídeo: início e fim em segundos. Bom para tirar reels/shorts de aulas e lives.',
    esquema: p({ svid: SVID, inicio: { type: 'number' }, fim: { type: 'number' }, titulo: { type: 'string' }, descricao: { type: 'string' } }, ['svid', 'inicio', 'fim']),
    correr: async (a) => {
      const inicio = n(a.inicio)
      const fim = n(a.fim)
      if (!(fim > inicio && inicio >= 0)) throw new Error('fim tem de ser maior que início')
      return await cortarVideo({ svid: obrig(a.svid, 'svid'), inicio, fim, titulo: s(a.titulo) || undefined, descricao: s(a.descricao) || undefined, visibilidade: 'unlisted' })
    },
  },
  {
    nome: 'museai_colecao_criar',
    descricao: 'Cria uma coleção (pasta) não listada; opcionalmente dentro de outra (pai).',
    esquema: p({ nome: { type: 'string' }, pai: { type: 'string' } }, ['nome']),
    correr: async (a) => await criarColecao(obrig(a.nome, 'nome'), 'unlisted', s(a.pai) || undefined),
  },
  {
    nome: 'museai_colecao_mexer',
    descricao: 'Junta (acao=juntar) ou tira (acao=tirar) um vídeo de uma coleção.',
    esquema: p({ scid: { type: 'string' }, svid: SVID, acao: { type: 'string', enum: ['juntar', 'tirar'] } }, ['scid', 'svid', 'acao']),
    correr: async (a) => {
      const scid = obrig(a.scid, 'scid')
      const svid = obrig(a.svid, 'svid')
      await (a.acao === 'tirar' ? tirarDaColecao(scid, svid) : juntarAColecao(scid, svid))
      return { ok: true }
    },
  },
  {
    nome: 'museai_legendas',
    descricao: 'Envia legendas SRT ou VTT para um vídeo (ex. PT e EN das aulas).',
    esquema: p({ svid: SVID, conteudo: { type: 'string' }, nome: { type: 'string', description: 'ex. Português' }, formato: { type: 'string', enum: ['srt', 'vtt'] } }, ['svid', 'conteudo', 'nome']),
    correr: async (a) => await enviarLegendas(obrig(a.svid, 'svid'), obrig(a.conteudo, 'conteudo'), obrig(a.nome, 'nome'), a.formato === 'vtt' ? 'vtt' : 'srt'),
  },
  {
    nome: 'museai_transcricao',
    descricao: 'Transcrição automática de um vídeo já alojado na muse.ai (para legendas, artigos de blog, descrições de YouTube e posts).',
    esquema: p({ svid: SVID }, ['svid']),
    correr: async (a) => await transcricaoDoVideo(obrig(a.svid, 'svid')),
  },
  {
    nome: 'museai_analisar',
    descricao:
      'Análise da muse.ai sobre um ficheiro por URL: speech (transcrição), sounds (fala/música/silêncio), faces, actions, scenes. ' +
      'Sem id: arranca o trabalho e devolve id. Com id: lê o resultado (status=done). Pode gastar créditos da muse.ai.',
    esquema: p({ tipo: { type: 'string', enum: ANALISES }, url: { type: 'string' }, id: { type: 'string' } }, ['tipo']),
    correr: async (a) => {
      const tipo = (ANALISES as readonly string[]).includes(s(a.tipo)) ? (s(a.tipo) as Analise) : 'speech'
      if (s(a.id)) return await resultadoAnalise(tipo, s(a.id))
      return await iniciarAnalise(tipo, obrig(a.url, 'url'))
    },
  },
  {
    nome: 'museai_apagar',
    descricao: 'Apaga um vídeo da muse.ai. Irreversível: só com confirmar=true depois de o Ricardo aprovar.',
    esquema: p({ fid: FID, confirmar: CONF }, ['fid']),
    correr: async (a) => {
      exigeConfirmar(a, 'Apagar um vídeo')
      await apagarVideo(obrig(a.fid, 'fid'))
      return { ok: true }
    },
  },
]

export const FERRAMENTAS_MUSEAI: Ferramenta[] = [...FERRAMENTAS_MUSEAI_LEITURA, ...ESCRITA]
export const ferramentaMuseai = (nome: string) => FERRAMENTAS_MUSEAI.find((f) => f.nome === nome)

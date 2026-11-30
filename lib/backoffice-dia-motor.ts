import type { SupabaseClient } from '@supabase/supabase-js'
import type { EstadoPipeline } from '@/lib/backoffice-vista'
import { ESTADO_PIPELINE_NOME } from '@/lib/backoffice-vista'
import { PAPEL_NOME, type Papel } from '@/lib/backoffice-papeis'
import {
  PAPEL_DO_ESTADO,
  cadenciaDoEstado,
  TECTO_SOCIAL_DIARIO,
  chaveTarefaDoDia,
  chaveTarefaSocial,
  tectoDoPapel,
  diaEmLisboa,
  ehDiaUtil,
  encherODia,
  estadoEstaVivo,
  precisaAccao,
  precisaEscalar,
  prioridade,
  proximaAccao,
  type Cadencia,
  type MedidaDeEstado,
} from '@/lib/backoffice-dia-regras'
import { ingerirLeads, type Ingerido } from '@/lib/backoffice-dia-ingestao'
import { tarefasParaArrumar, type TarefaParaArrumar } from '@/lib/backoffice-dia-arrumar'
import { RASCUNHOS_POR_PESSOA, redigirRascunho } from '@/lib/backoffice-dia-mensagem'
import { chamadasParaHoje } from '@/lib/captacao-hot-calls-leitura'
import { chaveTarefaChamada } from '@/lib/captacao-hot-calls'

/**
 * O MOTOR DO DIA — o que transforma um pipeline parado em trabalho começado.
 *
 * Corre uma vez por manhã e faz, por esta ordem:
 *
 *   1. INGERE  — pega em quem está à espera nas fontes e põe no pipeline (ver `…-ingestao`).
 *   2. MEDE    — vê quanto tempo os negócios GANHOS levaram em cada estado. É daqui que sai a
 *                cadência, e é isto que faz o sistema ser evolutivo em vez de ter números fixos
 *                escritos por mim num dia em que não sabia nada sobre este negócio.
 *   3. DECIDE  — pontua cada negócio vivo, escolhe o que cabe no dia de cada pessoa e escreve a
 *                tarefa com o que fazer e PORQUÊ HOJE.
 *   4. ESCALA  — o que está encravado há três cadências vai ao team leader, uma vez só.
 *   5. AVISA   — cada pessoa recebe o seu resumo. Quem não tiver Telegram vê no backoffice.
 *
 * A FRONTEIRA QUE NÃO SE ATRAVESSA
 * Este motor NÃO fala com clientes. Prepara trabalho para pessoas; quem escreve ao cliente é a
 * pessoa. Isso é deliberado: um sistema que manda mensagens sozinho a cem pessoas por dia acaba
 * sempre da mesma maneira — alguém recebe a mensagem errada no momento errado e perde-se um
 * cliente que já estava ganho, ou queima-se um número de telefone que levou meses a conquistar.
 * A IA aqui redige e propõe; nunca envia.
 */

export interface ResultadoDoDia {
  dia: string
  ligado: boolean
  saltouPorSerFimDeSemana?: boolean
  ingestao: Ingerido[]
  cadencias: Array<{ estado: EstadoPipeline; dias: number; fonte: Cadencia['fonte'] }>
  tarefasCriadas: number
  escalados: number
  pessoasAvisadas: number
  socialCriadas: number
  chamadasCriadas: number
  semResponsavel: number
  /** Tarefas velhas canceladas nesta passagem (substituídas, de negócios fechados, radar velho). */
  arrumadas?: number
  avisos: string[]
  /** Só no ensaio: o dia inteiro, pessoa a pessoa, para se poder ver antes de ligar. */
  plano?: Array<{
    pessoa: string
    tarefas: Array<{
      titulo: string
      porque: string
      papel: Papel
      prioridade: number
      escalar: boolean
      rascunho: string | null
    }>
  }>
}

interface NegocioVivo {
  id: string
  nome: string
  estado: EstadoPipeline
  nota: string | null
  origem: string | null
  pack_previsto: string | null
  atualizado_em: string
  prospector_id: string | null
  setter_id: string | null
  closer_id: string | null
  team_leader_id: string | null
}

const COLUNA_DO_PAPEL: Record<Papel, string | null> = {
  prospector: 'prospector_id',
  setter: 'setter_id',
  closer: 'closer_id',
  team_leader: 'team_leader_id',
  afiliado: null,
}

function diasDesde(iso: string, agora: Date): number {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return 0
  return Math.max(0, Math.floor((agora.getTime() - t) / 86_400_000))
}

// ── 2. A MEDIÇÃO — de onde vem a cadência ────────────────────────────────────

/**
 * Quanto tempo é que os negócios GANHOS passaram em cada estado.
 *
 * Mede-se pelos ganhos e não por todos de propósito: a média de todos inclui os que apodreceram, e
 * aprender com eles ensinaria o sistema a ser lento. Aprende-se com quem ganhou.
 *
 * Usa-se a MEDIANA e não a média porque um negócio que esteve dois meses parado num estado e
 * fechou na mesma puxa uma média inteira para cima — e nós queremos o comportamento típico, não o
 * excepcional.
 */
export async function medirCadencias(db: SupabaseClient): Promise<MedidaDeEstado[]> {
  const { data: ganhos } = await db
    .from('vendas_negocios')
    .select('id')
    .eq('estado', 'ganho')
    .order('fechado_em', { ascending: false })
    .limit(300)

  const ids = (ganhos ?? []).map((r) => String((r as { id: string }).id))
  if (!ids.length) return []

  const { data: eventos } = await db
    .from('vendas_negocio_eventos')
    .select('negocio_id, de, para, em')
    .in('negocio_id', ids)
    .order('em', { ascending: true })

  // Para cada negócio, o tempo entre entrar num estado e sair dele.
  const porEstado = new Map<string, number[]>()
  const entrada = new Map<string, { estado: string; em: number }>()

  for (const r of eventos ?? []) {
    const e = r as { negocio_id: string; de: string | null; para: string; em: string }
    const t = Date.parse(e.em)
    if (!Number.isFinite(t)) continue
    const anterior = entrada.get(e.negocio_id)
    if (anterior && anterior.estado === e.de) {
      const dias = Math.max(0, (t - anterior.em) / 86_400_000)
      const lista = porEstado.get(anterior.estado) ?? []
      lista.push(dias)
      porEstado.set(anterior.estado, lista)
    }
    entrada.set(e.negocio_id, { estado: e.para, em: t })
  }

  const medidas: MedidaDeEstado[] = []
  for (const [estado, lista] of porEstado) {
    if (!estadoEstaVivo(estado)) continue
    const ordenada = [...lista].sort((a, b) => a - b)
    const meio = Math.floor(ordenada.length / 2)
    const mediana =
      ordenada.length % 2 ? ordenada[meio] : (ordenada[meio - 1] + ordenada[meio]) / 2
    medidas.push({ estado, diasMedianos: mediana, amostra: ordenada.length })
  }
  return medidas
}

// ── Quem faz o quê ───────────────────────────────────────────────────────────

/**
 * Quem tem cada papel, e por que ordem se distribui.
 *
 * Distribuição à vez (round-robin) e não «o primeiro que aparecer»: sem isto, a mesma pessoa
 * apanhava sempre tudo e as outras nunca teriam nada — que é a forma mais rápida de uma equipa
 * deixar de acreditar no sistema.
 */
async function quemTemCadaPapel(db: SupabaseClient): Promise<Map<Papel, string[]>> {
  const { data } = await db
    .from('backoffice_papeis')
    .select('user_id, papel, atribuido_at')
    .is('retirado_at', null)
    .order('atribuido_at', { ascending: true })

  const mapa = new Map<Papel, string[]>()
  for (const r of data ?? []) {
    const p = r as { user_id: string; papel: string }
    const papel = p.papel as Papel
    const lista = mapa.get(papel) ?? []
    if (!lista.includes(p.user_id)) lista.push(p.user_id)
    mapa.set(papel, lista)
  }
  return mapa
}

/**
 * O responsável por este negócio, neste estado.
 *
 * Se já houver alguém na coluna do papel, é essa pessoa — nunca se rouba um negócio a quem já o
 * está a trabalhar. Só quando está vazio é que se atribui, e aí à vez.
 */
function responsavelPor(
  n: NegocioVivo,
  papel: Papel,
  porPapel: Map<Papel, string[]>,
  contador: Map<Papel, number>,
): string | null {
  const coluna = COLUNA_DO_PAPEL[papel]
  if (coluna) {
    const jaTem = (n as unknown as Record<string, string | null>)[coluna]
    if (jaTem) return jaTem
  }
  const candidatos = porPapel.get(papel) ?? []
  if (candidatos.length) {
    const i = contador.get(papel) ?? 0
    contador.set(papel, i + 1)
    return candidatos[i % candidatos.length]
  }

  /**
   * NINGUÉM TEM ESTE PAPEL — cai no team leader.
   *
   * Hoje (25/09) a equipa tem dois afiliados e um team leader, e mais ninguém: não há um único
   * setter, closer ou prospector nomeado. Sem esta saída, o motor olhava para cem leads, não
   * encontrava a quem os dar, e não fazia nada — silencioso, a parecer avariado, enquanto o
   * trabalho continuava a não ser feito.
   *
   * O team leader é o destino certo porque é quem pode fazer as duas coisas que isto exige:
   * trabalhar o negócio agora, ou nomear alguém para o fazer. E o resultado do motor conta
   * quantas caíram aqui (`semResponsavel`), para que a falta de equipa apareça como um número em
   * vez de se esconder num pipeline calado.
   */
  const lideres = porPapel.get('team_leader') ?? []
  if (!lideres.length) return null
  const j = contador.get('team_leader') ?? 0
  contador.set('team_leader', j + 1)
  return lideres[j % lideres.length]
}

// ── O motor ──────────────────────────────────────────────────────────────────

/**
 * A EXPANSÃO SOCIAL — o radar do Instagram vira trabalho de quem prospecta.
 *
 * O `lead-radar` recolhe publicações do nicho todos os dias e há 477 à espera. Até hoje só eram
 * visíveis em `/admin/social/radar`, que é ferramenta do Ricardo: a equipa não lhes chegava, e por
 * isso a expansão social dependia de ele próprio se lembrar de lá ir.
 *
 * Não são negócios — são publicações, e um negócio precisa de uma pessoa. Por isso entram como
 * tarefas soltas, com o link e a razão pela qual aquela publicação foi escolhida.
 *
 * A chave NÃO leva a data: cada publicação trabalha-se uma vez e nunca mais. Comentar duas vezes
 * no mesmo post é pior do que não comentar.
 */
async function trabalhoSocial(
  db: SupabaseClient,
  dia: string,
  porPapel: Map<Papel, string[]>,
  contador: Map<Papel, number>,
): Promise<number> {
  const prospectores = porPapel.get('prospector') ?? porPapel.get('team_leader') ?? []
  if (!prospectores.length) return 0

  const quantos = TECTO_SOCIAL_DIARIO * prospectores.length
  const { data: pendentes } = await db
    .from('ig_radar_prospetos')
    .select('id, permalink, hashtag, pontuacao, porque')
    .eq('estado', 'pendente')
    .order('pontuacao', { ascending: false })
    .limit(quantos * 3)

  if (!pendentes?.length) return 0

  const chaves = pendentes.map((r) => chaveTarefaSocial(String((r as { id: string }).id)))
  const { data: jaFeitas } = await db.from('vendas_tarefas').select('chave').in('chave', chaves)
  const feitas = new Set((jaFeitas ?? []).map((r) => String((r as { chave: string }).chave)))

  const linhas = pendentes
    .filter((r) => !feitas.has(chaveTarefaSocial(String((r as { id: string }).id))))
    .slice(0, quantos)
    .map((r, i) => {
      const p = r as { id: string; permalink: string | null; hashtag: string | null; pontuacao: number | null; porque: string | null }
      const dono = prospectores[i % prospectores.length]
      return {
        chave: chaveTarefaSocial(String(p.id)),
        titulo: `Interagir: ${p.hashtag ? `#${p.hashtag}` : 'publicação do radar'}`,
        descricao:
          `${p.porque ?? 'Publicação do nicho com boa tracção.'}` +
          (p.pontuacao != null ? ` (pontuação ${p.pontuacao})` : '') +
          (p.permalink ? `\n${p.permalink}` : ''),
        responsavel_id: dono,
        negocio_id: null,
        papel: 'prospector',
        prazo: dia,
        estado: 'aberta',
      }
    })

  if (!linhas.length) return 0
  const { error, count } = await db
    .from('vendas_tarefas')
    .upsert(linhas, { onConflict: 'chave', ignoreDuplicates: true, count: 'exact' })
  if (error) throw new Error(error.message)
  void contador
  return count ?? linhas.length
}

export interface OpcoesDoDia {
  /** Corre sem escrever nada. Serve para ver o que ACONTECERIA antes de ligar o motor a sério. */
  ensaio?: boolean
  /** Quem avisa as pessoas. Fora daqui para o motor poder ser corrido sem mandar mensagens. */
  avisar?: (chatId: string, texto: string) => Promise<void>
  /** Salta a redacção dos rascunhos. Serve para contar o trabalho sem gastar chamadas ao modelo. */
  semRascunhos?: boolean
  /**
   * Corre mesmo ao fim-de-semana.
   *
   * A regra de não preparar o dia ao sábado existe para o motor não DESPEJAR trabalho sozinho
   * quando ninguém o pediu — na segunda-feira a pessoa abriria três dias acumulados e fechava o
   * separador. Uma execução à mão, pedida por alguém que está a olhar, não é isso. Continua a ser
   * preciso pedi-la de propósito, e é por isso que esta opção existe em vez de a regra
   * simplesmente não existir.
   */
  aindaQueFimDeSemana?: boolean
  agora?: Date
}

export async function correrDia(
  db: SupabaseClient,
  opcoes: OpcoesDoDia = {},
): Promise<ResultadoDoDia> {
  const agora = opcoes.agora ?? new Date()
  const dia = diaEmLisboa(agora)
  const avisos: string[] = []

  const base: ResultadoDoDia = {
    dia,
    ligado: true,
    ingestao: [],
    cadencias: [],
    tarefasCriadas: 0,
    escalados: 0,
    pessoasAvisadas: 0,
    socialCriadas: 0,
    chamadasCriadas: 0,
    semResponsavel: 0,
    avisos,
  }

  // Ao fim-de-semana não se prepara o dia de ninguém. Ver `ehDiaUtil` e `aindaQueFimDeSemana`.
  if (!ehDiaUtil(dia) && !opcoes.aindaQueFimDeSemana) return { ...base, saltouPorSerFimDeSemana: true }

  // 1. INGERIR
  base.ingestao = opcoes.ensaio ? [] : await ingerirLeads(db)

  // 2. MEDIR
  const medidas = await medirCadencias(db)

  // 3. DECIDIR
  const { data: vivosRaw } = await db
    .from('vendas_negocios')
    .select(
      'id, nome, estado, nota, origem, pack_previsto, atualizado_em, prospector_id, setter_id, closer_id, team_leader_id',
    )
    .not('estado', 'in', '("ganho","perdido")')
    .order('atualizado_em', { ascending: true })
    .limit(1000)

  const vivos = (vivosRaw ?? []) as unknown as NegocioVivo[]

  // Quantas vezes já se tocou em cada negócio — é isto que faz a mensagem mudar de tom.
  const toques = new Map<string, number>()
  if (vivos.length) {
    const { data: tarefasAntigas } = await db
      .from('vendas_tarefas')
      .select('negocio_id')
      .in('negocio_id', vivos.map((v) => v.id))
      .not('chave', 'is', null)
    for (const r of tarefasAntigas ?? []) {
      const id = String((r as { negocio_id: string }).negocio_id)
      toques.set(id, (toques.get(id) ?? 0) + 1)
    }
  }

  const cadenciaPorEstado = new Map<EstadoPipeline, Cadencia>()
  const porPapel = await quemTemCadaPapel(db)
  const contador = new Map<Papel, number>()

  interface Planeada {
    negocio: NegocioVivo
    papel: Papel
    responsavel: string
    prioridade: number
    diasParado: number
    titulo: string
    porque: string
    pedidoIA: string
    escalar: boolean
    rascunho?: string
  }

  const planeadas: Planeada[] = []

  for (const n of vivos) {
    if (!estadoEstaVivo(n.estado)) continue
    const papel = PAPEL_DO_ESTADO[n.estado]
    if (!papel) continue

    let cad = cadenciaPorEstado.get(n.estado)
    if (!cad) {
      cad = cadenciaDoEstado(n.estado, medidas)
      cadenciaPorEstado.set(n.estado, cad)
    }

    const diasParado = diasDesde(n.atualizado_em, agora)
    const jaTocado = (toques.get(n.id) ?? 0) > 0
    if (!precisaAccao(diasParado, cad.dias, jaTocado)) continue

    // Conta-se ANTES de atribuir: o que interessa saber é quantos negócios precisam de um papel
    // que ninguém desempenha. Se ficasse a zero por o team leader ter apanhado tudo, a falta de
    // equipa desaparecia dos números — e é justamente o que o Ricardo precisa de ver.
    if (!(porPapel.get(papel) ?? []).length) base.semResponsavel++

    const responsavel = responsavelPor(n, papel, porPapel, contador)
    if (!responsavel) continue

    const acc = proximaAccao(n.estado, toques.get(n.id) ?? 0)
    planeadas.push({
      negocio: n,
      papel,
      responsavel,
      prioridade: prioridade({
        estado: n.estado,
        diasParado,
        cadenciaDias: cad.dias,
        packPrevisto: n.pack_previsto,
        origem: n.origem,
      }),
      diasParado,
      titulo: `${acc.titulo} — ${n.nome}`,
      porque: `${acc.porque} (${ESTADO_PIPELINE_NOME[n.estado]}, parado há ${diasParado}d)`,
      pedidoIA: acc.pedidoIA,
      escalar: precisaEscalar(diasParado, cad.dias),
    })
  }

  base.cadencias = [...cadenciaPorEstado.entries()].map(([estado, c]) => ({
    estado,
    dias: c.dias,
    fonte: c.fonte,
  }))

  // Cortar pelo tecto de cada pessoa. Ver `TECTO_DIARIO`: uma lista impossível não se cumpre.
  const porPessoa = new Map<string, Planeada[]>()
  for (const p of planeadas) {
    const lista = porPessoa.get(p.responsavel) ?? []
    lista.push(p)
    porPessoa.set(p.responsavel, lista)
  }

  /**
   * O que cada pessoa já tem de hoje, em fracção de dia.
   *
   * Lê-se das tarefas ABERTAS com prazo de hoje, e usa-se o `papel` que ficou gravado em cada uma
   * para saber quanto custou. Uma tarefa já feita não conta: o dia dela abriu espaço.
   */
  const ocupadoDe = new Map<string, number>()
  if (porPessoa.size) {
    const { data: jaTem } = await db
      .from('vendas_tarefas')
      .select('responsavel_id, papel')
      .in('responsavel_id', [...porPessoa.keys()])
      .eq('prazo', dia)
      .eq('estado', 'aberta')
    for (const r of jaTem ?? []) {
      const t = r as { responsavel_id: string; papel: string | null }
      const custo = 1 / Math.max(1, tectoDoPapel((t.papel as Papel) ?? 'setter'))
      ocupadoDe.set(t.responsavel_id, (ocupadoDe.get(t.responsavel_id) ?? 0) + custo)
    }
  }

  const aEscrever: Planeada[] = []
  for (const [pessoa, lista] of porPessoa) {
    // `encherODia` e não um tecto fixo: sem setters nem closers nomeados, a mesma pessoa cobre
    // três papéis no mesmo dia, e cada tipo de tarefa custa-lhe um tempo diferente.
    const doDia = encherODia(lista, ocupadoDe.get(pessoa) ?? 0)
    porPessoa.set(pessoa, doDia)
    aEscrever.push(...doDia)
  }

  /**
   * OS RASCUNHOS — só para os primeiros de cada pessoa.
   *
   * Ver `RASCUNHOS_POR_PESSOA`: redigir a lista toda custa uma chamada ao modelo por tarefa, todos
   * os dias, e a maioria nunca seria lida. Redigem-se os que vão mesmo ser feitos a seguir.
   *
   * Em sequência e não em paralelo de propósito: um jorro de chamadas simultâneas ao modelo
   * apanha limites de ritmo, e o que falha aqui não falha sozinho — leva o dia inteiro atrás.
   */
  if (!opcoes.semRascunhos) {
    for (const [, lista] of porPessoa) {
      for (const p of lista.slice(0, RASCUNHOS_POR_PESSOA)) {
        p.rascunho = await redigirRascunho(
          {
            nome: p.negocio.nome,
            estado: p.negocio.estado,
            origem: p.negocio.origem,
            packPrevisto: p.negocio.pack_previsto,
            nota: p.negocio.nota ?? null,
            diasParado: p.diasParado,
          },
          p.pedidoIA,
        )
      }
    }
  }

  if (opcoes.ensaio) {
    return {
      ...base,
      tarefasCriadas: aEscrever.length,
      escalados: aEscrever.filter((p) => p.escalar).length,
      plano: [...porPessoa.entries()].map(([pessoa, lista]) => ({
        pessoa,
        tarefas: lista.map((p) => ({
          titulo: p.titulo,
          porque: p.porque,
          papel: p.papel,
          prioridade: p.prioridade,
          escalar: p.escalar,
          rascunho: p.rascunho ?? null,
        })),
      })),
    }
  }

  // Escrever as tarefas. A chave impede repetidos se isto correr duas vezes no mesmo dia.
  if (aEscrever.length) {
    const linhas = aEscrever.map((p) => ({
      chave: chaveTarefaDoDia(p.negocio.id, dia),
      titulo: p.titulo,
      descricao: p.porque,
      responsavel_id: p.responsavel,
      negocio_id: p.negocio.id,
      papel: p.papel,
      prazo: dia,
      estado: 'aberta',
      rascunho: p.rascunho ?? null,
    }))
    const { error, count } = await db
      .from('vendas_tarefas')
      .upsert(linhas, { onConflict: 'chave', ignoreDuplicates: true, count: 'exact' })
    if (error) avisos.push(`tarefas: ${error.message}`)
    else base.tarefasCriadas = count ?? linhas.length
  }

  // Depois de escrever as de hoje, as de ontem do mesmo negócio ficam substituídas (ver `…-arrumar`).
  try {
    base.arrumadas = await arrumarTarefas(db, dia)
  } catch (e) {
    avisos.push(`arrumar: ${e instanceof Error ? e.message : String(e)}`)
  }

  /**
   * QUEM RECEBE A TAREFA PASSA A SER O DONO DO NEGÓCIO.
   *
   * Sem isto, o motor atribuía a TAREFA a uma pessoa e deixava o NEGÓCIO sem dono — e o pipeline
   * filtra por participação. Resultado medido hoje: 97 negócios, zero com vendedor, e um afiliado
   * ou setter a abrir o backoffice e a ver uma lista vazia com «cria um negócio».
   *
   * E havia um impasse por cima disso: para alguém se pôr como setter num lead, o lead tem de lhe
   * aparecer; e só aparece a quem já lá está. Um negócio sem dono não aparecia a ninguém, logo
   * ninguém se podia atribuir a ele. Ficava invisível para sempre.
   *
   * A regra que resolve é a mais simples e a mais honesta: quem o motor escolheu para fazer o
   * trabalho é quem fica responsável. Não se rouba nada a ninguém — só se escreve na coluna do
   * papel quando ela está VAZIA (o `responsavelPor` já respeita quem lá está).
   */
  if (aEscrever.length) {
    const porColuna = new Map<string, string[]>()
    for (const p of aEscrever) {
      const coluna = COLUNA_DO_PAPEL[p.papel]
      if (!coluna) continue
      const atual = (p.negocio as unknown as Record<string, string | null>)[coluna]
      if (atual) continue // já tem dono: não se mexe
      const chave = `${coluna}:${p.responsavel}`
      const lista = porColuna.get(chave) ?? []
      lista.push(p.negocio.id)
      porColuna.set(chave, lista)
    }
    for (const [chave, ids] of porColuna) {
      const corte = chave.indexOf(':')
      const coluna = chave.slice(0, corte)
      const pessoa = chave.slice(corte + 1)
      const { error } = await db
        .from('vendas_negocios')
        .update({ [coluna]: pessoa })
        .in('id', ids)
        .is(coluna, null) // corrida: se alguém se atribuiu entretanto, é essa pessoa que vale
      if (error) avisos.push(`atribuição ${coluna}: ${error.message}`)
    }
  }

  // 3b. EXPANSÃO SOCIAL
  try {
    base.socialCriadas = await trabalhoSocial(db, dia, porPapel, contador)
  } catch (e) {
    avisos.push(`social: ${e instanceof Error ? e.message : String(e)}`)
  }

  /**
   * 3c. AS CHAMADAS QUENTES.
   *
   * O radar do Instagram tem 570 linhas e zero pessoas — são publicações, e a API não devolve o
   * autor numa pesquisa por hashtag. Quem existe mesmo, com número e com motivo, está na rede de
   * IBs (92 telefones), no pipeline (15) e nos perfis (16). É daí que sai a lista de chamadas.
   *
   * Vão para quem fecha: uma chamada não é um toque de mensagem, é uma conversa que se prepara.
   */
  try {
    const paraLigar = await chamadasParaHoje(db)
    const quemLiga = porPapel.get('closer') ?? porPapel.get('setter') ?? porPapel.get('team_leader') ?? []
    if (paraLigar.length && quemLiga.length) {
      const chaves = paraLigar.map((c) => chaveTarefaChamada(c.telefone, dia))
      const { data: jaFeitas } = await db.from('vendas_tarefas').select('chave').in('chave', chaves)
      const feitas = new Set((jaFeitas ?? []).map((r) => String((r as { chave: string }).chave)))

      const linhas = paraLigar
        .filter((c) => !feitas.has(chaveTarefaChamada(c.telefone, dia)))
        .map((c, i) => ({
          chave: chaveTarefaChamada(c.telefone, dia),
          titulo: `Ligar a ${c.nome} — ${c.telefone}`,
          // O motivo vai na descrição e não no título: é o que a pessoa lê ANTES de marcar o
          // número, e é o que faz a chamada não ser adiada.
          descricao: c.motivo,
          responsavel_id: quemLiga[i % quemLiga.length],
          negocio_id: null,
          papel: 'closer',
          prazo: dia,
          estado: 'aberta',
        }))

      if (linhas.length) {
        const { error, count } = await db
          .from('vendas_tarefas')
          .upsert(linhas, { onConflict: 'chave', ignoreDuplicates: true, count: 'exact' })
        if (error) avisos.push(`chamadas: ${error.message}`)
        else base.chamadasCriadas = count ?? linhas.length
      }
    }
  } catch (e) {
    avisos.push(`chamadas: ${e instanceof Error ? e.message : String(e)}`)
  }

  // 4. ESCALAR — uma linha só para o team leader, com o que está encravado.
  const encravados = aEscrever.filter((p) => p.escalar)
  base.escalados = encravados.length

  // 5. AVISAR
  if (opcoes.avisar && porPessoa.size) {
    const { data: contactos } = await db
      .from('backoffice_contactos')
      .select('user_id, telegram_chat_id, avisos_ligados')
      .in('user_id', [...porPessoa.keys()])

    const canal = new Map<string, string>()
    for (const r of contactos ?? []) {
      const c = r as { user_id: string; telegram_chat_id: string | null; avisos_ligados: boolean }
      if (c.avisos_ligados && c.telegram_chat_id) canal.set(c.user_id, c.telegram_chat_id)
    }

    for (const [pessoa, lista] of porPessoa) {
      const chat = canal.get(pessoa)
      if (!chat || !lista.length) continue
      try {
        await opcoes.avisar(chat, textoDoDia(lista, dia))
        base.pessoasAvisadas++
      } catch (e) {
        avisos.push(`aviso a ${pessoa}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
  }

  return base
}

/**
 * O resumo que a pessoa recebe de manhã.
 *
 * Três tarefas e não a lista toda. A lista toda está no backoffice; o que chega ao telemóvel é o
 * que faz a pessoa começar — e ninguém começa a olhar para doze linhas. O total vai no fim para
 * ninguém pensar que são só três.
 */
export function textoDoDia(
  lista: ReadonlyArray<{ titulo: string; porque: string; papel: Papel; escalar: boolean }>,
  dia: string,
): string {
  const topo = [...lista].slice(0, 3)
  const linhas = topo.map((p, i) => `${i + 1}. <b>${p.titulo}</b>\n   ${p.porque}`)
  const encravados = lista.filter((p) => p.escalar).length

  return [
    `<b>O teu dia — ${dia}</b>`,
    `${PAPEL_NOME[lista[0].papel]} · ${lista.length} ${lista.length === 1 ? 'tarefa' : 'tarefas'}`,
    '',
    ...linhas,
    '',
    encravados ? `⚠️ ${encravados} parado(s) há demasiado tempo — vê primeiro esses.` : '',
    `O resto está em backoffice.morethanmoney.pt`,
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * Cancela (nunca apaga) as tarefas abertas que já não são trabalho: ver `lib/backoffice-dia-arrumar.ts`.
 * Devolve quantas cancelou. Também se pode correr à mão pela rota do motor.
 */
export async function arrumarTarefas(db: SupabaseClient, dia: string): Promise<number> {
  const { data, error } = await db
    .from('vendas_tarefas')
    .select('id, chave, negocio_id, prazo, vendas_negocios(estado)')
    .eq('estado', 'aberta')
    .limit(10000)
  if (error) throw new Error(error.message)
  const tarefas: TarefaParaArrumar[] = (data ?? []).map((r) => {
    const x = r as { id: string; chave: string | null; negocio_id: string | null; prazo: string | null; vendas_negocios?: { estado?: string } | Array<{ estado?: string }> | null }
    const n = Array.isArray(x.vendas_negocios) ? x.vendas_negocios[0] : x.vendas_negocios
    return { id: x.id, chave: x.chave, negocio_id: x.negocio_id, prazo: x.prazo, estadoDoNegocio: n?.estado ?? null }
  })
  const cancelar = tarefasParaArrumar(tarefas, dia)
  const agora = new Date().toISOString()
  let total = 0
  for (const motivo of ['substituida', 'negocio_fechado', 'radar_velho'] as const) {
    const ids = [...cancelar].filter(([, m]) => m === motivo).map(([id]) => id)
    for (let i = 0; i < ids.length; i += 200) {
      const lote = ids.slice(i, i + 200)
      const { error: e2, count } = await db
        .from('vendas_tarefas')
        .update({ estado: 'cancelada', atualizado_em: agora }, { count: 'exact' })
        .in('id', lote)
        .eq('estado', 'aberta')
      if (e2) throw new Error(e2.message)
      total += count ?? lote.length
    }
  }
  return total
}

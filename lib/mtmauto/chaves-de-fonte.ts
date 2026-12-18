/**
 * A CHAVE com que uma estratégia aparece no registo de sinais.
 *
 * `mtmcopy_signal_tracking` tem duas colunas que parecem a mesma coisa e não são:
 *
 *   · `source_key`   — QUEM produziu o sinal: `premium`, `sensei`, `goldkiller`, `mtmscanner`…
 *   · `channel_slug` — ONDE ele foi publicado: `premium-ideas`, `sensei-scanner`, `cripto-perps`…
 *
 * São vocabulários diferentes e nenhum valor de um existe no outro. Medir desempenho é uma
 * pergunta sobre QUEM produziu, por isso a chave certa é sempre a `source_key` — e foi
 * confundi-las que pôs o retrato de todas as fontes T2T a zeros: o ecrã pedia `premium` e a
 * consulta procurava-o em `channel_slug`, onde está escrito `premium-ideas`.
 *
 * O mapa vive aqui e só aqui. Existia copiado em dois módulos, e as cópias já tinham divergido:
 * uma conhecia os dois nomes de uma fonte, a outra só um — a mesma estratégia media-se diferente
 * conforme o ecrã que a perguntava.
 *
 * Cada slug pode ter MAIS DO QUE UMA chave. Não é indecisão: são nomes que a mesma fonte teve
 * ao longo do tempo, e as linhas antigas ficaram gravadas com o nome antigo. Descartá-las era
 * apagar o passado da estratégia de cada vez que ela muda de nome.
 */

const ALIASES: Record<string, string[]> = {
  'premium-ouro': ['premium'],
  sensei: ['sensei'],
  Goldkiller: ['goldkiller'],
  'mtm-scanner': ['mtmscanner'],
  // A Aurum Flow publica nos perpétuos de cripto. O slug passou a `aurum-flow` a 2026-09-14.
  'aurum-flow': ['aurum'],
  // Alias do slug antigo da Aurum Flow — remover depois de 2026-10-14 (30 dias após 2026-09-14).
  'golden-moves': ['aurum'],
}

/**
 * Todas as chaves por que uma estratégia pode ter sido gravada.
 *
 * `fonte_mtm` ganha ao mapa quando existe: é o campo que o admin preenche à mão e é ele que
 * manda quando alguém decidiu explicitamente por onde a estratégia se mede.
 */
export function chavesDaFonte(slug: string, fonteMtm?: string | null): string[] {
  if (fonteMtm) return [fonteMtm]
  return ALIASES[slug] ?? [slug]
}

/**
 * Fontes que só se reconhecem pelo CANAL (18/12).
 *
 * O Trendshot grava `source_key = NULL` (o atribuidor só conhece «ideias-trendshot», que não existe)
 * e a Premium II grava `premium`, a mesma chave do Premium antigo. Pela `source_key` saíam zeros
 * (Trendshot) ou números misturados (Premium II). Para estas, mede-se pelo canal onde publicam.
 */
const CANAIS_DA_FONTE: Record<string, string[]> = {
  'sinais-trendshot': ['sinais-trendshot'],
  'mtm-auto-trendshot': ['sinais-trendshot'],
  trendshot: ['sinais-trendshot'],
  'sinais-premium-ii': ['sinais-premium-ii'],
  'mtm-auto-premium-ii': ['sinais-premium-ii'],
  'premium-ii': ['sinais-premium-ii'],
  'sinais-defy': ['sinais-defy'],
  'mtm-auto-defy': ['sinais-defy'],
  defy: ['sinais-defy'],
}

/** Canais por onde a fonte se mede, ou `null` quando se mede pela `source_key`. */
export function canaisDaFonte(fonte: string): string[] | null {
  return CANAIS_DA_FONTE[fonte] ?? null
}

/** A chave PRINCIPAL — a que se mostra e se escreve. As outras só servem para ler o passado. */
export function chaveDaFonte(slug: string, fonteMtm?: string | null): string {
  return chavesDaFonte(slug, fonteMtm)[0]
}

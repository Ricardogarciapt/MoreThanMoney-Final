/**
 * O QUE ACONTECE SOZINHO DEPOIS DE UMA MENSAGEM SAIR (30/11/2026).
 *
 * Antes, depois de enviar pelo modal, o setter ainda fazia três toques à mão: riscar a tarefa,
 * mudar o negócio de «lead» para «contactado» e pegar no lead da bolsa para ninguém lhe escrever
 * outra vez. Cinquenta leads por dia são 150 toques que não vendem nada. Agora o envio faz os três.
 *
 * Esta função é pura: decide, não escreve. A rota `contactar` aplica, com as guardas da base.
 */
import { papelParaPegar, COLUNA_DO_PAPEL_BOLSA, estaSemDono, type DonosDoNegocio } from '@/lib/backoffice-bolsa'
import type { Papel } from '@/lib/backoffice-papeis'

export interface DepoisDoEnvio {
  /** Novo estado do negócio, ou null se fica como está. Só «lead» avança: um envio é um contacto. */
  novoEstado: 'contactado' | null
  /** Coluna onde quem enviou fica inscrito, se o lead não tinha dono. */
  colunaParaPegar: string | null
  papelAoPegar: Papel | null
}

export function depoisDoEnvio(n: DonosDoNegocio & { estado: string }, papeis: readonly Papel[]): DepoisDoEnvio {
  const novoEstado = n.estado === 'lead' ? 'contactado' : null
  if (!estaSemDono(n)) return { novoEstado, colunaParaPegar: null, papelAoPegar: null }
  // Quem envia a 1.ª mensagem a um lead cru tanto pode ser o prospector (que o abre) como o setter
  // (que o vai trabalhar a seguir, em «contactado»). Tenta-se o papel do momento de agora e depois o
  // do estado em que o negócio fica — sempre pela regra da bolsa, a mesma do botão «Pegar».
  const papel = papelParaPegar(n.estado, papeis) ?? (novoEstado ? papelParaPegar(novoEstado, papeis) : null)
  const coluna = papel ? COLUNA_DO_PAPEL_BOLSA[papel] : null
  return { novoEstado, colunaParaPegar: coluna, papelAoPegar: coluna ? papel : null }
}

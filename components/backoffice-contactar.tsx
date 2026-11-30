'use client'

/**
 * POR ONDE SE FALA COM ESTA PESSOA — os botões que abrem o canal já com o destino.
 *
 * Não é decoração: é a diferença entre «ligar ao João» e ligar ao João. Sem isto, quem trabalha o
 * lead lê o nome, abre o pipeline noutro separador, procura o negócio, copia o número, abre o
 * WhatsApp e cola. Seis passos por lead, cinquenta vezes ao dia — e é por isso que não se faz.
 *
 * A DECISÃO DE QUE CANAL MOSTRAR NÃO É DAQUI: vem de `lib/vendas/abordagem.ts`, que é pura e tem
 * guarda. Aqui só se desenha o que ela decidiu. Se a regra vivesse nos dois sítios, divergiriam —
 * e divergiriam no caso difícil, que é o único que importa.
 */
import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import { caminhos, type Canal, type PessoaDoNegocio } from '@/lib/vendas/abordagem'
import { ModalContactar } from './backoffice-contactar-modal'
import type { CanalDeContacto } from '@/lib/backoffice-contacto'

const ROTULO: Record<Canal, string> = {
  whatsapp: 'WhatsApp',
  telefone: 'Ligar',
  email: 'Email',
  telegram: 'Telegram',
  instagram: 'Instagram',
}

/**
 * Os canais da casa abrem um modal DENTRO do backoffice (30/11): a mensagem sai pela conta da
 * MoreThanMoney, nunca pelo telemóvel ou pelo Instagram de quem está a trabalhar o lead. Só o
 * telefone continua a ser `tel:` — ligar é do dispositivo.
 */
const CANAIS_DA_CASA: Canal[] = ['whatsapp', 'email', 'telegram', 'instagram']

export function Contactar({
  negocioId,
  pessoa,
  limite = 3,
  rascunho,
  tarefaId,
}: {
  negocioId: string
  pessoa: PessoaDoNegocio
  limite?: number
  rascunho?: string | null
  tarefaId?: string | null
}) {
  const vias = caminhos(pessoa).slice(0, limite)
  const [modal, setModal] = useState<CanalDeContacto | null>(null)
  const router = useRouter()
  const fechar = useCallback(() => setModal(null), [])
  const enviado = useCallback(() => {
    setModal(null)
    router.refresh()
  }, [router])

  /**
   * Sem canal nenhum NÃO se mostra um espaço vazio: diz-se o que falta. Um lead sem contacto é
   * trabalho de quem o criou, e enquanto ninguém o disser em voz alta ele fica no pipeline a
   * fingir que é trabalhável. A 01/10 havia um assim em 111.
   */
  if (!vias.length) {
    return (
      <p className="text-xs text-amber-400/90">
        Sem telefone, email, Telegram ou Instagram — não há por onde falar com esta pessoa.
      </p>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {vias.map((v) => {
        const botao = 'rounded-md border border-gray-700 px-2 py-1 text-[11.5px] text-gray-300 transition-colors hover:border-[#D2A63C] hover:text-[#D2A63C]'
        if (v.canal === 'telefone') {
          return (
            <a key={`${v.canal}-${v.destino}`} href={`tel:${v.destino.replace(/\s/g, '')}`} title={v.porque} className={botao}>
              Ligar
            </a>
          )
        }
        if (!CANAIS_DA_CASA.includes(v.canal)) return null
        return (
          <button key={`${v.canal}-${v.destino}`} type="button" title={v.porque} onClick={() => setModal(v.canal as CanalDeContacto)} className={botao}>
            {ROTULO[v.canal]}
          </button>
        )
      })}
      <span className="text-[11px] text-gray-600">{vias[0].destino}</span>
      {modal && (
        <ModalContactar negocioId={negocioId} canal={modal} pessoa={pessoa} onFechar={fechar} rascunho={rascunho} tarefaId={tarefaId} onEnviado={enviado} />
      )}
    </div>
  )
}

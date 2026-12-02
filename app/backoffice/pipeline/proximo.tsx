/**
 * O PRÓXIMO LEAD — o negócio que a pessoa tem de tratar agora, no topo do pipeline.
 *
 * PORQUE É QUE ISTO EXISTE
 * Ricardo (1/12): «tenho um lead no pipeline, é o lead seguinte, clico nele, decido». Antes disto a
 * pessoa tinha de ler a lista toda e escolher. Aqui aparece UM negócio, o primeiro da fila de trabalho
 * (lead → contactado → qualificado → marcado, pela ordem do funil), com o passo seguinte escrito e as
 * decisões a um clique: contactar agora, mover, ou abrir a ficha.
 *
 * NÃO DECIDE POR ELA. Mostra o passo que o guião dá (`sugestaoPara`) e deixa a decisão a quem trabalha.
 * A fechadura continua no servidor: `Contactar` e `Mover` mandam pedidos e o servidor responde 404 a
 * quem não participa no negócio.
 */
import { Contactar } from '@/components/backoffice-contactar'
import { Mover } from './mover'
import { ESTADO_PIPELINE_NOME, ehEstadoPipeline } from '@/lib/backoffice-vista'
import { avisoParado, diasParado, sugestaoPara } from '@/lib/backoffice-playbook'
import type { NegocioLinha } from '@/lib/backoffice-negocios'

export function ProximoLead({ negocio, base }: { negocio: NegocioLinha; base: string }) {
  if (!ehEstadoPipeline(negocio.estado)) return null
  const sugestao = sugestaoPara(negocio.estado)
  const aviso = avisoParado(diasParado(negocio.atualizado_em))

  return (
    <section className="rounded-xl border border-[#D2A63C]/50 bg-zinc-900/60 p-5 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-[#D2A63C]">Próximo lead</div>
        <div className="text-xs text-zinc-500">{ESTADO_PIPELINE_NOME[negocio.estado]}</div>
      </div>

      <div>
        <div className="text-lg font-semibold text-zinc-100">{negocio.nome || 'Sem nome'}</div>
        <div className="mt-1 text-xs text-zinc-500">
          {[negocio.origem, negocio.telefone, negocio.email].filter(Boolean).join(' · ') || 'Sem contacto registado'}
        </div>
      </div>

      <div className="space-y-1">
        <div className="text-sm font-medium text-zinc-200">{sugestao.passo}</div>
        <p className="text-xs leading-relaxed text-zinc-400">{sugestao.porque}</p>
        {aviso && <p className="text-xs text-amber-400">{aviso}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Contactar
          negocioId={negocio.id}
          pessoa={{
            nome: negocio.nome,
            telefone: negocio.telefone,
            email: negocio.email,
            telegram_id: negocio.telegram_id,
            telegram_username: negocio.telegram_username,
            instagram_handle: negocio.instagram_handle,
            estado: negocio.estado,
            pack_previsto: negocio.pack_previsto,
          }}
        />
        <Mover id={negocio.id} estado={negocio.estado} nome={negocio.nome} />
        <a
          href={`${base}?negocio=${negocio.id}`}
          className="rounded-md border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:border-[#D2A63C] hover:text-[#D2A63C]"
        >
          Abrir ficha
        </a>
      </div>
    </section>
  )
}

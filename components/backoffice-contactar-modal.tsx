'use client'

/**
 * O MODAL DE CONTACTO — escreve-se dentro do backoffice, pelas contas da casa.
 *
 * Abre a partir de qualquer botão de canal (pipeline, cartão, «Hoje»). Escolhe-se a mensagem (ou um
 * dos percursos), lê-se, corrige-se, e envia-se pela conta MoreThanMoney. Nada sai sem o clique
 * de «Enviar». Depois do envio, o servidor avança o negócio, inscreve quem enviou e fecha a tarefa.
 */
import { useEffect, useState } from 'react'
import { primeiraMensagem } from '@/lib/whatsapp/primeira-mensagem'
import {
  CONTA_DA_CASA,
  OPCOES_DE_MENSAGEM,
  ROTULO_CANAL,
  nomeVisivel,
  primeiroNomeVisivel,
  type CanalDeContacto,
} from '@/lib/backoffice-contacto'

export interface PessoaDoContacto {
  nome?: string | null
  telefone?: string | null
  email?: string | null
  telegram_username?: string | null
  instagram_handle?: string | null
  origem?: string | null
  interesse?: string | null
}

interface Props {
  negocioId: string
  canal: CanalDeContacto
  pessoa: PessoaDoContacto
  onFechar: () => void
  /** O rascunho que o motor do dia já escreveu para esta tarefa: abre-se já no texto, sem copiar e colar. */
  rascunho?: string | null
  /** A tarefa de «Hoje» de onde se abriu: o servidor fecha-a quando a mensagem sai. */
  tarefaId?: string | null
  /** Chamado depois de um envio bem-sucedido (a página volta a ler e a tarefa sai da lista). */
  onEnviado?: () => void
}

const IG_DA_CASA = 'https://instagram.com/morethanmoney.pt'

export function ModalContactar({ negocioId, canal, pessoa, onFechar, rascunho, tarefaId, onEnviado }: Props) {
  const ola = (() => {
    const p = primeiroNomeVisivel(pessoa)
    return p ? `Olá ${p}` : 'Olá'
  })()

  // A primeira opção é a mensagem de abertura certa para a origem (`primeiraMensagem`); as outras são percursos.
  const opcoes = [
    ...(rascunho?.trim() ? [{ id: 'rascunho', rotulo: 'Rascunho do dia', texto: rascunho.trim() }] : []),
    { id: 'primeira', rotulo: 'Primeira mensagem', texto: primeiraMensagem(pessoa as Parameters<typeof primeiraMensagem>[0]) },
    ...OPCOES_DE_MENSAGEM.map((o) => ({ id: o.id, rotulo: o.rotulo, texto: o.texto({ ola }) })),
  ]

  const [escolhida, setEscolhida] = useState<string>(opcoes[0].id)
  const [texto, setTexto] = useState<string>(opcoes[0].texto)
  const [a, setA] = useState(false)
  const [resultado, setResultado] = useState<{ ok: boolean; detalhe: string } | null>(null)
  // Só fica ligado quando a casa não pode enviar por Instagram (sem comentário nos últimos 7 dias).
  const [podeCopiar, setPodeCopiar] = useState(false)

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onFechar])

  function escolher(id: string) {
    const o = opcoes.find((x) => x.id === id)
    if (!o) return
    setEscolhida(id)
    setTexto(o.texto)
    setResultado(null)
    setPodeCopiar(false)
  }

  async function enviar() {
    setA(true)
    setResultado(null)
    setPodeCopiar(false)
    try {
      const r = await fetch(`/api/backoffice/negocios/${negocioId}/contactar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ canal, texto, ...(tarefaId ? { tarefa_id: tarefaId } : {}) }),
      })
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; detalhe?: string; error?: string; modo?: string }
      if (d.modo === 'copiar') {
        setPodeCopiar(true)
        setResultado({ ok: false, detalhe: d.detalhe ?? 'Não foi possível enviar daqui.' })
        return
      }
      const ok = Boolean(r.ok && d.ok)
      setResultado({ ok, detalhe: d.detalhe ?? d.error ?? 'Sem resposta do servidor.' })
      // Enviado: fecha-se sozinho e a lista volta a ler (a tarefa já está feita no servidor).
      if (ok && onEnviado) setTimeout(onEnviado, 1400)
    } catch {
      setResultado({ ok: false, detalhe: 'Sem ligação. Nada foi enviado — tenta outra vez.' })
    } finally {
      setA(false)
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setResultado({ ok: true, detalhe: 'Mensagem copiada. Abri o Instagram da casa: cola e envia de lá.' })
      window.open(IG_DA_CASA, '_blank', 'noopener')
    } catch {
      setResultado({ ok: false, detalhe: 'Não consegui copiar. Seleciona o texto e copia à mão.' })
    }
  }

  const destino = canal === 'whatsapp' ? pessoa.telefone : canal === 'email' ? pessoa.email : canal === 'telegram' ? pessoa.telegram_username : pessoa.instagram_handle

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Contactar por ${ROTULO_CANAL[canal]}`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      onClick={onFechar}
    >
      <div
        className="w-full max-w-lg space-y-4 rounded-t-2xl border border-white/[0.08] bg-zinc-950 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-500">Contactar · {ROTULO_CANAL[canal]}</p>
            <p className="mt-0.5 font-semibold text-white">{nomeVisivel(pessoa)}</p>
            <p className="text-xs text-zinc-500">
              {destino ? `${destino} · ` : ''}envia pela conta da casa: {CONTA_DA_CASA[canal]}
            </p>
          </div>
          <button type="button" onClick={onFechar} className="text-sm text-zinc-500 hover:text-zinc-200">
            fechar
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {opcoes.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => escolher(o.id)}
              className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                escolhida === o.id
                  ? 'border-[#D2A63C] bg-[#D2A63C]/15 text-[#E9C46A]'
                  : 'border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
              }`}
            >
              {o.rotulo}
            </button>
          ))}
        </div>

        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={6}
          className="w-full rounded-lg border border-zinc-800 bg-black/40 p-3 text-sm leading-relaxed text-zinc-200 focus:border-[#D2A63C] focus:outline-none"
          aria-label="Mensagem"
        />

        {resultado && (
          <p className={`text-xs ${resultado.ok ? 'text-emerald-400' : 'text-red-400'}`}>{resultado.detalhe}</p>
        )}

        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-zinc-600">Lê antes de enviar. Só sai quando carregas no botão.</p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canal === 'instagram' && podeCopiar && (
              <button
                type="button"
                onClick={() => void copiar()}
                disabled={a || !texto.trim()}
                className="rounded-md border border-[#D2A63C] px-3 py-2 text-sm text-[#E9C46A] disabled:opacity-40"
              >
                Copiar e abrir Instagram da casa
              </button>
            )}
            <button
              type="button"
              onClick={() => void enviar()}
              disabled={a || !texto.trim()}
              className="rounded-md bg-[#D2A63C] px-4 py-2 text-sm font-semibold text-black disabled:opacity-40"
            >
              {a ? 'A enviar…' : `Enviar por ${ROTULO_CANAL[canal]}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

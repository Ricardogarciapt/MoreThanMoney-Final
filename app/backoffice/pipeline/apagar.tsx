'use client'

/** Botão «Apagar lead» — só aparece ao administrador. Pede confirmação; apagar é de vez. */
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function ApagarNegocio({ id, nome, depois }: { id: string; nome: string | null; depois?: string }) {
  const router = useRouter()
  const [aApagar, setAApagar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function apagar() {
    if (!confirm(`Apagar de vez o lead «${nome ?? 'sem nome'}»? O histórico também desaparece.`)) return
    setAApagar(true)
    setErro(null)
    try {
      const r = await fetch(`/api/backoffice/negocios/${id}/apagar`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) return setErro(d?.error || 'Não consegui apagar.')
      if (depois) router.push(depois)
      else router.refresh()
    } catch {
      setErro('Sem ligação. Tenta outra vez.')
    } finally {
      setAApagar(false)
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={apagar}
        disabled={aApagar}
        className="rounded-md border border-red-900/60 px-2 py-1 text-xs text-red-400 hover:border-red-500 hover:text-red-300 disabled:opacity-50"
      >
        {aApagar ? 'a apagar…' : '🗑 Apagar lead'}
      </button>
      {erro && <span className="text-xs text-red-400">{erro}</span>}
    </span>
  )
}

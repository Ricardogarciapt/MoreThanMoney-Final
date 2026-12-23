'use client'

/**
 * IMPORTAR LEADS EM MASSA — só para o dono. Ficheiro JSON ou JSON colado, formato
 * `morethanmoney-backoffice-import-v1` (lib/vendas/importar-leads.ts). No fim diz quantos
 * negócios criou, quantos ignorou por já existirem e que linhas falharam, e porquê.
 */
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { PAPEL_NOME, PAPEIS, type Papel } from '@/lib/backoffice-papeis'

const CAMPO =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950/60 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-[#D2A63C] focus:outline-none'

interface Relatorio {
  total: number
  criados: number
  ignorados_duplicados: number
  erros: Array<{ linha: number; motivo: string }>
  aviso_historico?: string
}

export function ImportarLeads() {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')
  const [ficheiro, setFicheiro] = useState<string | null>(null)
  const [papel, setPapel] = useState<Papel | 'bolsa'>('bolsa')
  const [aImportar, setAImportar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null)
  const [, arrancar] = useTransition()

  async function lerFicheiro(f: File | undefined) {
    if (!f) return
    setErro(null)
    setRelatorio(null)
    setTexto(await f.text())
    setFicheiro(f.name)
  }

  async function importar() {
    setErro(null)
    setRelatorio(null)
    let json: unknown
    try {
      json = JSON.parse(texto)
    } catch {
      setErro('O JSON não é válido. Confirma o ficheiro ou o texto colado.')
      return
    }
    setAImportar(true)
    try {
      const r = await fetch('/api/backoffice/negocios/importar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ json, papel }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setErro(d?.error || 'A importação falhou.')
        return
      }
      setRelatorio(d as Relatorio)
      arrancar(() => router.refresh())
    } catch {
      setErro('Sem ligação. Tenta outra vez — os que já entraram não se duplicam.')
    } finally {
      setAImportar(false)
    }
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:border-[#D2A63C] hover:text-[#E9C46A]"
      >
        ⇪ Importar leads em massa (JSON)
      </button>
    )
  }

  return (
    <div id="importar-leads" className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#E9C46A]">Importar leads em massa</h3>
        <button type="button" onClick={() => setAberto(false)} className="text-xs text-zinc-500 hover:text-zinc-300">
          fechar
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        Formato <code>morethanmoney-backoffice-import-v1</code>: a lista de leads ou o ficheiro com ela em <code>leads</code>.
        Um negócio por lead; duplicados (mesmo instagram_user_id ou @) são ignorados. Nada do que existe é apagado ou alterado.
      </p>

      <label className="block text-xs text-zinc-400">
        Ficheiro JSON
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => lerFicheiro(e.target.files?.[0])}
          className="mt-1 block w-full text-xs text-zinc-300 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-zinc-200"
        />
      </label>
      {ficheiro && <p className="text-xs text-zinc-500">Lido: {ficheiro}</p>}

      <label className="block text-xs text-zinc-400">
        …ou cola o JSON
        <textarea
          name="json"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value)
            setFicheiro(null)
          }}
          rows={6}
          placeholder='{"formato":"morethanmoney-backoffice-import-v1","leads":[ … ]}'
          className={`${CAMPO} mt-1 font-mono text-xs`}
        />
      </label>

      <label className="block text-xs text-zinc-400">
        Quem fica com os negócios
        <select value={papel} onChange={(e) => setPapel(e.target.value as Papel | 'bolsa')} className={`${CAMPO} mt-1`}>
          <option value="bolsa">Bolsa (sem dono — a equipa pega pelo «Próximo lead»)</option>
          {PAPEIS.map((p) => (
            <option key={p} value={p}>
              Eu, como {PAPEL_NOME[p]}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        disabled={aImportar || !texto.trim()}
        onClick={importar}
        className="rounded-lg bg-[#D2A63C] px-4 py-2 text-sm font-semibold text-black disabled:opacity-50"
      >
        {aImportar ? 'a importar…' : 'Importar'}
      </button>

      {erro && <p className="text-sm text-red-400">{erro}</p>}

      {relatorio && (
        <div className="space-y-1 rounded-lg border border-zinc-800 p-3 text-sm">
          <p className="text-zinc-300">
            {relatorio.total} linhas · <span className="text-emerald-400">{relatorio.criados} criados</span> ·{' '}
            <span className="text-zinc-400">{relatorio.ignorados_duplicados} duplicados ignorados</span> ·{' '}
            <span className={relatorio.erros.length ? 'text-red-400' : 'text-zinc-400'}>{relatorio.erros.length} erros</span>
          </p>
          {relatorio.aviso_historico && <p className="text-xs text-amber-400">{relatorio.aviso_historico}</p>}
          {relatorio.erros.length > 0 && (
            <ul className="max-h-48 overflow-auto text-xs text-red-300">
              {relatorio.erros.map((e, i) => (
                <li key={i}>
                  Linha {e.linha}: {e.motivo}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

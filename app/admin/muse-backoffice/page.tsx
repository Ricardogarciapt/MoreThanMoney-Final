"use client"

import { useEffect, useState } from "react"

/**
 * LIGAR O MUSE AO BACK-OFFICE — gera o URL do conector com que o muse (ou outro agente MCP) trabalha
 * o pipeline como prospector, setter ou closer. Regras em lib/agentes/agente-externo.ts.
 */
const cx = "w-full rounded-lg border border-gray-700 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-[#D2A63C]"
const btn = "rounded-lg bg-[#D2A63C] px-5 py-2 font-semibold text-black disabled:opacity-40"

export default function LigarMuseBackoffice() {
  const [conector, setConector] = useState<boolean | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/admin/muse-backoffice", { cache: "no-store" })
      .then(async (r) => (r.ok ? setConector(Boolean((await r.json()).conector)) : setAviso("Este ecrã é só para o super admin.")))
      .catch(() => setAviso("Sem ligação."))
  }, [])

  const gerar = async () => {
    if (conector && !confirm("Gerar um URL novo desliga o antigo (o muse deixa de entrar até lhe dares o novo). Continuar?")) return
    setOcupado(true)
    setAviso(null)
    try {
      const r = await fetch("/api/admin/muse-backoffice", { method: "POST" })
      const j = await r.json()
      if (!r.ok || !j.ok) return setAviso(j.erro ?? "Falhou.")
      setUrl(j.url)
      setConector(true)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 text-white">
      <div>
        <h1 className="text-2xl font-bold text-[#E9C46A]">Ligar o muse ao back-office</h1>
        <p className="mt-1 text-sm text-gray-400">
          Com este conector o muse trabalha o Pipeline como prospector, setter ou closer: lê o pipeline, assume leads da bolsa,
          qualifica, muda etapas, cria tarefas e follow-ups, passa negócios a pessoas da equipa e contacta pelas contas da casa
          dentro das regras legais (o que não puder sair fica em rascunho).
        </p>
      </div>
      <section className="space-y-3 rounded-xl border border-[#D2A63C]/40 bg-black/40 p-4">
        <div className="text-sm text-gray-300">
          Estado: {conector === null ? "a ler…" : conector ? <b className="text-green-400">conector gerado</b> : <b className="text-amber-400">por gerar</b>}
        </div>
        <p className="text-xs text-gray-400">
          Gera o URL e põe-no no muse como conector MCP (ou em claude.ai → Definições → Conectores → Adicionar conector personalizado).
          O URL é a senha: não o partilhes.
        </p>
        <button onClick={gerar} disabled={ocupado || conector === null} className={btn}>
          {conector ? "Gerar URL novo" : "Gerar URL do conector"}
        </button>
        {url && (
          <div className="space-y-2">
            <input readOnly value={url} onFocus={(e) => e.target.select()} className={`${cx} font-mono text-xs`} />
            <button onClick={() => navigator.clipboard.writeText(url)} className="text-xs text-[#E9C46A] underline">Copiar</button>
            <p className="text-xs text-amber-400">Só aparece agora. Se o perderes, gera outro.</p>
          </div>
        )}
      </section>
      <section className="space-y-1 rounded-xl border border-gray-800 bg-black/40 p-4 text-xs text-gray-400">
        <div className="text-sm font-semibold text-[#E9C46A]">Ferramentas</div>
        <p>pipeline_retrato · pipeline_procurar · pipeline_ficha · pipeline_accao · pipeline_contactar</p>
        <p>Tudo o que faz fica no histórico de cada negócio e no registo dos agentes de vendas. Nunca apaga, nunca dá negócios por ganhos, e num negócio de uma pessoa da equipa só deixa notas.</p>
      </section>
      {aviso && <p className="text-sm text-[#E9C46A]">{aviso}</p>}
    </div>
  )
}

"use client"

/**
 * AS ENTRADAS POR CAMPANHA E FUNIL, no topo do módulo Formulários (30/11/2026). Leitura: quantos
 * contactos entraram por cada formulário, anúncio, funil ou canal, e quando entrou o último.
 */
import { useEffect, useState } from "react"

type Linha = { origem: string; rotulo: string; total: number; ultimo: string | null }

export default function FormulariosOrigens() {
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/backoffice/formularios/origens")
      .then((r) => r.json())
      .then((d) => (d.ok ? setLinhas(d.linhas) : setErro(d.error ?? "Não consegui ler as entradas.")))
      .catch(() => setErro("Sem ligação."))
  }, [])
  return (
    <section className="space-y-2 p-4">
      <h2 className="text-sm font-semibold text-zinc-200">Entradas por campanha e funil</h2>
      <p className="text-xs text-zinc-500">Os formulários de anúncios, do site e dos funis, contados pelo pipeline.</p>
      {erro && <p className="text-xs text-red-400">{erro}</p>}
      {!linhas && !erro && <p className="text-xs text-zinc-500">a ler…</p>}
      {linhas && (
        <table className="w-full text-left text-xs">
          <thead className="text-zinc-500">
            <tr><th className="py-1">Origem</th><th className="py-1">Contactos</th><th className="py-1">Último</th></tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.origem} className="border-t border-white/[0.05] text-zinc-300">
                <td className="py-1">{l.rotulo}</td>
                <td className="py-1">{l.total.toLocaleString("pt-PT")}</td>
                <td className="py-1 text-zinc-500">{l.ultimo ? new Date(l.ultimo).toLocaleDateString("pt-PT") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

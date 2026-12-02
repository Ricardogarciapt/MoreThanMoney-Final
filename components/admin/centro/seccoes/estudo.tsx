"use client"

import { useState } from "react"
import { useCentro, pedirCentro, Aviso, Azulejo, Painel, Tabela, th, td, Vazio, BotaoLer } from "../ui"

/** Resumo do painel do estudo (GET /api/admin/estudo-virtual). Tudo é SIMULAÇÃO. */
interface LinhaFase {
  fase: number; entraram: number; passaram: number; falharam: number; tempo_esgotado: number
  em_curso: number; taxa_passa_pct: number; mediana_dias_passar: number | null; dd_medio_pct: number
}
interface Estudo {
  aviso: string
  execucao: { id: string; criado_em: string; personas_n: number; sinais_n: number; fonte_sinais: string } | null
  chegaram_funded?: number
  porFase?: LinhaFase[]
  personas?: number
}

export default function SeccaoEstudo() {
  const [tipo, setTipo] = useState<"historico" | "forward">("historico")
  const { dados, erro, aCarregar, recarregar, lidoEm } = useCentro<Estudo>(`/api/admin/estudo-virtual${tipo === "forward" ? "?tipo=forward" : ""}`, 60_000)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function correr(acao: "correr" | "rotacao" | "forward") {
    setOcupado(true); setAviso(null)
    try {
      const r = await pedirCentro<{ ok: boolean; erro?: string }>("/api/admin/estudo-virtual", { method: "POST", body: { acao } })
      setAviso(r.data?.ok ? "Estudo gravado. Simulação: não se publica." : `Não correu: ${r.data?.erro ?? r.error ?? "erro"}`)
      recarregar()
    } catch (e) {
      setAviso(`Não correu: ${(e as Error).message}`)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="mr-auto flex gap-1">
          {(["historico", "forward"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTipo(t)} className={`rounded-md border px-2.5 py-1 text-xs ${tipo === t ? "border-[#D2A63C]/60 text-[#E9C46A]" : "border-white/10 text-zinc-400"}`}>
              {t === "historico" ? "Histórico" : "Em frente (ao vivo)"}
            </button>
          ))}
        </div>
        <BotaoLer onClick={recarregar} aCarregar={aCarregar} lidoEm={lidoEm} />
        <button type="button" disabled={ocupado} onClick={() => correr("correr")} className="rounded-md border border-[#D2A63C]/40 px-2.5 py-1 text-xs text-[#E9C46A] disabled:opacity-50">Correr estudo</button>
        <button type="button" disabled={ocupado} onClick={() => correr("rotacao")} className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 disabled:opacity-50">Rotação mensal</button>
        <button type="button" disabled={ocupado} onClick={() => correr("forward")} className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 disabled:opacity-50">Atualizar em frente</button>
      </div>
      <Aviso tom="aviso">Simulação com público virtual. Não é desempenho real, não é prova de resultados e não se publica como se fossem pessoas reais.</Aviso>
      {aviso && <Aviso tom="info">{aviso}</Aviso>}
      {erro && <Aviso tom="grave">{erro}</Aviso>}
      {!dados && !erro && <p className="text-[12px] text-zinc-500">A ler o estudo…</p>}
      {dados && !dados.execucao && <Vazio>{tipo === "forward" ? "O estudo em frente começa a 02/12/2026 e atualiza todas as madrugadas." : "Ainda não há estudo gravado. Usa «Correr estudo»."}</Vazio>}
      {dados?.execucao && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Azulejo rotulo="Personas" valor={String(dados.execucao.personas_n)} />
            <Azulejo rotulo="Sinais" valor={String(dados.execucao.sinais_n)} />
            <Azulejo rotulo="Chegaram ao patrocínio" valor={String(dados.chegaram_funded ?? 0)} />
            <Azulejo rotulo="Gravado" valor={new Date(dados.execucao.criado_em).toLocaleString("pt-PT")} />
          </div>
          <Painel titulo="Resultados por fase" sub={`Fonte: ${dados.execucao.fonte_sinais}`}>
            <Tabela>
              <thead><tr>
                <th className={th}>Fase</th><th className={th}>Entraram</th><th className={th}>Passaram</th>
                <th className={th}>Falharam</th><th className={th}>Tempo esgotado</th><th className={th}>Em curso</th>
                <th className={th}>Taxa de passagem</th><th className={th}>Mediana dias</th><th className={th}>DD médio</th>
              </tr></thead>
              <tbody>
                {(dados.porFase ?? []).map((l) => (
                  <tr key={l.fase}>
                    <td className={td}>{l.fase}</td><td className={td}>{l.entraram}</td><td className={td}>{l.passaram}</td>
                    <td className={td}>{l.falharam}</td><td className={td}>{l.tempo_esgotado}</td><td className={td}>{l.em_curso}</td>
                    <td className={td}>{l.taxa_passa_pct}%</td><td className={td}>{l.mediana_dias_passar ?? "—"}</td><td className={td}>{l.dd_medio_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </Painel>
        </>
      )}
    </div>
  )
}

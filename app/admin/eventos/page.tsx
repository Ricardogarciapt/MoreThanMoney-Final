"use client"

/**
 * /admin/eventos — controlo de vendas do MoreThanMoney Experience (27/02/2027).
 *
 * Lugares vendidos contra os 200, receita, vendas por bilhete, quantos entraram com o cupão
 * FounderMTM (oferta do Premium), contagem do Early Bird, encomendas e interessados da landing.
 * Só leitura: reembolsos e alterações fazem-se no Eventbrite.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ExternalLink, Loader2, RefreshCw, Ticket, Users, Euro, Timer, Gift } from "lucide-react"
import { euros } from "@/lib/eventos/experience"

type Venda = {
  id: string
  eventbrite_order_id: string | null
  nome: string | null
  email: string | null
  telefone: string | null
  bilhetes: Array<{ tipo: string; quantidade: number; valor: number }> | null
  quantidade: number
  valor_bruto: number
  cupao: string | null
  estado: string
  confirmado_whatsapp_em: string | null
  criado_em: string
}

type Dados = {
  evento: { capacidade: number; inicio: string; earlyBirdFim: string; eventbriteUrl: string; eventbriteId: string }
  eventbriteLigado: boolean
  resumo: { vendidos: number; receita: number; comCupao: number; lugaresLivres: number; interessados: number; premiumCompras: number; premiumResgatados: number }
  founder: Array<{ nome: string | null; email: string | null; telefone: string | null; comprouEm: string; codigo: string; resgatou: boolean; como: string | null; encomenda: string | null; resgatouEm: string | null }>
  porTipo: Record<string, { quantidade: number; valor: number }>
  classes: Array<{ id: string; name: string; quantity_total: number; quantity_sold: number; cost?: { major_value: string } | null; hidden?: boolean }>
  vendas: Venda[]
  interessados: Array<{ id: string; nome: string; telefone: string | null; email: string | null; bilhete_interesse: string | null; origem: string | null; consentimento: boolean; criado_em: string }>
}

const OURO = "#D2A63C"

function faltam(iso: string) {
  const ms = Date.parse(iso) - Date.now()
  if (ms <= 0) return "terminado"
  const d = Math.floor(ms / 86_400_000)
  const h = Math.floor((ms % 86_400_000) / 3_600_000)
  return `${d} d ${h} h`
}

export default function AdminEventosPage() {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState("")
  const [aCarregar, setACarregar] = useState(true)

  const carregar = useCallback(async () => {
    setACarregar(true)
    setErro("")
    try {
      const r = await fetch("/api/admin/eventos", { cache: "no-store" })
      if (r.status === 403) { setErro("Só administradores."); return }
      setDados(await r.json())
    } catch {
      setErro("Não foi possível carregar as vendas.")
    } finally {
      setACarregar(false)
    }
  }, [])

  useEffect(() => { carregar() }, [carregar])

  const ocupacao = useMemo(() => {
    if (!dados) return 0
    return Math.min(100, Math.round((dados.resumo.vendidos / dados.evento.capacidade) * 100))
  }, [dados])

  return (
    <div className="min-h-screen bg-[#0A0A0B] px-4 py-8 text-white md:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="rounded-lg border border-white/10 p-2 hover:bg-white/5"><ArrowLeft className="h-4 w-4" /></Link>
            <div>
              <h1 className="text-2xl font-bold">MoreThanMoney Experience</h1>
              <p className="text-sm text-white/50">27 de fevereiro de 2027 · controlo de vendas</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link href="/eventos" target="_blank" className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm hover:bg-white/5">Landing <ExternalLink className="h-3.5 w-3.5" /></Link>
            {dados?.evento.eventbriteUrl ? (
              <a href={dados.evento.eventbriteUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm hover:bg-white/5">Eventbrite <ExternalLink className="h-3.5 w-3.5" /></a>
            ) : null}
            <button onClick={carregar} className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold text-black" style={{ background: OURO }}>
              {aCarregar ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Atualizar
            </button>
          </div>
        </div>

        {erro ? <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">{erro}</p> : null}

        {dados ? (
          <>
            {!dados.eventbriteLigado ? (
              <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
                Sem EVENTBRITE_TOKEN na Vercel: os números abaixo vêm só das encomendas que o webhook já gravou.
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {[
                { icone: Ticket, rotulo: "Bilhetes vendidos", valor: `${dados.resumo.vendidos} / ${dados.evento.capacidade}` },
                { icone: Euro, rotulo: "Receita bruta", valor: euros(dados.resumo.receita) },
                { icone: Gift, rotulo: "FounderMTM resgatados", valor: `${dados.resumo.premiumResgatados} / ${dados.resumo.premiumCompras} Premium · ${dados.resumo.comCupao} bilhetes` },
                { icone: Users, rotulo: "Interessados", valor: String(dados.resumo.interessados) },
                { icone: Timer, rotulo: "Early Bird acaba em", valor: faltam(dados.evento.earlyBirdFim) },
              ].map((k) => (
                <div key={k.rotulo} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <k.icone className="mb-2 h-4 w-4" style={{ color: OURO }} />
                  <p className="text-xs text-white/50">{k.rotulo}</p>
                  <p className="mt-1 text-xl font-bold">{k.valor}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="mb-2 flex justify-between text-sm"><span>Ocupação</span><span>{ocupacao}% · {dados.resumo.lugaresLivres} lugares livres · evento em {faltam(dados.evento.inicio)}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full" style={{ width: `${ocupacao}%`, background: OURO }} /></div>
            </div>

            <h2 className="mb-2 mt-8 text-lg font-semibold">Por bilhete</h2>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-sm">
                <thead className="bg-white/[0.04] text-left text-white/60"><tr><th className="p-3">Bilhete</th><th className="p-3">Vendidos (Eventbrite)</th><th className="p-3">Lotação</th><th className="p-3">Gravados</th><th className="p-3">Receita</th></tr></thead>
                <tbody>
                  {(dados.classes.length ? dados.classes.map((c) => c.name) : Object.keys(dados.porTipo)).map((nome) => {
                    const c = dados.classes.find((x) => x.name === nome)
                    const t = dados.porTipo[nome]
                    return (
                      <tr key={nome} className="border-t border-white/5">
                        <td className="p-3">{nome}{c?.hidden ? <span className="ml-2 text-xs text-white/40">(escondido)</span> : null}</td>
                        <td className="p-3">{c ? c.quantity_sold : "—"}</td>
                        <td className="p-3">{c ? c.quantity_total : "—"}</td>
                        <td className="p-3">{t?.quantidade ?? 0}</td>
                        <td className="p-3">{euros(t?.valor ?? 0)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <h2 className="mb-2 mt-8 text-lg font-semibold">Encomendas ({dados.vendas.length})</h2>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-sm">
                <thead className="bg-white/[0.04] text-left text-white/60"><tr><th className="p-3">Quando</th><th className="p-3">Nome</th><th className="p-3">Contacto</th><th className="p-3">Bilhetes</th><th className="p-3">Valor</th><th className="p-3">Cupão</th><th className="p-3">Estado</th><th className="p-3">WhatsApp</th></tr></thead>
                <tbody>
                  {dados.vendas.length === 0 ? <tr><td colSpan={8} className="p-6 text-center text-white/40">Ainda sem encomendas.</td></tr> : null}
                  {dados.vendas.map((v) => (
                    <tr key={v.id} className="border-t border-white/5">
                      <td className="p-3 whitespace-nowrap">{new Date(v.criado_em).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" })}</td>
                      <td className="p-3">{v.nome}</td>
                      <td className="p-3 text-white/70">{v.email}<br />{v.telefone}</td>
                      <td className="p-3">{(v.bilhetes ?? []).map((b) => `${b.quantidade}× ${b.tipo}`).join(", ")}</td>
                      <td className="p-3">{euros(Number(v.valor_bruto || 0))}</td>
                      <td className="p-3">{v.cupao ?? "—"}</td>
                      <td className="p-3">{v.estado}</td>
                      <td className="p-3">{v.confirmado_whatsapp_em ? "confirmado" : "por enviar"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2 className="mb-1 mt-8 text-lg font-semibold">Cupão FounderMTM · Premium → bilhete ({dados.resumo.premiumResgatados} de {dados.resumo.premiumCompras})</h2>
            <p className="mb-2 text-xs text-white/50">Quem comprou o Premium pelo link da campanha e se já registou o bilhete VIP no Eventbrite. Liga pelo código do link do email; se a pessoa entrou por outro lado, pelo email ou telemóvel.</p>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-sm">
                <thead className="bg-white/[0.04] text-left text-white/60"><tr><th className="p-3">Comprou o Premium</th><th className="p-3">Nome</th><th className="p-3">WhatsApp / email</th><th className="p-3">Bilhete</th><th className="p-3">Como ligou</th><th className="p-3">Código</th></tr></thead>
                <tbody>
                  {dados.founder.length === 0 ? <tr><td colSpan={6} className="p-6 text-center text-white/40">Ainda ninguém comprou o Premium pelo link da campanha.</td></tr> : null}
                  {dados.founder.map((f) => (
                    <tr key={f.codigo} className="border-t border-white/5">
                      <td className="p-3 whitespace-nowrap">{new Date(f.comprouEm).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" })}</td>
                      <td className="p-3">{f.nome ?? "—"}</td>
                      <td className="p-3 text-white/70">{f.telefone ?? ""} {f.email ?? ""}</td>
                      <td className="p-3">{f.resgatou ? <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-300">Registado{f.resgatouEm ? ` · ${new Date(f.resgatouEm).toLocaleDateString("pt-PT")}` : ""}</span> : <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-300">Por registar</span>}</td>
                      <td className="p-3 text-white/60">{f.como ?? "—"}</td>
                      <td className="p-3 font-mono text-xs text-white/40">{f.codigo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2 className="mb-2 mt-8 text-lg font-semibold">Interessados da landing ({dados.interessados.length})</h2>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-sm">
                <thead className="bg-white/[0.04] text-left text-white/60"><tr><th className="p-3">Quando</th><th className="p-3">Nome</th><th className="p-3">WhatsApp / email</th><th className="p-3">Bilhete</th><th className="p-3">Origem</th><th className="p-3">Consentimento</th></tr></thead>
                <tbody>
                  {dados.interessados.length === 0 ? <tr><td colSpan={6} className="p-6 text-center text-white/40">Ainda ninguém.</td></tr> : null}
                  {dados.interessados.map((i) => (
                    <tr key={i.id} className="border-t border-white/5">
                      <td className="p-3 whitespace-nowrap">{new Date(i.criado_em).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" })}</td>
                      <td className="p-3">{i.nome}</td>
                      <td className="p-3 text-white/70">{i.telefone ?? ""} {i.email ?? ""}</td>
                      <td className="p-3">{i.bilhete_interesse ?? "—"}</td>
                      <td className="p-3">{i.origem ?? "—"}</td>
                      <td className="p-3">{i.consentimento ? "sim" : "não"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : aCarregar ? (
          <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin" style={{ color: OURO }} /></div>
        ) : null}
      </div>
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { tipoCurto } from '@/lib/mtmfunded/etiquetas'
import { PALAVRA_SEM_LOGIN } from '@/lib/mtmfunded/apagar-conta'
import { fmtDinheiro } from '@/lib/format/dinheiro'

/** O mínimo que o diálogo precisa de uma conta — o painel pessoal e o /admin passam o seu. */
export interface ContaParaApagar {
  id: string; tipo: string; login: string | null; servidor: string | null
  saldoInicial: number | null; capital?: number | null; equity?: number | null
  metricas: Record<string, unknown>; etiquetaDoDono: string | null
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between border-b border-zinc-900 py-2 text-sm last:border-0">
      <span className="text-zinc-500">{rotulo}</span>
      <span className="font-medium">{valor}</span>
    </div>
  )
}

function LinhasCapitalEquity({ conta }: { conta: ContaParaApagar }) {
  const equity = conta.equity ?? (typeof conta.metricas.equity === 'number' ? (conta.metricas.equity as number) : null)
  if (conta.capital == null && equity == null) return null
  return (
    <>
      <Linha rotulo="Capital" valor={fmtDinheiro(conta.capital, 'USD')} />
      <Linha rotulo="Equity" valor={fmtDinheiro(equity, 'USD')} />
    </>
  )
}

/**
 * APAGAR UMA CONTA — o diálogo que diz o que vai desaparecer antes de deixar apagar.
 *
 * Não é um `confirm()`. Primeiro pergunta-se ao servidor o que está pendurado na conta
 * (GET ?vista=apagar, que não apaga nada) e mostra-se: os bloqueios, o que vai junto e o que
 * fica. O botão só destranca depois de o admin escrever o LOGIN da conta à mão — escrever o
 * login é o que separa «carreguei sem ler» de «quis mesmo esta conta». Havendo bloqueios, não há
 * botão nenhum: recusa-se e explica-se, em vez de apagar meio.
 *
 * O admin é verificado no SERVIDOR (verifyAdminAccess na rota), nunca por este componente.
 */
export default function ModalApagarConta({ conta, aoFechar, aoApagar, onde = 'painel do torneio' }: {
  conta: ContaParaApagar
  aoFechar: () => void
  aoApagar: () => void
  /** Onde foi apagada — fica no motivo da auditoria. */
  onde?: string
}) {
  const [plano, setPlano] = useState<{
    pode: boolean; bloqueios: string[]; avisos: string[]
    arrasta: Array<{ tabela: string; quantas: number; nota: string }>
    confirmacaoEsperada: string
  } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [escrito, setEscrito] = useState('')
  const [aApagar, setAApagar] = useState(false)
  /**
   * A chave de idempotência, UMA por abertura do diálogo.
   *
   * Duplo clique ou rede que repete: a segunda tentativa devolve o que a primeira fez, em vez de
   * apagar duas vezes. Fixa por conta não servia — uma tentativa recusada (conta ainda viva) fica
   * gravada como «falhou» e a mesma chave nunca mais passava, nem depois de o bloqueio ser
   * resolvido. Abrir o diálogo outra vez é o que dá uma chave nova.
   */
  const [chave] = useState(() => `apagar-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const { getAccessToken } = await import('@/lib/auth-token')
        const tok = await getAccessToken()
        const r = await fetch(`/api/admin/mtmfunded/conta/${conta.id}?vista=apagar`, {
          headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store',
        })
        const j = await r.json().catch(() => ({}))
        if (!vivo) return
        if (!r.ok) throw new Error(j?.error || 'Não foi possível ler o que está ligado a esta conta')
        setPlano(j)
      } catch (e) {
        if (vivo) setErro(e instanceof Error ? e.message : 'Não foi possível ler o que está ligado a esta conta')
      }
    })()
    return () => { vivo = false }
  }, [conta.id])

  const esperado = plano?.confirmacaoEsperada || PALAVRA_SEM_LOGIN
  const destrancado = plano?.pode === true && escrito.trim() === esperado && !aApagar

  const apagar = async () => {
    if (!destrancado) return
    setAApagar(true)
    setErro(null)
    try {
      const { getAccessToken } = await import('@/lib/auth-token')
      const tok = await getAccessToken()
      const r = await fetch(`/api/admin/mtmfunded/conta/${conta.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({
          accao: 'apagar_conta',
          confirmacao: escrito.trim(),
          motivo: `apagada no ${onde}${conta.etiquetaDoDono ? ` (${conta.etiquetaDoDono})` : ''}`,
          chave,
        }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j?.error || 'Não foi possível apagar a conta')
      aoApagar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível apagar a conta')
      setAApagar(false)
    }
  }

  const nome = conta.etiquetaDoDono ?? `${tipoCurto(conta.tipo, conta.metricas)} · ${conta.login ?? 'a emitir'}`
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 sm:items-center">
      <div className="w-full max-w-lg rounded-2xl border border-red-500/30 bg-[#0A0B0E] p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div className="min-w-0">
            <h3 className="font-semibold text-red-400">Apagar esta conta</h3>
            <p className="mt-0.5 truncate text-sm text-zinc-300">{nome}</p>
          </div>
        </div>

        <div className="mt-4 space-y-1">
          <Linha rotulo="Login" valor={conta.login ?? 'a emitir'} />
          <Linha rotulo="Servidor" valor={conta.servidor ?? '—'} />
          <Linha rotulo="Saldo inicial" valor={conta.saldoInicial ? `${conta.saldoInicial.toLocaleString('pt-PT')} USD` : '—'} />
          <LinhasCapitalEquity conta={conta} />
        </div>

        {!plano && !erro && <p className="mt-4 text-sm text-zinc-500">A ver o que está ligado a esta conta…</p>}

        {plano && plano.bloqueios.length > 0 && (
          <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/[0.05] p-3">
            <p className="text-sm font-semibold text-amber-400">Esta conta não pode ser apagada agora</p>
            <ul className="mt-2 space-y-1.5 text-sm text-zinc-300">
              {plano.bloqueios.map((b, i) => <li key={i}>· {b}</li>)}
            </ul>
          </div>
        )}

        {plano && plano.pode && (
          <>
            <div className="mt-4">
              <p className="text-xs uppercase tracking-widest text-zinc-600">Desaparece com a conta</p>
              {plano.arrasta.length ? (
                <ul className="mt-2 space-y-1 text-sm text-zinc-300">
                  {plano.arrasta.map((a) => (
                    <li key={a.tabela}>· <span className="font-mono text-zinc-400">{a.quantas}</span> · {a.nota}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-zinc-500">Nada mais está ligado a esta conta.</p>
              )}
            </div>

            {plano.avisos.length > 0 && (
              <div className="mt-4">
                <p className="text-xs uppercase tracking-widest text-zinc-600">Fica como está</p>
                <ul className="mt-2 space-y-1 text-sm text-zinc-400">
                  {plano.avisos.map((a, i) => <li key={i}>· {a}</li>)}
                </ul>
              </div>
            )}

            <label className="mt-5 block">
              <span className="text-sm text-zinc-300">
                Escreve <span className="font-mono text-white">{esperado}</span> para destrancar
              </span>
              <input
                value={escrito}
                onChange={(e) => setEscrito(e.target.value)}
                autoComplete="off"
                className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-black/40 px-3 py-2.5 font-mono text-sm text-white outline-none focus:border-red-500"
              />
            </label>
          </>
        )}

        {erro && <p className="mt-4 text-sm text-red-400">{erro}</p>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button onClick={aoFechar} disabled={aApagar} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 disabled:opacity-40">
            Cancelar
          </button>
          {plano?.pode && (
            <button
              onClick={apagar}
              disabled={!destrancado}
              className="rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-30"
            >
              {aApagar ? 'A apagar…' : 'Apagar para sempre'}
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-zinc-600">
          Isto não tem volta, e fica registado na auditoria (quem apagou, o quê e quando). Para tirar
          a conta da frente sem a perder, usa «Fechar conta» no painel de admin.
        </p>
      </div>
    </div>
  )
}

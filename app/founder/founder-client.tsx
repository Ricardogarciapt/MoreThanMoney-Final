'use client'

/**
 * /founder — a rota corretora (17/12/2026). Mostra o que o MTM Founder dá, confirma se a pessoa
 * tem direito (conta validada numa corretora parceira + saldo mínimo) e abre o checkout de 35 €.
 * Os números vêm todos de lib/escada-precos.ts.
 */
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  BONUS_DEPOSITO_MAX_PCT,
  BONUS_DEPOSITO_PCT,
  CORRETORAS_PARCEIRAS,
  FOUNDER_PLAN_ID,
  MIN_DEPOSIT,
  NOME_FOUNDER,
  OFERTAS_PREMIUM,
  OFERTAS_VALOR_RESUMO,
  PRECO_FOUNDER,
  PRECO_PREMIUM,
} from '@/lib/escada-precos'

type Estado = 'a_ver' | 'sem_sessao' | 'ok' | 'sem_conta_validada' | 'saldo_abaixo'

const OURO = '#D2A63C'

export default function FounderClient() {
  const router = useRouter()
  const [estado, setEstado] = useState<Estado>('a_ver')
  const [aPagar, setAPagar] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) { setEstado('sem_sessao'); return }
      const r = await fetch('/api/founder/elegibilidade', { headers: { Authorization: `Bearer ${session.access_token}` } })
      const j = (await r.json().catch(() => ({}))) as { motivo?: Estado }
      setEstado(j.motivo ?? 'sem_conta_validada')
    })()
  }, [])

  const pagar = async () => {
    setErro('')
    setAPagar(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) { router.push('/login?redirect=/founder'); return }
      const r = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ planId: FOUNDER_PLAN_ID }),
      })
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string }
      if (j.url) { window.location.href = j.url; return }
      setErro(j.error || 'Não foi possível abrir o pagamento. Tenta outra vez.')
    } finally {
      setAPagar(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#0A0908] px-5 py-14 text-[#F3EEE2]">
      <div className="mx-auto max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.25em]" style={{ color: '#E9C46A' }}>Rota corretora</p>
        <h1 className="mt-2 font-['Anton',sans-serif] text-5xl uppercase leading-none md:text-6xl">
          {NOME_FOUNDER} <span style={{ color: OURO }}>· {PRECO_FOUNDER}</span>
        </h1>
        <p className="mt-4 text-lg text-white/75">
          Tens conta numa corretora parceira ({CORRETORAS_PARCEIRAS.join(' ou ')}) com pelo menos {MIN_DEPOSIT} € lá, sempre?
          Em vez dos {PRECO_PREMIUM} do Premium, pagas {PRECO_FOUNDER} e tens acesso a tudo, mais Mentoria VIP.
        </p>

        <div className="mt-8 rounded-2xl border-2 p-6" style={{ borderColor: OURO, background: 'linear-gradient(160deg, rgba(210,166,60,0.14), rgba(10,9,7,0.8))' }}>
          <p className="text-sm font-bold uppercase tracking-widest" style={{ color: '#E9C46A' }}>O que tens</p>
          <ul className="mt-3 space-y-2">
            {OFERTAS_PREMIUM.map((o) => (
              <li key={o.nome} className="flex justify-between gap-4 border-b border-white/10 pb-2 text-sm">
                <span>✓ {o.nome}{o.nota ? <span className="block text-xs text-white/50">{o.nota}</span> : null}</span>
                <span className="whitespace-nowrap font-semibold" style={{ color: '#E9C46A' }}>{o.valor}</span>
              </li>
            ))}
            <li className="flex justify-between gap-4 text-sm font-bold">
              <span>✓ Mentoria VIP</span><span style={{ color: '#E9C46A' }}>só no {NOME_FOUNDER}</span>
            </li>
          </ul>
          <p className="mt-3 text-xs text-white/50">Valor de referência das ofertas: {OFERTAS_VALOR_RESUMO}.</p>
          <p className="mt-2 text-sm text-white/70">
            E a corretora dá um bónus de depósito de {BONUS_DEPOSITO_PCT}% a {BONUS_DEPOSITO_MAX_PCT}% (condições da corretora). O teu dinheiro fica sempre na tua conta, em teu nome.
          </p>
        </div>

        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          {estado === 'a_ver' && <p className="text-white/60">A confirmar a tua conta…</p>}
          {estado === 'sem_sessao' && (
            <>
              <p>Entra na tua conta MTM para vermos se tens direito.</p>
              <Link href="/login?redirect=/founder" className="mt-4 inline-block rounded-full px-6 py-3 font-bold text-black" style={{ background: OURO }}>Entrar</Link>
            </>
          )}
          {estado === 'ok' && (
            <>
              <p className="font-semibold">✅ A tua conta na corretora está validada. Tens direito ao {NOME_FOUNDER}.</p>
              <button onClick={pagar} disabled={aPagar} className="mt-4 rounded-full px-6 py-3 font-bold text-black disabled:opacity-60" style={{ background: OURO }}>
                {aPagar ? 'A abrir…' : `Ativar por ${PRECO_FOUNDER}`}
              </button>
              <p className="mt-3 text-xs text-white/50">Tens de manter pelo menos {MIN_DEPOSIT} € na conta. Se o saldo descer, passa ao Premium normal.</p>
            </>
          )}
          {estado === 'saldo_abaixo' && (
            <p>A tua conta está validada, mas o saldo está abaixo de {MIN_DEPOSIT} €. Repõe o mínimo e volta aqui.</p>
          )}
          {estado === 'sem_conta_validada' && (
            <>
              <p className="font-semibold">Ainda não tens conta validada numa corretora parceira.</p>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-white/75">
                <li>Abre conta pelo nosso link e deposita pelo menos {MIN_DEPOSIT} €.</li>
                <li>Envia o teu UID ao bot da MTM no Telegram ou no WhatsApp para validarmos.</li>
                <li>Volta aqui e ativa o {NOME_FOUNDER}.</li>
              </ol>
              <div className="mt-4 flex flex-wrap gap-3">
                <a href="/abrir-conta?corretora=puprime" className="rounded-full px-5 py-3 text-sm font-bold text-black" style={{ background: OURO }}>Abrir conta PU Prime</a>
                <a href="/abrir-conta?corretora=tradequo" className="rounded-full px-5 py-3 text-sm font-bold text-black" style={{ background: OURO }}>Abrir conta TradeQuo</a>
                <a href="https://t.me/MoreThanMoney_aibot" className="rounded-full border border-white/20 px-5 py-3 text-sm font-semibold">Validar no Telegram</a>
              </div>
            </>
          )}
          {erro && <p className="mt-3 text-sm text-red-400">{erro}</p>}
        </div>

        <p className="mt-6 text-center text-sm text-white/60">
          Preferes sem corretora? <Link href="/upgrade" className="underline" style={{ color: '#E9C46A' }}>Premium a {PRECO_PREMIUM}</Link>. Quem já tem um pack mensal ou anual ativo mantém as suas condições.
        </p>
        <p className="mt-8 text-center text-xs text-white/40">
          Conteúdo educativo, não é consultoria financeira. Trading envolve risco de perda de capital; resultados não garantidos. Bónus e condições definidos pela corretora.
        </p>
      </div>
    </main>
  )
}

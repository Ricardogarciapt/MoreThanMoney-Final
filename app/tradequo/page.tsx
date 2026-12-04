import type { Metadata } from 'next'
import Link from 'next/link'

/**
 * /tradequo — página de angariação para a rede de IB na TradeQuo (anúncios globais).
 * Três línguas: EN (por defeito), DE e PT. Sem números de desempenho: só factos da corretora
 * e a abertura de conta pelo link de IB. Conteúdo educativo, não é consultoria financeira.
 */
export const metadata: Metadata = {
  title: 'TradeQuo · MoreThanMoney',
  description: 'Open a TradeQuo account through the MoreThanMoney link. Educational content, not financial advice.',
}

type Lang = 'en' | 'de' | 'pt'

const TEXTO: Record<Lang, {
  h1: string; lead: string; passos: [string, string][]; cta: string; aviso: string; trocar: string
}> = {
  en: {
    h1: 'Open your TradeQuo account',
    lead: 'Open a live account through the MoreThanMoney link, so you stay connected to our team and can follow our trading education.',
    passos: [
      ['1 · Open the account', 'Register with our link and verify your identity.'],
      ['2 · Confirm with us', 'Send us your account number once it is open.'],
      ['3 · Get started', 'We walk you through the first steps.'],
    ],
    cta: 'Open account with TradeQuo',
    aviso: 'Trading involves risk of capital loss. Educational content, not financial advice. Check on the broker site whether it accepts your country of residence before opening an account. MoreThanMoney receives a referral commission from TradeQuo, at no extra cost to you.',
    trocar: 'Deutsch · Português',
  },
  de: {
    h1: 'Eröffne dein TradeQuo-Konto',
    lead: 'Eröffne ein Live-Konto über den MoreThanMoney-Link, damit du mit unserem Team verbunden bleibst und unsere Trading-Bildung nutzen kannst.',
    passos: [
      ['1 · Konto eröffnen', 'Registriere dich über unseren Link und verifiziere deine Identität.'],
      ['2 · Mit uns bestätigen', 'Schick uns deine Kontonummer, sobald das Konto eröffnet ist.'],
      ['3 · Loslegen', 'Wir begleiten dich durch die ersten Schritte.'],
    ],
    cta: 'Konto bei TradeQuo eröffnen',
    aviso: 'Trading ist mit dem Risiko eines Kapitalverlusts verbunden. Bildungsinhalte, keine Finanzberatung. Prüfe auf der Website des Brokers, ob er dein Wohnsitzland akzeptiert, bevor du ein Konto eröffnest. MoreThanMoney erhält von TradeQuo eine Vermittlungsprovision, ohne Mehrkosten für dich.',
    trocar: 'English · Português',
  },
  pt: {
    h1: 'Abre a tua conta TradeQuo',
    lead: 'Abre uma conta real pelo link da MoreThanMoney, para ficares ligado à nossa equipa e acompanhares a formação em trading.',
    passos: [
      ['1 · Abre a conta', 'Regista-te pelo nosso link e verifica a tua identidade.'],
      ['2 · Confirma connosco', 'Envia-nos o número da conta assim que estiver aberta.'],
      ['3 · Começa', 'Acompanhamos-te nos primeiros passos.'],
    ],
    cta: 'Abrir conta na TradeQuo',
    aviso: 'O trading envolve risco de perda de capital. Conteúdo educativo, não é consultoria financeira. Confirma no site da corretora se aceita o teu país de residência antes de abrires conta. A MoreThanMoney recebe uma comissão de referência da TradeQuo, sem custo extra para ti.',
    trocar: 'English · Deutsch',
  },
}

function langDe(v: string | string[] | undefined): Lang {
  const x = Array.isArray(v) ? v[0] : v
  return x === 'de' || x === 'pt' ? x : 'en'
}

export default async function TradeQuoPage({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> }) {
  const sp = await searchParams
  const lang = langDe(sp.lang)
  const t = TEXTO[lang]
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-[#F5F1E6]" style={{ background: '#0b0a08', minHeight: '100vh' }}>
      <p className="mb-6 text-sm text-[#D2A63C]">
        <Link href="/tradequo?lang=en">EN</Link> · <Link href="/tradequo?lang=de">DE</Link> · <Link href="/tradequo?lang=pt">PT</Link>
      </p>
      <h1 className="text-3xl font-bold text-[#E9C46A]">{t.h1}</h1>
      <p className="mt-4 text-lg">{t.lead}</p>
      <ol className="mt-8 space-y-4">
        {t.passos.map(([titulo, texto]) => (
          <li key={titulo} className="rounded-xl border border-[#D2A63C]/40 p-4">
            <b className="block text-[#E9C46A]">{titulo}</b>
            <span>{texto}</span>
          </li>
        ))}
      </ol>
      <a
        href="/abrir-conta?corretora=tradequo"
        className="mt-8 block rounded-xl bg-[#D2A63C] py-4 text-center font-bold text-[#0b0a08]"
      >
        {t.cta}
      </a>
      <p className="mt-8 text-sm text-[#F5F1E6]/70">{t.aviso}</p>
      <p className="mt-4 text-xs text-[#F5F1E6]/50">{t.trocar}</p>
    </main>
  )
}

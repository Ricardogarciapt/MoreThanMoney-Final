import type { Metadata } from 'next'
import FounderClient from './founder-client'

export const metadata: Metadata = {
  title: 'MTM Founder · 35 €/mês com a tua corretora | MoreThanMoney',
  description: 'Tens conta numa corretora parceira com o saldo mínimo? Pagas 35 €/mês com acesso a tudo e Mentoria VIP.',
}

export default function FounderPage() {
  return <FounderClient />
}

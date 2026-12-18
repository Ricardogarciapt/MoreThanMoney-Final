import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Conhece a MoreThanMoney · Premium + bilhete VIP Experience',
  description: 'Vê em poucos minutos o que é a MoreThanMoney e entra no Premium com o bilhete VIP para a MoreThanMoney Experience de 27 de fevereiro.',
  robots: { index: false },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

import type { Metadata } from 'next'
import EventosClient from './eventos-client'
import { EVENTO_FIM_ISO, EVENTO_INICIO_ISO, EVENTO_CAPACIDADE, EVENTBRITE_URL, BILHETES, precoAtual } from '@/lib/eventos/experience'

const TITULO = 'MoreThanMoney Experience · 27 fev 2027 | 1 dia ao vivo com Ricardo Garcia'
const DESCRICAO =
  'O primeiro evento presencial MoreThanMoney: mercados, negócio digital e mentalidade, ao vivo, com o Ricardo Garcia e os educadores MTM. 200 lugares. Early Bird de 15 dias.'

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRICAO,
  alternates: { canonical: 'https://www.morethanmoney.pt/eventos' },
  openGraph: {
    title: 'MoreThanMoney Experience · 27.02.2027',
    description: DESCRICAO,
    url: 'https://www.morethanmoney.pt/eventos',
    type: 'website',
    images: [{ url: 'https://www.morethanmoney.pt/eventos/experience-capa-16x9.jpg', width: 1920, height: 1080 }],
  },
  twitter: { card: 'summary_large_image', title: 'MoreThanMoney Experience · 27.02.2027', description: DESCRICAO, images: ['https://www.morethanmoney.pt/eventos/experience-capa-16x9.jpg'] },
}

export default function EventosPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: 'MoreThanMoney Experience 2027',
    startDate: EVENTO_INICIO_ISO,
    endDate: EVENTO_FIM_ISO,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    maximumAttendeeCapacity: EVENTO_CAPACIDADE,
    location: { '@type': 'Place', name: 'Local a anunciar', address: { '@type': 'PostalAddress', addressCountry: 'PT' } },
    image: ['https://www.morethanmoney.pt/eventos/experience-capa-16x9.jpg'],
    description: DESCRICAO,
    organizer: { '@type': 'Organization', name: 'MoreThanMoney', url: 'https://www.morethanmoney.pt' },
    performer: { '@type': 'Person', name: 'Ricardo Garcia' },
    offers: BILHETES.map((b) => ({ '@type': 'Offer', name: b.nome, price: precoAtual(b), priceCurrency: 'EUR', url: EVENTBRITE_URL, availability: 'https://schema.org/InStock' })),
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <EventosClient />
    </>
  )
}

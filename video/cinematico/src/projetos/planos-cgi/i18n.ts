// Traduções do anúncio dos novos planos (FR/EN, 18/12/2026). A chave é o texto PT; sem tradução fica o PT.
import { getInputProps } from 'remotion'
export const LINGUA = String((getInputProps() as { lingua?: string }).lingua || 'pt')
const T: Record<string, Record<string, string>> = {
  fr: {
    'A partir de janeiro': 'Dès janvier', 'Um só plano.': 'Un seul plan.', 'Fica o Premium': 'Reste le Premium',
    'Não é cobrar mais.': "Ce n'est pas payer plus.", 'É juntar tudo num só sítio.': "C'est tout réunir au même endroit.",
    '/mês': '/mois', 'O pack de': 'Le pack à', termina: 'prend fin',
    'Aulas e mentor IA': 'Cours et mentor IA', incluído: 'inclus', 'Scanner ao Vivo': 'Scanner en direct',
    'Marca pessoal e UGC': 'Marque perso et UGC', 'até 80 %': "jusqu'à 80 %", 'Liderança IB': 'Leadership IB',
    'Comunidade e cursos': 'Communauté et cours', '35 €/mês': '35 €/mois', '25 €/mês': '25 €/mois', '85 €/mês': '85 €/mois', '15 €/mês': '15 €/mois',
    'O Premium inclui': 'Le Premium inclut', 'Valor de referência:': 'Valeur de référence :', 'PORQUÊ?': 'POURQUOI ?',
    '30 €/mês': '30 €/mois', ' por cliente': ' par client', Servidores: 'Serveurs', IA: 'IA', Alojamento: 'Hébergement',
    AGORA: 'MAINTENANT', 'corretoras parceiras': 'courtiers partenaires', ' na conta, ': ' sur le compte, ', sempre: 'toujours',
    'pagas só': 'tu paies seulement', 'por mês': 'par mois', 'Acesso a tudo': 'Accès à tout', 'Mentoria VIP': 'Mentorat VIP',
    'E ainda o bónus da corretora': 'Et en plus le bonus du courtier', 'de 100 a 150 % no depósito': 'de 100 à 150 % sur le dépôt',
    'Packs ativos': 'Les packs actifs', 'mantêm as condições': 'gardent leurs conditions', ATIVA: 'ACTIVE-LE', 'JÁ': '',
    'Fala comigo no WhatsApp →': 'Écris-moi sur WhatsApp →',
    aviso: "Contenu éducatif, pas un conseil financier. Le trading comporte un risque de perte en capital. Valeurs de référence des offres. Bonus et conditions définis par le courtier.",
  },
  en: {
    'A partir de janeiro': 'From January', 'Um só plano.': 'One single plan.', 'Fica o Premium': 'Premium stays',
    'Não é cobrar mais.': "It's not charging more.", 'É juntar tudo num só sítio.': "It's everything in one place.",
    '/mês': '/month', 'O pack de': 'The pack at', termina: 'ends',
    'Aulas e mentor IA': 'Lessons and AI mentor', incluído: 'included', 'Scanner ao Vivo': 'Live Scanner',
    'Marca pessoal e UGC': 'Personal brand and UGC', 'até 80 %': 'up to 80 %', 'Liderança IB': 'IB Leadership',
    'Comunidade e cursos': 'Community and courses', '35 €/mês': '35 €/month', '25 €/mês': '25 €/month', '85 €/mês': '85 €/month', '15 €/mês': '15 €/month',
    'O Premium inclui': 'Premium includes', 'Valor de referência:': 'Reference value:', 'PORQUÊ?': 'WHY?',
    '30 €/mês': '30 €/month', ' por cliente': ' per client', Servidores: 'Servers', IA: 'AI', Alojamento: 'Hosting',
    AGORA: 'NOW', 'corretoras parceiras': 'partner brokers', ' na conta, ': ' in the account, ', sempre: 'always',
    'pagas só': 'you only pay', 'por mês': 'per month', 'Acesso a tudo': 'Access to everything', 'Mentoria VIP': 'VIP mentoring',
    'E ainda o bónus da corretora': "Plus the broker's bonus", 'de 100 a 150 % no depósito': '100 to 150 % on your deposit',
    'Packs ativos': 'Active packs', 'mantêm as condições': 'keep their terms', ATIVA: 'ACTIVATE', 'JÁ': 'NOW',
    'Fala comigo no WhatsApp →': 'Message me on WhatsApp →',
    aviso: 'Educational content, not financial advice. Trading involves a risk of capital loss. Reference values of the offers. Bonus and conditions set by the broker.',
  },
}
export const tr = (s: string) => (T[LINGUA] && s in T[LINGUA] ? T[LINGUA][s] : s)

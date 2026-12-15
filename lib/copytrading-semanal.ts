/**
 * Copy trading de eleição MTM 2027 (Yazzie Gold Movesss, PU Prime): promoção semanal automática.
 *
 * 15/12/2026, Ricardo: «Esse copytrading deve ser promovido em todos os canais e plataformas uma vez
 * por semana automaticamente.» Corre a partir do cron semanal do flyer (sábado 10:00 UTC) e põe na
 * fila, para as 18:00 UTC desse dia:
 *  - @morethanmoney.pt e @ricardogarciapt: os 9 stories do storytelling, POR ORDEM (1 s entre eles,
 *    o ig-publish processa por scheduled_at), e uma peça de feed que roda por semana
 *    (reel narrado → carrossel → reel original → flyer). Os reels seguem sozinhos para o YouTube
 *    Shorts e as peças de feed e os stories para as Páginas do Facebook (lib/facebook/espelho.ts).
 *  - Telegram: o reel na fila de vídeos do grupo MTM System, também enviado ao MTM Chat.
 * Regras (Ricardo, 15/12): sem percentagens de rentabilidade, aviso de risco sempre.
 */
import type { SupabaseClient } from "@supabase/supabase-js"

export const CRIADOR_COPYTRADING_SEMANAL = "copytrading-semanal"
const CRIADOR_THREAD = "thread:copy-trading-2027"

/** A conta pessoal e as Páginas aceitam estas linhas (pedido explícito do Ricardo, 15/12/2026). */
export function eCopyTrading2027(createdBy: string | null | undefined): boolean {
  const c = String(createdBy ?? "")
  return c === CRIADOR_COPYTRADING_SEMANAL || c === CRIADOR_THREAD
}

const SITE = "https://www.morethanmoney.pt"
const BASE = `${SITE}/social/mtm/copy-trading-2027`
const CONTAS = [
  { id: "17841474872672009", user: "morethanmoney.pt" },
  { id: "17841405656956716", user: "ricardogarciapt" },
]
const AVISO =
  "Conteúdo educativo, não é consultoria financeira. Resultados passados não garantem resultados futuros; o trading com alavancagem tem risco elevado de perda. Investe só o que podes perder."
const PASSOS =
  "1️⃣ Abre conta pelo nosso link: morethanmoney.pt/l/copytrading (código UKTSNH)\n" +
  "2️⃣ Entra no nosso bot do Telegram (@MoreThanMoney_aibot) e escreve /copytrading: configura a cópia contigo\n" +
  "3️⃣ Manda-lhe o teu UID e juntas também as estratégias MTM no MTM Auto"

type Feed = { tipo: "REELS" | "CAROUSEL" | "IMAGE"; media: string[]; legenda: string }

const FEEDS: Feed[] = [
  {
    tipo: "REELS",
    media: [`${BASE}/reel-yazzie-narrado.mp4`, `${BASE}/reel-yazzie-capa.jpg`],
    legenda:
      "Anos colado aos gráficos. O que me fazia perder não eram os sinais: era o tempo e a disciplina. 🎬\n\n" +
      "Por isso escolhi o Yazzie Gold Movesss, na PU Prime Copy Trading: ouro em manual, sem martingale nem grid, com o lote a acompanhar o teu saldo (guarda a tabela).\n\n" +
      `${PASSOS}\n\nComenta 2027 e envio-te o passo a passo 📩\nO que te trava mais: o tempo ou as emoções?\n\n${AVISO}\n\n#copytrading #trading #ouro #xauusd #morethanmoney`,
  },
  {
    tipo: "CAROUSEL",
    media: Array.from({ length: 9 }, (_, i) => `${BASE}/storytelling/carrossel-0${i + 1}.jpg`),
    legenda:
      "A história de como escolhi o copy trading de eleição MTM para 2027. 👉 Desliza até ao fim.\n\n" +
      "Yazzie Gold Movesss, na PU Prime Copy Trading: operação manual, sem martingale nem grid, risco definido por ti. Prints reais e dados da estratégia nos slides 4 e 5, com os dias bons e os maus.\n\n" +
      `${PASSOS}\n\nComenta 2027 e envio-te o passo a passo 📩 Qual foi o slide que mais te fez pensar?\n\n${AVISO}\n\n#copytrading #trading #ouro #morethanmoney`,
  },
  {
    tipo: "REELS",
    media: [`${BASE}/reel-copy-trading-2027.mp4`, `${BASE}/storytelling/story-01.jpg`],
    legenda:
      "Copiar um trader profissional na tua própria conta, com as tuas regras. 🏆\n\n" +
      "O copy trading de eleição MTM para 2027 é o Yazzie Gold Movesss (PU Prime). A conta é tua, paras quando quiseres e o stop fica definido por ti.\n\n" +
      `${PASSOS}\n\nComenta 2027 e envio-te o passo a passo 📩\n\n${AVISO}\n\n#copytrading #trading #ouro #morethanmoney`,
  },
  {
    tipo: "IMAGE",
    media: [`${BASE}/copy-trading-2027-feed-pt.jpg`],
    legenda:
      "🏆 Copy trading de eleição MTM 2027: Yazzie Gold Movesss, na PU Prime.\n\n" +
      "Definições recomendadas: Margin Equivalent · multiplicador 1.0 · SL 95 % · copiar abertas OFF.\n\n" +
      `${PASSOS}\n\nComenta 2027 e envio-te tudo por DM 📩\n\n${AVISO}\n\n#copytrading #trading #ouro #morethanmoney`,
  },
]

const LEGENDA_STORY = "Copy trading de eleição MTM 2027 · morethanmoney.pt/l/copytrading · /copytrading no bot do Telegram"

/** Semana ISO (ano*100 + semana): chave da dedup e da rotação do feed. */
export function semanaIso(d: Date): number {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const dia = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - dia)
  const ano = t.getUTCFullYear()
  const semana = Math.ceil(((t.getTime() - Date.UTC(ano, 0, 1)) / 864e5 + 1) / 7)
  return ano * 100 + semana
}

export function feedDaSemana(semana: number): Feed {
  return FEEDS[semana % FEEDS.length]
}

/** Linhas da fila social para uma semana: 9 stories por ordem + 1 peça de feed, por conta. */
export function linhasDaSemana(semana: number, hora: Date) {
  const feed = feedDaSemana(semana)
  const agora = new Date().toISOString()
  const base = {
    channel: "instagram",
    pillar: "corretora",
    status: "approved",
    approved_by: "Ricardo (rotina semanal 15/12)",
    approved_at: agora,
    created_by: CRIADOR_COPYTRADING_SEMANAL,
  }
  return CONTAS.flatMap((c) => [
    ...Array.from({ length: 9 }, (_, i) => ({
      ...base,
      ig_account_id: c.id,
      ig_username: c.user,
      media_type: "STORIES",
      media_urls: [`${BASE}/storytelling/story-0${i + 1}.jpg`],
      caption: LEGENDA_STORY,
      scheduled_at: new Date(hora.getTime() + (i + 1) * 1000).toISOString(),
    })),
    {
      ...base,
      ig_account_id: c.id,
      ig_username: c.user,
      media_type: feed.tipo,
      media_urls: feed.media,
      caption: feed.legenda,
      // O feed sai 1 h depois dos stories e o pessoal 30 min depois do MTM (não sair tudo ao mesmo tempo).
      scheduled_at: new Date(hora.getTime() + 3600_000 + (c.user === "ricardogarciapt" ? 1800_000 : 0)).toISOString(),
    },
  ])
}

/** Agenda a semana (uma vez por semana ISO). Devolve o que fez, para o JSON do cron. */
export async function agendarCopyTradingSemanal(db: SupabaseClient, agora = new Date()) {
  const semana = semanaIso(agora)
  const chave = "copytrading_semanal"
  const { data: est } = await db.from("site_settings").select("value").eq("key", chave).maybeSingle()
  if ((est?.value as { semana?: number } | null)?.semana === semana) return { semana, feito: false, motivo: "já agendado" }

  const hora = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), 18, 0, 0))
  if (hora.getTime() < agora.getTime()) hora.setTime(agora.getTime() + 5 * 60_000)
  const linhas = linhasDaSemana(semana, hora)
  const { error } = await db.from("social_scheduled_posts").insert(linhas)
  if (error) return { semana, feito: false, motivo: error.message }

  // Telegram: o reel narrado no grupo MTM System (e no MTM Chat), à mesma hora dos stories.
  const qKey = "telegram_leads_video_queue"
  const { data: q } = await db.from("site_settings").select("value").eq("key", qKey).maybeSingle()
  const atual = (q?.value ?? {}) as { items?: unknown[] }
  const item = {
    video: `${BASE}/reel-yazzie-narrado.mp4`,
    legenda:
      "🏆 <b>Copy trading de eleição MTM 2027</b>: Yazzie Gold Movesss, na PU Prime.\n\n" +
      "1️⃣ Abre conta pelo botão (código UKTSNH)\n2️⃣ Carrega em «Configurar com o bot»: configuramos a cópia contigo e juntas as estratégias MTM.\n\n" +
      `<i>${AVISO}</i>`,
    botoes: [
      ["🏦 Abrir conta e seguir", `${SITE}/l/copytrading`],
      ["🤖 Configurar com o bot", "https://t.me/MoreThanMoney_aibot?start=copytrading"],
    ],
    apos: hora.toISOString(),
    comunidade: true,
  }
  await db.from("site_settings").upsert(
    { key: qKey, value: { ...atual, items: [...(atual.items ?? []), item] }, updated_at: new Date().toISOString() },
    { onConflict: "key" },
  )
  await db.from("site_settings").upsert(
    { key: chave, value: { semana, em: agora.toISOString(), feed: feedDaSemana(semana).tipo, linhas: linhas.length }, updated_at: new Date().toISOString() },
    { onConflict: "key" },
  )
  return { semana, feito: true, linhas: linhas.length, feed: feedDaSemana(semana).tipo }
}

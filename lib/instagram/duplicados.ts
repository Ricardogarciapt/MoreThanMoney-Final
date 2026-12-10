/**
 * Travão de duplicados (análise IG 10/12/2026): a 8/12 os 5 reels do dia saíram duas vezes no
 * @ricardogarciapt e vários ganchos existiam em duas versões no mesmo dia. Duplicados canibalizam o
 * alcance e fazem a conta parecer spam. Regra: o mesmo reel (mesmo vídeo OU mesmo gancho na 1.ª linha
 * da legenda) não sai duas vezes na mesma conta em 24 h. A cópia de reserva de um reel de teste
 * (`reserva_de`) é intencional e não conta.
 *
 * Guarda: `npx tsx lib/instagram/duplicados.check.ts`.
 */
export type LinhaFila = { media_urls?: string[] | null; caption?: string | null }

/** 1.ª linha da legenda normalizada (sem acentos, emojis, pontuação nem hashtags). Curta demais → null. */
export function ganchoNormalizado(caption?: string | null): string | null {
  const linha = String(caption || '').split('\n').map((l) => l.trim()).find(Boolean) || ''
  const n = linha
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/#\w+/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return n.length >= 12 ? n : null
}

/** Vídeo sem query string (o mesmo ficheiro servido por URLs assinadas diferentes conta como o mesmo). */
export function videoNormalizado(urls?: string[] | null): string | null {
  const u = (urls || [])[0]
  return u ? String(u).split('?')[0] : null
}

export function eDuplicado(nova: LinhaFila, publicadas: LinhaFila[]): boolean {
  const v = videoNormalizado(nova.media_urls)
  const g = ganchoNormalizado(nova.caption)
  return publicadas.some((p) => (v && videoNormalizado(p.media_urls) === v) || (g && ganchoNormalizado(p.caption) === g))
}

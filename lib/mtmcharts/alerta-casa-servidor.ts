/** Só servidor: lê o Pine original da casa (Vercel: docs/pine; VPS: MTMCHARTS_PINE_DIR ou ./pine). */
import { promises as fs } from 'fs'
import path from 'path'
import { PINE_CASA } from './pine-casa'

const CACHE = new Map<string, string>()

export async function fontePineCasa(chave: string): Promise<string | null> {
  const ficheiro = PINE_CASA[chave]
  if (!ficheiro) return null
  const em = CACHE.get(ficheiro)
  if (em) return em
  const pastas = [
    process.env.MTMCHARTS_PINE_DIR,
    path.join(process.cwd(), 'docs', 'pine'),
    process.argv[1] ? path.join(path.dirname(process.argv[1]), 'pine') : undefined,
  ].filter(Boolean) as string[]
  for (const p of pastas) {
    try {
      const c = await fs.readFile(path.join(p, ficheiro), 'utf8')
      CACHE.set(ficheiro, c)
      return c
    } catch { /* tenta a seguinte */ }
  }
  return null
}

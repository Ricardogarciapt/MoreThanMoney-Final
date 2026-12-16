/**
 * Cloudflare R2 — links assinados (SigV4, compatível com S3) sem dependências.
 *
 * Decisão do Ricardo (16/12, cartão): os instaladores grandes (o .dmg do DreamStitch tem 112 MB,
 * acima do limite de 50 MB por ficheiro do Supabase) vivem num bucket PRIVADO do R2. As chaves
 * ficam só em variáveis de ambiente do servidor: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
 * R2_SECRET_ACCESS_KEY e R2_BUCKET.
 */
import { createHash, createHmac } from 'node:crypto'

type R2Config = { conta: string; chave: string; segredo: string; bucket: string }

export function configR2(): R2Config | null {
  const conta = process.env.R2_ACCOUNT_ID?.trim()
  const chave = process.env.R2_ACCESS_KEY_ID?.trim()
  const segredo = process.env.R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.R2_BUCKET?.trim()
  if (!conta || !chave || !segredo || !bucket) return null
  return { conta, chave, segredo, bucket }
}

const hmac = (k: Buffer | string, s: string) => createHmac('sha256', k).update(s, 'utf8').digest()
const sha256hex = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex')
// RFC 3986, como o SigV4 exige (encodeURIComponent deixa passar !'()*).
const enc = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())

/**
 * URL pré-assinado para GET ou PUT de um objecto. `validadeS` no máximo 7 dias (604800).
 * `nomeDescarga` acrescenta Content-Disposition para o browser gravar com esse nome.
 */
export function urlAssinadoR2(
  cfg: R2Config,
  metodo: 'GET' | 'PUT',
  chaveObjecto: string,
  validadeS: number,
  nomeDescarga?: string,
  agora = new Date(),
): string {
  const host = `${cfg.conta}.r2.cloudflarestorage.com`
  const caminho = `/${enc(cfg.bucket)}/${chaveObjecto.split('/').map(enc).join('/')}`
  const amz = agora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') // YYYYMMDDTHHMMSSZ
  const dia = amz.slice(0, 8)
  const ambito = `${dia}/auto/s3/aws4_request`

  const q: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.chave}/${ambito}`,
    'X-Amz-Date': amz,
    'X-Amz-Expires': String(Math.min(604800, Math.max(1, Math.floor(validadeS)))),
    'X-Amz-SignedHeaders': 'host',
  }
  if (nomeDescarga) q['response-content-disposition'] = `attachment; filename="${nomeDescarga.replace(/"/g, '')}"`

  const query = Object.keys(q)
    .sort()
    .map((k) => `${enc(k)}=${enc(q[k])}`)
    .join('&')
  const pedido = [metodo, caminho, query, `host:${host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n')
  const aAssinar = ['AWS4-HMAC-SHA256', amz, ambito, sha256hex(pedido)].join('\n')
  const kAss = hmac(hmac(hmac(hmac(`AWS4${cfg.segredo}`, dia), 'auto'), 's3'), 'aws4_request')
  const assinatura = createHmac('sha256', kAss).update(aAssinar, 'utf8').digest('hex')
  return `https://${host}${caminho}?${query}&X-Amz-Signature=${assinatura}`
}

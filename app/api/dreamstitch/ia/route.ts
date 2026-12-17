/**
 * IA DA APP DREAMSTITCH (Mac). Ordem do Ricardo (17/12): sempre IA GRÁTIS, pela cadeia da casa.
 *
 *  POST JSON {acao:'conversar', mensagens, contexto, imagem?}  → {resposta, acoes}
 *  POST JSON {acao:'imagem', prompt, imagem?}                 → {imagemBase64, mediaType}
 *  POST multipart (campo `audio`)                             → {texto}
 *
 * Autenticação: licença `DS1-…` (lib/dreamstitch/licenca.ts) + compra paga. Nada se guarda: a
 * imagem e o áudio passam e desaparecem.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { chamarIAGratis, mensagemIndisponivel, type ImagemIA, type MensagemIA } from '@/lib/ia/chamar'
import { chavesDe } from '@/lib/ia/prioridade'
import { dentroDoLimite, utilizadorDaLicenca } from '@/lib/dreamstitch/licenca'
import {
  ESTILO_BORDADO,
  SISTEMA_ASSISTENTE,
  normalizarResposta,
  textoDoContexto,
  type ContextoApp,
} from '@/lib/dreamstitch/assistente'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const MAX_IMAGEM_B64 = 8 * 1024 * 1024 // ~6 MB de imagem
const MAX_AUDIO = 15 * 1024 * 1024
const TIPOS_IMG = ['image/png', 'image/jpeg', 'image/webp'] as const

function imagemValida(v: unknown): ImagemIA | null {
  if (!v || typeof v !== 'object') return null
  const { mediaType, dataBase64 } = v as Record<string, unknown>
  if (typeof dataBase64 !== 'string' || dataBase64.length > MAX_IMAGEM_B64) return null
  if (!TIPOS_IMG.includes(mediaType as (typeof TIPOS_IMG)[number])) return null
  return { mediaType: mediaType as ImagemIA['mediaType'], dataBase64 }
}

export async function POST(req: NextRequest) {
  const userId = await utilizadorDaLicenca(req)
  if (!userId) return NextResponse.json({ error: 'Licença inválida ou sem compra activa.', licenca: false }, { status: 401 })
  if (!dentroDoLimite(userId)) return NextResponse.json({ error: 'Muitos pedidos seguidos. Espera uns minutos.' }, { status: 429 })

  if ((req.headers.get('content-type') ?? '').includes('multipart/form-data')) return transcrever(req)

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>
  if (b.acao === 'imagem') return gerarImagem(b)
  if (b.acao === 'conversar') return conversar(b)
  return NextResponse.json({ error: 'Acção desconhecida.' }, { status: 400 })
}

// ── Conversa ────────────────────────────────────────────────────────────────────────────────────
async function conversar(b: Record<string, unknown>) {
  const mensagens = (Array.isArray(b.mensagens) ? b.mensagens : [])
    .filter((m): m is MensagemIA => !!m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-16)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }))
  if (!mensagens.length || mensagens[mensagens.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'Falta a mensagem.' }, { status: 400 })
  }
  const contexto = textoDoContexto(b.contexto as ContextoApp | undefined)
  const imagem = imagemValida(b.imagem)
  try {
    const r = await chamarIAGratis({
      sistema: `${SISTEMA_ASSISTENTE}\n\n${contexto}`,
      mensagens,
      json: true,
      maxTokens: 1200,
      temperatura: 0.4,
      tarefa: 'dreamstitch-assistente',
      prioridade: 'interativo',
      imagens: imagem ? [imagem] : undefined,
      timeoutMs: 40_000,
    })
    return NextResponse.json(normalizarResposta(r.texto))
  } catch (e) {
    return NextResponse.json({ error: mensagemIndisponivel(e) }, { status: 503 })
  }
}

// ── Imagem: Gemini (edita a partir de uma foto) → Pollinations (só texto) ───────────────────────
const MODELOS_IMAGEM = (process.env.DREAMSTITCH_IMG_MODELOS ?? 'gemini-2.5-flash-image,gemini-2.0-flash-preview-image-generation')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

async function gerarImagem(b: Record<string, unknown>) {
  const pedido = String(b.prompt ?? '').trim().slice(0, 1500)
  if (!pedido) return NextResponse.json({ error: 'Diz o que queres desenhar.' }, { status: 400 })
  const prompt = `${pedido}. Style: ${ESTILO_BORDADO}.`
  const ref = imagemValida(b.imagem)

  for (const chave of chavesDe('GEMINI')) {
    for (const modelo of MODELOS_IMAGEM) {
      try {
        const partes: unknown[] = [{ text: prompt }]
        if (ref) partes.push({ inline_data: { mime_type: ref.mediaType, data: ref.dataBase64 } })
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: partes }],
              generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
            }),
            signal: AbortSignal.timeout(60_000),
          },
        )
        if (!r.ok) {
          console.warn('[dreamstitch/imagem]', modelo, r.status, (await r.text()).slice(0, 160))
          if (r.status === 401 || r.status === 403) break
          continue
        }
        const j = (await r.json()) as {
          candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } }[] } }[]
        }
        for (const p of j.candidates?.[0]?.content?.parts ?? []) {
          const d = p.inlineData?.data ?? p.inline_data?.data
          if (d) return NextResponse.json({ imagemBase64: d, mediaType: p.inlineData?.mimeType ?? p.inline_data?.mime_type ?? 'image/png' })
        }
      } catch (e) {
        console.warn('[dreamstitch/imagem]', modelo, e instanceof Error ? e.message : e)
      }
    }
  }

  // Recurso grátis sem chave. Não recebe imagens: com uma foto, primeiro descreve-se a foto.
  let textoFinal = prompt
  if (ref) {
    try {
      const d = await chamarIAGratis({
        mensagens: [{ role: 'user', content: 'Describe the main subject of this image in one precise English sentence (appearance, hair, clothing, pose), for an illustrator.' }],
        imagens: [ref],
        maxTokens: 160,
        tarefa: 'dreamstitch-imagem',
        prioridade: 'interativo',
      })
      textoFinal = `${pedido}. Subject: ${d.texto.trim()}. Style: ${ESTILO_BORDADO}.`
    } catch {
      /* segue só com o texto */
    }
  }
  try {
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(textoFinal.slice(0, 1800))}?width=1024&height=1024&nologo=true&model=flux&seed=${Math.floor(Math.random() * 1e6)}`
    const r = await fetch(url, { signal: AbortSignal.timeout(90_000) })
    const tipo = r.headers.get('content-type') ?? ''
    if (r.ok && tipo.startsWith('image/')) {
      const buf = Buffer.from(await r.arrayBuffer())
      return NextResponse.json({ imagemBase64: buf.toString('base64'), mediaType: tipo.split(';')[0] })
    }
  } catch (e) {
    console.warn('[dreamstitch/imagem] pollinations', e instanceof Error ? e.message : e)
  }
  return NextResponse.json({ error: 'Não consegui criar a imagem agora. Tenta daqui a pouco.' }, { status: 503 })
}

// ── Voz → texto (Groq Whisper, grátis) ──────────────────────────────────────────────────────────
const MODELOS_VOZ = ['whisper-large-v3-turbo', 'whisper-large-v3']

async function transcrever(req: NextRequest) {
  let audio: File | null = null
  try {
    const f = (await req.formData()).get('audio')
    audio = f instanceof File ? f : null
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }
  if (!audio || audio.size === 0) return NextResponse.json({ error: 'Não chegou áudio.' }, { status: 400 })
  if (audio.size > MAX_AUDIO) return NextResponse.json({ error: 'Gravação demasiado longa.' }, { status: 413 })
  const bytes = await audio.arrayBuffer()
  for (const chave of chavesDe('GROQ')) {
    for (const modelo of MODELOS_VOZ) {
      const envio = new FormData()
      envio.append('file', new Blob([bytes], { type: audio.type || 'audio/wav' }), audio.name || 'voz.wav')
      envio.append('model', modelo)
      envio.append('response_format', 'json')
      envio.append('temperature', '0')
      envio.append('prompt', 'bordado, ponto satinado, enchimento, entretela, bastidor, Elna, Bernina, DreamStitch')
      try {
        const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${chave}` },
          body: envio,
          signal: AbortSignal.timeout(30_000),
        })
        if (r.ok) {
          const texto = (((await r.json()) as { text?: string }).text ?? '').trim()
          return texto
            ? NextResponse.json({ texto })
            : NextResponse.json({ error: 'Não se ouviu nada.' }, { status: 422 })
        }
        if (r.status === 401 || r.status === 403) break
      } catch {
        /* próximo modelo */
      }
    }
  }
  return NextResponse.json({ error: 'Voz indisponível agora. Escreve a mensagem.' }, { status: 503 })
}

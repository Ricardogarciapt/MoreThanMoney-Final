/**
 * Entrega de um e-book, partilhada pelas rotas /api/ebooks/<slug> (PT) e /api/ebooks-traducoes/<slug> (EN/ES).
 * Estão em rotas separadas para que cada função leve só os seus ficheiros e fique abaixo dos 250 MB da Vercel.
 *
 * Entrega o e-book (versão interativa por omissão; PDF com ?f=pdf) só a quem tem a porta aberta:
 * comprou no marketplace (produto com o mesmo slug), é admin, ou traz um link assinado válido.
 * Os ficheiros estão em conteudo-privado/ (não em public/) e nunca ficam em cache partilhada.
 */
import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import path from 'node:path'
import { EBOOKS, ehEbook, partesEbook, verificarEbook } from '@/lib/ebooks/acesso'
import { temAcessoAoProduto } from '@/lib/marketplace/regras'
import { comprasDoMembro } from '@/lib/marketplace/servidor'
import { sessaoDoMembro } from '@/lib/marketplace/sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

// Nome do ficheiro descarregado: título e autor, em vez do slug.
const NOMES: Record<string, string> = {
  'destrui-tudo-e-ainda-bem': 'Destruí Tudo. E Ainda Bem. - Ricardo Garcia',
  'a-primeira-chave': 'A Primeira Chave - Ruben Pereira',
  'so-as-maos': 'Só as Mãos - Maria Costa',
  'o-metodo-frio': 'O Método Frio - Ricardo Garcia',
  'a-decisao-que-adias': 'A Decisão Que Adias - Liliana Salgueiro',
  'destrui-tudo-e-ainda-bem-en': "I Destroyed It All. And I'm Glad. - Ricardo Garcia",
  'destrui-tudo-e-ainda-bem-es': 'Lo Destruí Todo. Y Menos Mal. - Ricardo Garcia',
  'a-primeira-chave-en': 'The First Key - Ruben Pereira',
  'a-primeira-chave-es': 'La Primera Llave - Ruben Pereira',
  'a-primeira-chave-fr': 'La Première Clé - Ruben Pereira',
  'so-as-maos-en': 'Just the Hands - Maria Costa',
  'so-as-maos-es': 'Solo las Manos - Maria Costa',
  'o-metodo-frio-en': 'The Cold Method - Ricardo Garcia',
  'o-metodo-frio-es': 'El Método Frío - Ricardo Garcia',
  'o-primeiro-passo': 'O Primeiro Passo - Ricardo Garcia',
  'o-primeiro-passo-en': 'The First Step - Ricardo Garcia',
  'o-primeiro-passo-es': 'El Primer Paso - Ricardo Garcia',
  'o-plano-de-3-passos': 'O Plano de 3 Passos - Ricardo Garcia',
  'o-plano-de-3-passos-en': 'The 3-Step Plan - Ricardo Garcia',
  'o-plano-de-3-passos-es': 'El Plan de 3 Pasos - Ricardo Garcia',
  'guia-dos-scanners': 'Guia dos Scanners MTM - Ricardo Garcia',
  'guia-dos-scanners-en': 'The MTM Scanners Guide - Ricardo Garcia',
  'guia-dos-scanners-es': 'La Guia de los Scanners MTM - Ricardo Garcia',
}
const disposicao = (slug: string) => {
  const livro = ehEbook(slug) ? EBOOKS[slug] : null
  const nome = NOMES[slug] ?? (livro ? `${livro.titulo} - ${livro.autor}` : slug)
  const ascii = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .-]/g, '').replace(/\s+/g, ' ').trim()
  return `attachment; filename="${ascii}.pdf"; filename*=UTF-8''${encodeURIComponent(nome)}.pdf`
}

async function podeAbrir(req: NextRequest, slug: string): Promise<boolean> {
  // Um livro é um só produto: quem comprou (ou tem link) da versão PT abre também a EN e a ES.
  const { base } = partesEbook(slug)
  const t = req.nextUrl.searchParams.get('t')
  if (verificarEbook(t, slug) || verificarEbook(t, base)) return true
  const sessao = await sessaoDoMembro(req)
  if (!sessao) return false
  // Há livros vendidos como produto único (a ficha PT abre todas as línguas) e livros em que cada
  // língua é uma variante com ficha própria (Circle Hub: PT e EN no mesmo grupo). Vale qualquer das duas.
  const { data: produtos } = await getSupabaseAdmin().from('marketplace_produtos').select('id').in('slug', [...new Set([slug, base])])
  if (!produtos?.length) return false
  const compras = await comprasDoMembro(sessao.userId)
  const agora = new Date().toISOString()
  return produtos.some((p) => temAcessoAoProduto(compras, p.id as string, agora, sessao.perfil))
}

export async function entregarEbook(req: NextRequest, slug: string, rota: string) {
  if (!ehEbook(slug)) return NextResponse.json({ error: 'E-book não encontrado' }, { status: 404 })

  if (!(await podeAbrir(req, slug))) {
    const volta = encodeURIComponent(`${rota}/${slug}${req.nextUrl.search}`)
    return NextResponse.redirect(new URL(`/marketplace/${partesEbook(slug).base}?ebook=sem-acesso&next=${volta}`, req.url))
  }

  const pasta = path.join(process.cwd(), 'conteudo-privado', 'ebooks', slug)
  let pdf = req.nextUrl.searchParams.get('f') === 'pdf'
  // Livros que só existem em PDF (Circle Hub): o link sem ?f=pdf abre o PDF em vez de dar erro.
  if (!pdf) pdf = !(await fs.stat(path.join(pasta, `${slug}.html`)).then(() => true, () => false))
  const ficheiro = path.join(pasta, `${slug}.${pdf ? 'pdf' : 'html'}`)
  try {
    // em stream: os PDFs ilustrados passam os 4,5 MB de resposta de uma função quando vão de uma só vez
    const { size } = await fs.stat(ficheiro)
    const corpo = Readable.toWeb(createReadStream(ficheiro)) as ReadableStream<Uint8Array>
    return new NextResponse(corpo, {
      headers: {
        'Content-Length': String(size),
        'Content-Type': pdf ? 'application/pdf' : 'text/html; charset=utf-8',
        'Content-Disposition': pdf ? disposicao(slug) : 'inline',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Ficheiro indisponível' }, { status: 500 })
  }
}

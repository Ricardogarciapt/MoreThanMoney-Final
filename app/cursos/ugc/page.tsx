/**
 * /cursos/ugc — sala do curso UGC (Íris em PT, Ivy em EN). OCULTO: quem não tem acesso recebe 404
 * (ver lib/cursos/ugc.ts). Admin vê sempre, com uma faixa a lembrar que o curso não está publicado.
 * ?l=pt|en escolhe a língua, ?a=<id> a aula (por omissão a primeira).
 */
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { LINGUAS, acessoAoCurso, aulaPorId, indice, videosDoCurso, type Lingua } from '@/lib/cursos/ugc'
import { sessaoDoMembro } from '@/lib/marketplace/sessao'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Creator OS · Sala do curso', robots: { index: false, follow: false } }

const TEMA: Record<Lingua, { bg: string; painel: string; cor: string; mentora: string }> = {
  pt: { bg: '#0d1411', painel: '#14201B', cor: '#E08A4F', mentora: 'Íris' },
  en: { bg: '#0a0e17', painel: '#0F1420', cor: '#FF6B57', mentora: 'Ivy' },
}

const TX: Record<Lingua, Record<string, string>> = {
  pt: { sala: 'Sala do curso', curso: 'Conteúdo que cresce: Essencial e Pro', aula: 'Aula', tarefa: 'A tua tarefa', semVideo: 'O vídeo desta aula aparece aqui quando for publicado. O texto completo está em baixo.', rotulo: 'A Íris é uma apresentadora criada com IA.', oculto: 'Pré-visualização de admin: o curso ainda não está publicado.', ant: 'Anterior', seg: 'Seguinte', aviso: 'Conteúdo educativo. Não há resultados garantidos de alcance, seguidores ou rendimento.' },
  en: { sala: 'Course room', curso: 'Content that grows: Essentials and Pro', aula: 'Lesson', tarefa: 'Your task', semVideo: 'This lesson’s video appears here once it is published. The full text is below.', rotulo: 'Ivy is an AI-made presenter.', oculto: 'Admin preview: the course is not published yet.', ant: 'Previous', seg: 'Next', aviso: 'Educational content. No guaranteed results in reach, followers or income.' },
}

function embed(url: string): string | null {
  const m = /(?:youtu\.be\/|v=|embed\/)([\w-]{11})/.exec(url)
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0` : null
}

export default async function SalaUgc({ searchParams }: { searchParams: Promise<{ l?: string; a?: string }> }) {
  const sp = await searchParams
  const l: Lingua = (LINGUAS as readonly string[]).includes(sp.l ?? '') ? (sp.l as Lingua) : 'pt'
  if (!(await sessaoDoMembro())) redirect(`/login?redirect=${encodeURIComponent(`/cursos/ugc?l=${l}`)}`)
  const acesso = await acessoAoCurso()
  if (!acesso) notFound()

  const t = TX[l], tema = TEMA[l], mods = indice[l]
  const todas = mods.flatMap((m) => m.aulas.map((a) => a.id))
  const atual = aulaPorId(l, sp.a ?? '') ?? aulaPorId(l, todas[0])!
  const i = todas.indexOf(atual.aula.id)
  const videos = await videosDoCurso(l)
  const url = videos[atual.aula.id]
  const yt = url ? embed(url) : null
  const blocos = atual.aula.blocos
  const tarefa = blocos[blocos.length - 1]
  const href = (id: string) => `?l=${l}&a=${id}`

  return (
    <main className="min-h-screen text-zinc-100" style={{ background: tema.bg }}>
      {acesso === 'admin' && (
        <p className="px-4 py-2 text-center text-xs font-semibold text-black" style={{ background: tema.cor }}>{t.oculto}</p>
      )}
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.25em]" style={{ color: tema.cor }}>{t.sala} · {tema.mentora}</p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl">{t.curso}</h1>
          </div>
          <nav className="flex gap-1 rounded-full border border-white/15 p-1">
            {LINGUAS.map((x) => (
              <Link key={x} href={`?l=${x}&a=${atual.aula.id}`} className={`rounded-full px-3 py-1 text-sm font-semibold uppercase ${x === l ? 'text-black' : 'text-zinc-300'}`} style={x === l ? { background: TEMA[x].cor } : undefined}>{x}</Link>
            ))}
          </nav>
        </header>

        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <aside className="order-2 lg:order-1">
            {mods.map((m) => (
              <div key={m.id} className="mb-5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">{m.nome}</p>
                <ol className="grid gap-1">
                  {m.aulas.map((a) => {
                    const ativa = a.id === atual.aula.id
                    return (
                      <li key={a.id}>
                        <Link href={href(a.id)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${ativa ? 'text-white' : 'text-zinc-400 hover:text-white'}`} style={ativa ? { background: tema.painel, boxShadow: `inset 3px 0 0 ${tema.cor}` } : undefined}>
                          <span className="w-6 shrink-0 text-xs font-bold" style={{ color: tema.cor }}>{String(todas.indexOf(a.id) + 1).padStart(2, '0')}</span>
                          <span className="flex-1">{a.titulo}</span>
                          {videos[a.id] ? <span className="text-xs" style={{ color: tema.cor }}>▶</span> : null}
                        </Link>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ))}
          </aside>

          <article className="order-1 lg:order-2">
            <p className="text-xs uppercase tracking-wider text-zinc-500">{atual.modulo.nome} · {t.aula} {atual.n}</p>
            <h2 className="mb-4 mt-1 font-serif text-2xl sm:text-3xl">{atual.aula.titulo}</h2>

            <div className="mb-2 overflow-hidden rounded-2xl border border-white/10 bg-black" style={{ aspectRatio: '16 / 9' }}>
              {yt ? (
                <iframe src={yt} title={atual.aula.titulo} className="h-full w-full" allow="encrypted-media; picture-in-picture" allowFullScreen />
              ) : url ? (
                <video src={url} controls preload="metadata" className="h-full w-full" />
              ) : (
                <div className="flex h-full items-center justify-center p-6 text-center text-sm text-zinc-400" style={{ background: tema.painel }}>{t.semVideo}</div>
              )}
            </div>
            <p className="mb-6 text-xs text-zinc-500">{t.rotulo}</p>

            <div className="grid gap-4">
              {blocos.slice(0, -1).map((b, k) => (
                <section key={k}>
                  <h3 className="text-base font-semibold" style={{ color: tema.cor }}>{b.t}</h3>
                  <p className="mt-1 leading-relaxed text-zinc-200">{b.f}</p>
                </section>
              ))}
              <section className="rounded-2xl p-5" style={{ background: tema.painel, border: `1px solid ${tema.cor}55` }}>
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: tema.cor }}>{t.tarefa}</p>
                <h3 className="mt-1 text-lg font-semibold">{tarefa.t.replace(/^(Tarefa|Task):\s*/i, '')}</h3>
                <p className="mt-1 leading-relaxed text-zinc-200">{tarefa.f}</p>
              </section>
            </div>

            <nav className="mt-8 flex justify-between gap-3 text-sm font-semibold">
              {i > 0 ? <Link href={href(todas[i - 1])} className="rounded-full border border-white/15 px-4 py-2 hover:border-white/40">← {t.ant}</Link> : <span />}
              {i < todas.length - 1 ? <Link href={href(todas[i + 1])} className="rounded-full px-4 py-2 text-black" style={{ background: tema.cor }}>{t.seg} →</Link> : <span />}
            </nav>
          </article>
        </div>

        <p className="mt-10 border-t border-white/10 pt-6 text-xs text-zinc-500">{t.aviso}</p>
      </div>
    </main>
  )
}

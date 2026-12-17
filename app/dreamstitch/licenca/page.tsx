import { redirect } from 'next/navigation'
import { sessaoDoMembro } from '@/lib/marketplace/sessao'
import { gerarLicenca, temDreamStitch } from '@/lib/dreamstitch/licenca'
import CopiarLicenca from './copiar'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'DreamStitch · Licença', robots: { index: false } }

export default async function LicencaDreamStitch() {
  const sessao = await sessaoDoMembro()
  if (!sessao) redirect('/login?redirect=/dreamstitch/licenca')
  const tem = await temDreamStitch(sessao.userId)

  return (
    <main className="min-h-screen bg-[#0b0a10] text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-2xl border border-white/10 bg-white/5 p-8 space-y-5">
        <img src="/produtos/dreamstitch/dreamstitch-icon-1024.png" alt="" className="w-16 h-16 rounded-xl" />
        <h1 className="text-2xl font-semibold">A tua licença DreamStitch</h1>
        {tem ? (
          <>
            <p className="text-white/70 text-sm">
              Na app, abre o Estúdio IA e carrega em «Ligar licença». Esta página abre-a sozinha; se não abrir,
              copia o código e cola-o lá.
            </p>
            <CopiarLicenca codigo={gerarLicenca(sessao.userId)} />
          </>
        ) : (
          <>
            <p className="text-white/70 text-sm">Esta conta ainda não tem o DreamStitch.</p>
            <a href="/marketplace/dreamstitch" className="inline-block rounded-lg bg-[#D2A63C] px-4 py-2 font-medium text-black">
              Ver o DreamStitch
            </a>
          </>
        )}
      </div>
    </main>
  )
}

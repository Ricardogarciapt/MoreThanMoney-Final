import Link from "next/link"

export const metadata = {
  title: "Scanner Marathon · 6 semanas de acesso gratuito — MoreThanMoney",
  description:
    "Seis semanas, uma estratégia de scanner por semana, com acesso gratuito para todos. Começa terça-feira, 8 de dezembro, pelo DEFY.",
}

const semanas = [
  { n: 1, nome: "DEFY", data: "Terça, 8 dez" },
  { n: 2, nome: "A confirmar", data: "Terça, 15 dez" },
  { n: 3, nome: "A confirmar", data: "Terça, 22 dez" },
  { n: 4, nome: "A confirmar", data: "Terça, 29 dez" },
  { n: 5, nome: "A confirmar", data: "Terça, 5 jan" },
  { n: 6, nome: "A confirmar", data: "Terça, 12 jan" },
]

export default function ScannerMarathonPage() {
  return (
    <main className="min-h-screen bg-[#050505] text-white">
      <section className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-sm uppercase tracking-widest text-[#D2A63C]">Acesso gratuito para todos</p>
        <h1 className="mt-4 text-4xl font-bold md:text-5xl">Scanner Marathon</h1>
        <p className="mt-4 text-lg text-white/80">
          Seis semanas, uma estratégia de scanner por semana. Oferta exclusiva para todos os alunos, sem custo.
          Começa na terça-feira, 8 de dezembro, com o DEFY.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/FreeSession"
            className="rounded-full bg-gradient-to-r from-[#D2A63C] to-[#E9C46A] px-6 py-3 font-semibold text-black"
          >
            Marca o teu lugar
          </Link>
          <Link href="/scanners" className="rounded-full border border-[#D2A63C]/60 px-6 py-3 text-[#E9C46A]">
            Ver os scanners
          </Link>
        </div>

        <h2 className="mt-14 text-2xl font-semibold">Calendário</h2>
        <ul className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10">
          {semanas.map((s) => (
            <li key={s.n} className="flex items-center justify-between px-5 py-4">
              <span className="font-medium">Semana {s.n} · {s.nome}</span>
              <span className="text-sm text-white/60">{s.data}, 21h (Lisboa)</span>
            </li>
          ))}
        </ul>

        <p className="mt-10 text-sm text-white/50">
          Conteúdo educativo, não é consultoria financeira. Negociar envolve risco de perda de capital. Os resultados
          passados não garantem resultados futuros. Trabalhamos com as corretoras parceiras PU Prime e TradeQuo.
        </p>
      </section>
    </main>
  )
}

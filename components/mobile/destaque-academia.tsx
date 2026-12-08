"use client"

import { useEffect, useState } from "react"
import { GraduationCap } from "lucide-react"
import { useI18n } from "@/components/i18n-provider"

/**
 * «NA ACADEMIA» — montra rotativa no topo do feed da app (pedido do Ricardo, 8/12/2026:
 * «promover todos os educadores e cursos aleatoriamente na app»).
 *
 * Lê a MESMA lista pública de salas que o separador Live já usa (/api/live-sessions/streams),
 * baralha-a e mostra 4 salas. Cada abertura da app mostra outra combinação, por isso todos os
 * educadores e cursos passam por aqui sem ninguém ter de escolher quem aparece. Tocar abre a
 * sala no separador Live (deep-link `?tab=live&stream=`), onde o acesso continua a ser decidido
 * pelo servidor. Guarda a lista 10 min na sessão para não repetir o pedido a cada troca de tab.
 */

type Sala = {
  id: string
  title: string
  thumbnail_url?: string | null
  square_image_url?: string | null
  is_live?: boolean
  academy?: { name?: string | null } | null
  educator?: { display_name?: string | null; avatar_url?: string | null; is_active?: boolean } | null
}

const CHAVE = "mtm_destaque_academia_v1"
const VALIDADE_MS = 10 * 60 * 1000
const QUANTAS = 4

function baralhar<T>(lista: T[]): T[] {
  const a = [...lista]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Uma sala por educador primeiro (para todos rodarem), depois as restantes. */
export function escolherDestaques(salas: Sala[], n = QUANTAS): Sala[] {
  const validas = salas.filter((s) => s?.id && s.title && (s.thumbnail_url || s.square_image_url) && s.educator?.is_active !== false)
  const vistos = new Set<string>()
  const primeiro: Sala[] = []
  const resto: Sala[] = []
  for (const s of baralhar(validas)) {
    const chave = s.educator?.display_name || `sala:${s.id}`
    if (vistos.has(chave)) resto.push(s)
    else {
      vistos.add(chave)
      primeiro.push(s)
    }
  }
  return [...primeiro, ...resto].slice(0, n)
}

async function lerSalas(): Promise<Sala[]> {
  try {
    const guardado = sessionStorage.getItem(CHAVE)
    if (guardado) {
      const { em, salas } = JSON.parse(guardado) as { em: number; salas: Sala[] }
      if (Date.now() - em < VALIDADE_MS && Array.isArray(salas)) return salas
    }
  } catch {
    /* sessão indisponível: segue para o pedido */
  }
  const r = await fetch("/api/live-sessions/streams", { cache: "no-store" })
  if (!r.ok) return []
  const j = (await r.json()) as { data?: Sala[] }
  const salas = (j.data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    thumbnail_url: s.thumbnail_url,
    square_image_url: s.square_image_url,
    is_live: s.is_live,
    academy: s.academy ? { name: s.academy.name } : null,
    educator: s.educator
      ? { display_name: s.educator.display_name, avatar_url: s.educator.avatar_url, is_active: s.educator.is_active }
      : null,
  }))
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify({ em: Date.now(), salas }))
  } catch {
    /* ignora */
  }
  return salas
}

export default function DestaqueAcademia() {
  const { lang } = useI18n()
  const pt = lang === "pt"
  const [salas, setSalas] = useState<Sala[]>([])

  useEffect(() => {
    let vivo = true
    lerSalas()
      .then((todas) => {
        if (vivo) setSalas(escolherDestaques(todas))
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [])

  if (salas.length === 0) return null

  return (
    <section className="px-3 pb-1 pt-3" aria-label={pt ? "Na Academia" : "In the Academy"}>
      <div className="mb-2 flex items-center gap-1.5">
        <GraduationCap className="h-4 w-4 text-[#D2A63C]" aria-hidden />
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#E9C46A]">
          {pt ? "Na Academia" : "In the Academy"}
        </h2>
      </div>
      <div className="-mx-3 flex snap-x gap-2.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
        {salas.map((s) => (
          <a
            key={s.id}
            href={`/app-mobile?tab=live&stream=${encodeURIComponent(s.id)}`}
            className="relative w-[46%] min-w-[150px] max-w-[200px] shrink-0 snap-start overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70 transition-colors hover:border-[#D2A63C]/50"
          >
            <div className="relative aspect-[16/10] w-full bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={(s.thumbnail_url || s.square_image_url) as string}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
              {s.is_live && (
                <span className="absolute left-1.5 top-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  {pt ? "AO VIVO" : "LIVE"}
                </span>
              )}
            </div>
            <div className="p-2">
              <p className="line-clamp-2 text-[12px] font-semibold leading-tight text-white">{s.title}</p>
              <p className="mt-0.5 truncate text-[10px] text-gray-400">
                {[s.educator?.display_name, s.academy?.name].filter(Boolean).join(" · ")}
              </p>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}

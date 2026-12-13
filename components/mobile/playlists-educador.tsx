"use client"

/**
 * AS PLAYLISTS DE UM EDUCADOR, para escolher (pedido do Ricardo, 10/12/2026).
 *
 * Classes › pasta (Forex…) › educador › playlists. As fechadas aparecem com cadeado e o nível
 * que as abre: é aqui que o upgrade para Premium ganha valor, por isso nada se esconde.
 * O mesmo seletor aparece no leitor da sala, para mudar de playlist sem sair dela.
 */
import { useState } from "react"
import { Lock, PlayCircle } from "lucide-react"
import { LmsPlaylistSection } from "@/components/live/lms-playlist-section"
import { useT } from "@/components/i18n-provider"
import { TextoAuto } from "@/components/mobile/texto-auto"
import type { SalaDeAula } from "@/lib/lms/aulas"
import { cn } from "@/lib/utils"

type PodeNivel = (tier: string | null | undefined) => boolean

function nivelDaPlaylist(s: SalaDeAula): string | null {
  return s.playlist_access_tier ?? s.access_tier ?? null
}

export function useRotuloNivel() {
  const t = useT()
  return (tier: string | null | undefined): string | null => {
    const n = String(tier ?? "").toLowerCase()
    if (n === "premium" || n === "vip") return t("live.playlistTierPremium")
    if (n === "app_member") return t("live.playlistTierMember")
    return null
  }
}

/** Cartões das playlists do educador (fila horizontal). Tocar abre o leitor. */
export function CartoesPlaylists({
  playlists,
  podeNivel,
  onEscolher,
}: {
  playlists: SalaDeAula[]
  podeNivel: PodeNivel
  onEscolher: (salaId: string) => void
}) {
  const t = useT()
  if (!playlists.length) return null
  return (
    <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
      {playlists.map((p) => {
        const aberta = podeNivel(nivelDaPlaylist(p))
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onEscolher(p.id)}
            className="w-36 shrink-0 snap-start overflow-hidden rounded-xl border border-[#D2A63C]/15 bg-gray-950/80 text-left active:scale-[0.98]"
          >
            <div className="relative aspect-video w-full bg-gray-900">
              {p.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.thumbnail_url} alt="" className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#D2A63C]/20 to-black">
                  <PlayCircle className="h-6 w-6 text-[#D2A63C]/70" aria-hidden />
                </div>
              )}
              {!aberta && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/65">
                  <Lock className="h-4 w-4 text-white/85" aria-hidden />
                </div>
              )}
            </div>
            <div className="p-1.5">
              <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-white">
                <TextoAuto texto={p.playlist_title?.trim() || p.title} />
              </p>
              <p className={cn("mt-0.5 text-[9px]", aberta ? "text-gray-500" : "text-[#D2A63C]")}>
                {aberta ? t("amC.live.playlistOpen") : t("amC.live.playlistLocked")}
              </p>
            </div>
          </button>
        )
      })}
    </div>
  )
}

/** Seletor + leitor: chips com as playlists do educador e o leitor da escolhida. */
export function LeitorPlaylistsEducador({
  playlists,
  inicial,
  podeNivel,
  defaultOpen = true,
}: {
  playlists: SalaDeAula[]
  inicial?: string | null
  podeNivel: PodeNivel
  defaultOpen?: boolean
}) {
  const rotulo = useRotuloNivel()
  const [escolhida, setEscolhida] = useState<string | null>(
    inicial && playlists.some((p) => p.id === inicial) ? inicial : playlists[0]?.id ?? null,
  )
  const atual = playlists.find((p) => p.id === escolhida) ?? playlists[0]
  if (!atual) return null
  return (
    <div className="space-y-2">
      {playlists.length > 1 && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="tablist">
          {playlists.map((p) => {
            const aberta = podeNivel(nivelDaPlaylist(p))
            const ativa = p.id === atual.id
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={ativa}
                onClick={() => setEscolhida(p.id)}
                className={cn(
                  "inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border px-3 text-[11px] font-semibold",
                  ativa ? "border-[#D2A63C] bg-[#D2A63C]/15 text-[#E9C46A]" : "border-zinc-700 text-gray-300",
                )}
              >
                {!aberta && <Lock className="h-3 w-3" aria-hidden />}
                <TextoAuto texto={p.playlist_title?.trim() || p.title} />
              </button>
            )
          })}
        </div>
      )}
      <LmsPlaylistSection
        key={atual.id}
        playlistUrl={atual.playlist_url}
        playlistTitle={atual.playlist_title?.trim() || atual.title}
        canAccess={podeNivel(nivelDaPlaylist(atual))}
        tierLabel={rotulo(nivelDaPlaylist(atual))}
        defaultOpen={defaultOpen}
      />
    </div>
  )
}

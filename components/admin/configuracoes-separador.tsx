"use client"

import type { ReactNode } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Activity, Mail, Navigation, SlidersHorizontal } from "lucide-react"
import CorreioCaixas from "@/components/admin/correio-caixas"
import NavegacaoSettings from "@/components/admin/navegacao-settings"
import ThemeManager from "@/components/admin/theme-manager"
import SettingsManager from "@/components/admin/settings-manager"
import IntegrationsStatusPanel from "@/components/admin/integrations-status-panel"
import ChatChannelsPanel from "@/components/admin/chat-channels-panel"

/**
 * SEPARADOR CONFIGURAÇÕES DO ADMIN (/admin?tab=settings), por grupos em vez de uma coluna comprida:
 *   · Geral        — nome do site, manutenção, registo, aprovações e tema.
 *   · Site e menus — o que aparece na navbar e nos menus.
 *   · Comunicação  — caixas de correio @morethanmoney.pt e canais de chat da app.
 *   · Integrações  — estado em tempo real dos sistemas ligados.
 * O grupo aberto fica no URL (`&s=`), para se poder partilhar ou voltar a ele.
 */

type Grupo = "geral" | "site" | "comunicacao" | "integracoes"

const GRUPOS: Array<{ id: Grupo; rotulo: string; descricao: string; icone: typeof Activity }> = [
  { id: "geral", rotulo: "Geral", descricao: "Site, registo, aprovações e tema", icone: SlidersHorizontal },
  { id: "site", rotulo: "Site e menus", descricao: "Navbar e menus do site", icone: Navigation },
  { id: "comunicacao", rotulo: "Comunicação", descricao: "Correio e canais de chat", icone: Mail },
  { id: "integracoes", rotulo: "Integrações", descricao: "Estado dos sistemas ligados", icone: Activity },
]

function Bloco({ titulo, descricao, children }: { titulo?: string; descricao?: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#D2A63C]/20 bg-gray-950/80 backdrop-blur-sm">
      {titulo && (
        <div className="border-b border-[#D2A63C]/15 px-6 py-4">
          <h2 className="text-lg font-semibold tracking-tight text-[#D2A63C]">{titulo}</h2>
          {descricao && <p className="mt-1 text-sm text-gray-400">{descricao}</p>}
        </div>
      )}
      <div className="p-6">{children}</div>
    </section>
  )
}

export default function ConfiguracoesSeparador() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const pedido = searchParams.get("s") as Grupo | null
  const ativo: Grupo = GRUPOS.some((g) => g.id === pedido) ? (pedido as Grupo) : "geral"

  function abrir(id: Grupo) {
    const p = new URLSearchParams(searchParams.toString())
    p.set("tab", "settings")
    p.set("s", id)
    router.replace(`${pathname}?${p.toString()}`, { scroll: false })
  }

  return (
    <div className="space-y-6">
      <nav className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Grupos de configurações">
        {GRUPOS.map(({ id, rotulo, descricao, icone: Icone }) => {
          const sel = id === ativo
          return (
            <button
              key={id}
              type="button"
              onClick={() => abrir(id)}
              aria-current={sel ? "page" : undefined}
              className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                sel
                  ? "border-[#D2A63C] bg-[#D2A63C]/10 text-[#E9C46A]"
                  : "border-[#D2A63C]/15 bg-gray-950/60 text-gray-300 hover:border-[#D2A63C]/40"
              }`}
            >
              <Icone className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="block text-sm font-semibold">{rotulo}</span>
                <span className="block text-xs text-gray-500">{descricao}</span>
              </span>
            </button>
          )
        })}
      </nav>

      {ativo === "geral" && (
        <div className="space-y-6">
          <Bloco titulo="Configurações gerais" descricao="Nome do site, modo manutenção, registo e aprovações automáticas.">
            <SettingsManager />
          </Bloco>
          <Bloco titulo="Tema" descricao="Cores MTM, aplicadas a todo o site e à app-mobile ao guardar.">
            <ThemeManager />
          </Bloco>
        </div>
      )}

      {ativo === "site" && (
        <Bloco>
          <NavegacaoSettings />
        </Bloco>
      )}

      {ativo === "comunicacao" && (
        <div className="space-y-6">
          <Bloco>
            <CorreioCaixas />
          </Bloco>
          <Bloco titulo="Canais de chat (app-mobile)" descricao="Geral, Trading, Cripto, Ideias Forex, Telegram e Premium, ligados ao separador Chat da app.">
            <ChatChannelsPanel />
          </Bloco>
        </div>
      )}

      {ativo === "integracoes" && (
        <Bloco titulo="Integrações e sistemas" descricao="Estado em tempo real: Supabase, Stripe, MLM, email, Telegram e chat da app-mobile.">
          <IntegrationsStatusPanel />
        </Bloco>
      )}
    </div>
  )
}

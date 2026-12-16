"use client"

import { useState } from "react"
import { Check, Globe } from "lucide-react"
import { useI18n } from "@/components/i18n-provider"
import { applyGoogleTranslate } from "@/lib/i18n/googtrans"

/**
 * Língua do MTM Charts (16/12, Ricardo: «as 5 do onboarding»): as mesmas línguas do /onboarding
 * (português + inglês, espanhol, francês, alemão e italiano). Conduz os dois sistemas do site,
 * como o seletor da navbar: o dicionário nativo (idioma da conta, cookie mtm_lang) e a tradução
 * das páginas que ainda não têm dicionário. Números e preços ficam marcados translate="no".
 */
const LINGUAS: Array<{ code: string; nome: string; bandeira: string }> = [
  { code: "pt", nome: "Português", bandeira: "🇵🇹" },
  { code: "en", nome: "English", bandeira: "🇬🇧" },
  { code: "es", nome: "Español", bandeira: "🇪🇸" },
  { code: "fr", nome: "Français", bandeira: "🇫🇷" },
  { code: "de", nome: "Deutsch", bandeira: "🇩🇪" },
  { code: "it", nome: "Italiano", bandeira: "🇮🇹" },
]

export default function SeletorLingua({ className = "" }: { className?: string }) {
  const { lang, setLang } = useI18n()
  const [aberto, setAberto] = useState(false)
  const atual = LINGUAS.find((l) => l.code === lang) ?? LINGUAS[0]

  const escolher = (code: string) => {
    setAberto(false)
    if (code === lang) return
    setLang(code)
    applyGoogleTranslate(code)
    // A tradução só reprocessa a página no carregamento seguinte (o estado fica gravado na conta).
    setTimeout(() => window.location.reload(), 150)
  }

  return (
    <div className={`relative ${className}`} translate="no">
      <button type="button" onClick={() => setAberto((v) => !v)} aria-haspopup="listbox" aria-expanded={aberto}
        title="Língua · Language" aria-label="Língua · Language"
        className="flex h-8 shrink-0 items-center gap-1 rounded px-2 text-[13px] text-[var(--mc-texto)] hover:bg-[var(--mc-borda)]">
        <Globe className="h-4 w-4" />
        <span className="text-[11px] font-semibold uppercase">{atual.code}</span>
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-[940]" onClick={() => setAberto(false)} aria-hidden />
          <div role="listbox" aria-label="Língua · Language"
            className="fixed inset-x-2 top-12 z-[950] rounded-lg border border-[var(--mc-borda)] bg-[var(--mc-painel)] py-1 shadow-2xl md:absolute md:inset-x-auto md:right-0 md:top-9 md:w-48">
            {LINGUAS.map((l) => (
              <button key={l.code} type="button" role="option" aria-selected={l.code === atual.code} lang={l.code} onClick={() => escolher(l.code)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]">
                <span aria-hidden>{l.bandeira}</span>
                <span className="flex-1">{l.nome}</span>
                {l.code === atual.code && <Check className="h-3.5 w-3.5 text-[var(--mc-ouro)]" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

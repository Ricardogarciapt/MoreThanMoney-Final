"use client"

/**
 * Dicionário próprio do MTM Charts para os textos dos indicadores (títulos e grupos das
 * entradas, opções dos menus, títulos dos plots e textos que o Pine desenha no gráfico).
 * Os Pine da casa misturam PT e EN; aqui cada texto tem a tradução certa nas 6 línguas do
 * onboarding, em vez de deixar o tradutor automático adivinhar termos de trading.
 * Os números variáveis («TP2: 2012.5») casam pelo modelo com «#».
 */
import { useEffect, useState } from "react"
import { definirTradutorTexto } from "@/lib/pine/texto-traduzido"

type Dic = Record<string, string>
const LINGUAS = ["pt", "en", "es", "fr", "de", "it"] as const
type Lingua = (typeof LINGUAS)[number]

const cache: Partial<Record<Lingua, Dic>> = {}
const aCarregar: Partial<Record<Lingua, Promise<Dic>>> = {}
const NUM = /\d+(?:[.,]\d+)*/g

export function normalizarLingua(l: string | null | undefined): Lingua {
  const c = String(l ?? "pt").slice(0, 2).toLowerCase()
  return (LINGUAS as readonly string[]).includes(c) ? (c as Lingua) : "en"
}

function carregar(l: Lingua): Promise<Dic> {
  if (cache[l]) return Promise.resolve(cache[l]!)
  aCarregar[l] ??= (
    l === "pt" ? import("./i18n/pt.json") : l === "en" ? import("./i18n/en.json") : l === "es" ? import("./i18n/es.json")
      : l === "fr" ? import("./i18n/fr.json") : l === "de" ? import("./i18n/de.json") : import("./i18n/it.json")
  ).then((m) => (cache[l] = ((m as { default?: Dic }).default ?? (m as unknown as Dic))))
  return aCarregar[l]!
}

/** Traduz um texto com o dicionário dado (exato; senão pelo modelo com números). */
export function traduzirCom(dic: Dic | undefined, s: string): string {
  if (!dic || !s) return s
  const t = s.trim()
  const exato = dic[t]
  if (exato != null) return s.replace(t, exato)
  const nums = t.match(NUM)
  if (!nums) return s
  const modelo = dic[t.replace(NUM, "#")]
  if (modelo == null) return s
  let k = 0
  return s.replace(t, modelo.replace(/#/g, () => nums[k++] ?? "#"))
}

/** Hook: devolve tr(texto) na língua atual e regista o tradutor do motor Pine. */
export function useTradEstudos(lingua: string | null | undefined): (s: string) => string {
  const l = normalizarLingua(lingua)
  const [dic, setDic] = useState<Dic | undefined>(cache[l])
  useEffect(() => {
    let vivo = true
    setDic(cache[l])
    carregar(l).then((d) => { if (vivo) setDic(d) }).catch(() => {})
    return () => { vivo = false }
  }, [l])
  return (s: string) => traduzirCom(dic, s)
}

/** Liga o tradutor ao desenho do Pine (etiquetas, caixas, tabelas, marcas) enquanto montado. */
export function useTradutorGrafico(lingua: string | null | undefined) {
  const l = normalizarLingua(lingua)
  useEffect(() => {
    let vivo = true
    carregar(l).then((d) => { if (vivo) definirTradutorTexto((s) => traduzirCom(d, s)) }).catch(() => {})
    return () => { vivo = false; definirTradutorTexto(null) }
  }, [l])
}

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

/**
 * Tradução da INTERFACE do MTM Charts com o dicionário próprio (16/12, Ricardo: «com os dicionários
 * já não é preciso» o Google Translate). Em vez de substituir nós (o que parte o React, como faz o
 * tradutor do Google), troca só o texto de cada nó de texto e os atributos title / placeholder /
 * aria-label, e guarda o original para voltar a traduzir quando se muda de língua. Só muda textos
 * que existem no dicionário (preços e símbolos nunca lá estão).
 */
const ATRIBUTOS = ["title", "placeholder", "aria-label"] as const
type Reg = { orig: string; feito: string }

export function useTradutorInterface(lingua: string | null | undefined) {
  const l = normalizarLingua(lingua)
  useEffect(() => {
    if (typeof document === "undefined") return
    let vivo = true
    let obs: MutationObserver | null = null
    const textos = new WeakMap<Text, Reg>()
    const atrs = new WeakMap<Element, Partial<Record<string, Reg>>>()
    const vistos = new Set<WeakRef<Text>>()
    carregar(l).then((dic) => {
      if (!vivo) return
      const tr = (s: string) => (l === "pt" ? s : traduzirCom(dic, s))
      const bloqueado = (el: Element | null) => {
        for (let e = el; e && e !== document.body; e = e.parentElement) {
          // translate="no" protegia os números do tradutor do Google; aqui só mudam textos que estão
          // no dicionário, por isso não conta. Para excluir um bloco: data-sem-traducao.
          if (e.hasAttribute("data-sem-traducao")) return true
          const tag = e.tagName
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA" || tag === "CODE" || tag === "PRE" || (e as HTMLElement).isContentEditable) return true
        }
        return false
      }
      const fazerTexto = (n: Text) => {
        const v = n.nodeValue ?? ""
        if (!/[A-Za-zÀ-ú]{2}/.test(v)) return
        const r = textos.get(n)
        if (r && v === r.feito) return
        if (bloqueado(n.parentElement)) return
        const t = tr(v)
        textos.set(n, { orig: v, feito: t })
        if (!r) vistos.add(new WeakRef(n))
        if (t !== v) n.nodeValue = t
      }
      const fazerAtrs = (el: Element) => {
        let m = atrs.get(el)
        for (const a of ATRIBUTOS) {
          const v = el.getAttribute(a)
          if (!v || !/[A-Za-zÀ-ú]{2}/.test(v)) continue
          const r = m?.[a]
          if (r && v === r.feito) continue
          if (bloqueado(el)) return
          const t = tr(v)
          m ??= {}
          m[a] = { orig: v, feito: t }
          atrs.set(el, m)
          if (t !== v) el.setAttribute(a, t)
        }
      }
      const percorrer = (raiz: Node) => {
        if (raiz.nodeType === 3) { fazerTexto(raiz as Text); return }
        if (raiz.nodeType !== 1) return
        fazerAtrs(raiz as Element)
        const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          if (n.nodeType === 3) fazerTexto(n as Text)
          else fazerAtrs(n as Element)
        }
      }
      percorrer(document.body)
      obs = new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.type === "characterData") fazerTexto(m.target as Text)
          else if (m.type === "attributes") fazerAtrs(m.target as Element)
          else m.addedNodes.forEach(percorrer)
        }
      })
      obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATRIBUTOS] })
    }).catch(() => {})
    return () => {
      vivo = false
      obs?.disconnect()
      // Repõe os originais para a próxima língua partir do português.
      for (const ref of vistos) {
        const n = ref.deref()
        const r = n && textos.get(n)
        if (n && r && n.nodeValue === r.feito && r.orig !== r.feito) n.nodeValue = r.orig
      }
      document.querySelectorAll("[title],[placeholder],[aria-label]").forEach((el) => {
        const m = atrs.get(el)
        if (!m) return
        for (const a of ATRIBUTOS) { const r = m[a]; if (r && el.getAttribute(a) === r.feito && r.orig !== r.feito) el.setAttribute(a, r.orig) }
      })
    }
  }, [l])
}

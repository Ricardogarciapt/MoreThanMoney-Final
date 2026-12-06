"use client"

/**
 * NAVEGAÇÃO DO SITE — o que aparece na navbar, nos menus e nos submenus, e por que ordem.
 *
 * Lê a lista de destinos do registo (lib/navegacao.ts), por isso não há nada para manter aqui:
 * um destino novo no registo aparece nesta secção sozinho. Só guarda o que esconder e a ordem,
 * em site_settings, e o site público aplica sem deploy.
 */

import { useEffect, useMemo, useState } from "react"
import { ChevronDown, ChevronUp, Eye, EyeOff, RefreshCw, Save } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/hooks/use-toast"
import {
  CONFIG_NAVEGACAO_POR_OMISSAO,
  listasNavegacaoParaAdmin,
  sanitizarConfigNavegacao,
  type ConfigNavegacao,
  type DestinoNavegacao,
  type GrupoNavegacao,
} from "@/lib/navegacao"

const ROTULO_GRUPO: Record<GrupoNavegacao, string> = {
  topo: "Entradas de topo",
  apresentacoes: "Apresentações",
  educacao: "Educação",
  trading: "Trading",
  apps: "Apps",
}

function mover<T>(lista: T[], i: number, delta: number): T[] {
  const j = i + delta
  if (j < 0 || j >= lista.length) return lista
  const nova = [...lista]
  ;[nova[i], nova[j]] = [nova[j], nova[i]]
  return nova
}

export default function NavegacaoSettings() {
  const { toast } = useToast()
  const [config, setConfig] = useState<ConfigNavegacao>(CONFIG_NAVEGACAO_POR_OMISSAO)
  const [carregando, setCarregando] = useState(true)
  const [aGravar, setAGravar] = useState(false)
  const [alterado, setAlterado] = useState(false)

  useEffect(() => {
    fetch("/api/admin/navegacao", { credentials: "include" })
      .then((r) => r.json())
      .then((j) => setConfig(sanitizarConfigNavegacao(j?.data)))
      .catch(() => toast({ title: "Não consegui carregar a navegação", variant: "destructive" }))
      .finally(() => setCarregando(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const listas = useMemo(() => listasNavegacaoParaAdmin(config), [config])
  const escondido = (id: string) => config.ocultos.includes(id)

  const alterar = (nova: ConfigNavegacao) => {
    setConfig(nova)
    setAlterado(true)
  }

  const alternarVisivel = (d: DestinoNavegacao, mostrar: boolean) => {
    alterar({
      ...config,
      ocultos: mostrar
        ? config.ocultos.filter((x) => x !== d.id)
        : [...config.ocultos.filter((x) => x !== d.id), d.id],
    })
  }

  const moverTopo = (i: number, delta: number) => {
    alterar({ ...config, ordemTopo: mover(listas.topos, i, delta).map((d) => d.id) })
  }

  const moverFilho = (grupo: GrupoNavegacao, i: number, delta: number) => {
    const lista = listas.filhosPorGrupo[grupo] ?? []
    alterar({
      ...config,
      ordemGrupos: { ...config.ordemGrupos, [grupo]: mover(lista, i, delta).map((d) => d.id) },
    })
  }

  const gravar = async () => {
    setAGravar(true)
    try {
      const r = await fetch("/api/admin/navegacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(config),
      })
      if (!r.ok) throw new Error("falhou")
      setAlterado(false)
      toast({ title: "Navegação guardada", description: "O site já usa a nova configuração." })
    } catch {
      toast({ title: "Erro ao guardar a navegação", variant: "destructive" })
    } finally {
      setAGravar(false)
    }
  }

  const repor = () => alterar(CONFIG_NAVEGACAO_POR_OMISSAO)

  const linha = (d: DestinoNavegacao, nivel: "topo" | "filho", i: number, total: number, onUp: () => void, onDown: () => void) => (
    <div
      key={d.id}
      className={`flex items-center gap-3 rounded-lg border border-white/5 px-3 py-2 ${escondido(d.id) ? "bg-gray-900/40 opacity-60" : "bg-gray-900/70"}`}
    >
      <div className="flex flex-col">
        <button type="button" onClick={onUp} disabled={i === 0} aria-label="Subir" className="text-gray-400 hover:text-[#D2A63C] disabled:opacity-25">
          <ChevronUp className="h-4 w-4" />
        </button>
        <button type="button" onClick={onDown} disabled={i === total - 1} aria-label="Descer" className="text-gray-400 hover:text-[#D2A63C] disabled:opacity-25">
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-white">{d.rotuloPt}</p>
        <p className="truncate text-xs text-gray-500">
          {nivel === "topo" && d.chaveSubmenu ? "Abre menu · " : ""}{d.href}
        </p>
      </div>
      <div className="flex items-center gap-2 text-xs text-gray-400">
        {escondido(d.id) ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4 text-[#D2A63C]" />}
        <span className="w-16 text-right">{escondido(d.id) ? "Escondido" : "Visível"}</span>
        <Switch checked={!escondido(d.id)} onCheckedChange={(v) => alternarVisivel(d, v)} />
      </div>
    </div>
  )

  if (carregando) {
    return (
      <div className="py-10 text-center">
        <RefreshCw className="mx-auto mb-3 h-6 w-6 animate-spin text-[#D2A63C]" />
        <p className="text-sm text-gray-400">A carregar a navegação…</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-[#D2A63C]">Navegação do site</h2>
        <p className="mt-1 text-sm text-gray-400">
          Escolhe o que aparece na navbar e nos menus, e a ordem. Esconder um menu esconde também
          os links dentro dele; o link continua a funcionar para quem o tiver. Aplica-se ao site sem deploy.
        </p>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium uppercase tracking-wide text-gray-300">Navbar (entradas de topo)</h3>
        {listas.topos.map((d, i) => (
          <div key={d.id} className="space-y-2">
            {linha(d, "topo", i, listas.topos.length, () => moverTopo(i, -1), () => moverTopo(i, 1))}
            {d.grupo !== "topo" && (listas.filhosPorGrupo[d.grupo] ?? []).length > 0 && (
              <div className="ml-8 space-y-2 border-l border-[#D2A63C]/20 pl-4">
                <p className="text-xs text-gray-500">Submenu · {ROTULO_GRUPO[d.grupo]}</p>
                {(listas.filhosPorGrupo[d.grupo] ?? []).map((f, j, arr) =>
                  linha(f, "filho", j, arr.length, () => moverFilho(d.grupo, j, -1), () => moverFilho(d.grupo, j, 1)),
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <button
          type="button"
          onClick={repor}
          className="text-sm text-gray-400 underline-offset-4 hover:text-white hover:underline"
        >
          Repor tudo visível e a ordem original
        </button>
        <button
          type="button"
          onClick={gravar}
          disabled={!alterado || aGravar}
          className="inline-flex items-center gap-2 rounded-lg bg-[#D2A63C] px-4 py-2 text-sm font-semibold text-black disabled:opacity-40"
        >
          {aGravar ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar navegação
        </button>
      </div>
    </div>
  )
}

"use client"

import { useEffect, useState } from "react"

/**
 * LIGAR A MUSE.AI (skiv.com) — um ecrã para:
 *  1. gravar a chave da API (fica em integracoes_privadas, nunca volta a aparecer);
 *  2. gerar o URL do conector para pôr no claude.ai (o Claude e os threads passam a mexer na videoteca);
 *  3. ver os vídeos e enviar um por URL.
 * Os agentes do Dashboard já leem a videoteca assim que a chave estiver gravada.
 */

interface Video { svid: string; fid: string; titulo?: string; duracaoSeg?: number; visibilidade?: string; aProcessar?: boolean; visualizacoes?: number; pagina: string; embed: string }
interface Estado { api: string; temChave: boolean; origemChave: string | null; ligada: boolean; erro?: string; conector: boolean; total: number; videos: Video[] }

const cx = "w-full rounded-lg border border-gray-700 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-[#D2A63C]"
const btn = "rounded-lg bg-[#D2A63C] px-5 py-2 font-semibold text-black disabled:opacity-40"
const min = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "")

export default function LigarMuseai() {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [chave, setChave] = useState("")
  const [urlConector, setUrlConector] = useState<string | null>(null)
  const [envio, setEnvio] = useState({ url: "", titulo: "" })
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const ler = async () => {
    const r = await fetch("/api/admin/museai", { cache: "no-store" })
    if (r.ok) setEstado(await r.json())
    else setAviso("Este ecrã é só para o super admin.")
  }
  useEffect(() => { void ler() }, [])

  const post = async (corpo: object) => {
    setOcupado(true)
    setAviso(null)
    try {
      const r = await fetch("/api/admin/museai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) })
      const j = await r.json()
      if (!r.ok || !j.ok) { setAviso(j.erro ?? "Falhou."); return null }
      return j
    } finally {
      setOcupado(false)
    }
  }

  const gravarChave = async () => {
    const j = await post({ acao: "chave", chave })
    if (j) { setChave(""); setEstado(j); setAviso(j.ligada ? "Ligada. Os agentes já veem a videoteca." : `Guardei, mas a muse.ai recusou: ${j.erro ?? ""}`) }
  }
  const gerarConector = async () => {
    if (estado?.conector && !confirm("Gerar um URL novo desliga o conector antigo. Continuar?")) return
    const j = await post({ acao: "conector" })
    if (j) { setUrlConector(j.url); void ler() }
  }
  const enviar = async () => {
    const j = await post({ acao: "enviar", ...envio })
    if (j) { setEnvio({ url: "", titulo: "" }); setAviso(`Enviado (não listado): ${j.video.pagina}. A muse.ai processa uns minutos.`); void ler() }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 text-white">
      <div>
        <h1 className="text-2xl font-bold text-[#E9C46A]">Ligar a muse.ai</h1>
        <p className="mt-1 text-sm text-gray-400">A videoteca (muse.ai, agora skiv.com) ligada ao Claude, aos agentes de conteúdo e ao back-office.</p>
      </div>

      <div className="rounded-xl border border-gray-800 bg-black/40 p-4 text-sm">
        {!estado ? "A ler…" : estado.ligada ? (
          <div className="space-y-1">
            <div>Estado: <b className="text-green-400">ligada</b> · {estado.total} vídeos · chave na {estado.origemChave === "env" ? "Vercel" : "base de dados privada"}</div>
            <div className="text-gray-400">Conector do Claude: {estado.conector ? "gerado" : "por gerar"}</div>
          </div>
        ) : estado.temChave ? <b className="text-red-400">A chave não funciona: {estado.erro}</b> : <b className="text-amber-400">Ainda sem chave da API.</b>}
      </div>

      <section className="space-y-3 rounded-xl border border-[#D2A63C]/40 bg-black/40 p-4">
        <div className="text-sm font-semibold text-[#E9C46A]">1. Chave da API</div>
        <p className="text-xs text-gray-400">Na muse.ai (skiv.com), abre <b>Settings → API</b>, cria uma chave e cola-a aqui. Fica guardada só no servidor.</p>
        <input type="password" value={chave} onChange={(e) => setChave(e.target.value)} placeholder="chave da API" autoComplete="off" className={cx} />
        <button onClick={gravarChave} disabled={ocupado || chave.trim().length < 16} className={btn}>Gravar e testar</button>
      </section>

      <section className="space-y-3 rounded-xl border border-[#D2A63C]/40 bg-black/40 p-4">
        <div className="text-sm font-semibold text-[#E9C46A]">2. Conector para o Claude</div>
        <p className="text-xs text-gray-400">Gera o URL e põe-no em claude.ai → Definições → Conectores → Adicionar conector personalizado (nome «muse.ai MTM»). O URL é a senha: não o partilhes.</p>
        <button onClick={gerarConector} disabled={ocupado} className={btn}>{estado?.conector ? "Gerar URL novo" : "Gerar URL do conector"}</button>
        {urlConector && (
          <div className="space-y-2">
            <input readOnly value={urlConector} onFocus={(e) => e.target.select()} className={`${cx} font-mono text-xs`} />
            <button onClick={() => navigator.clipboard.writeText(urlConector)} className="text-xs text-[#E9C46A] underline">Copiar</button>
            <p className="text-xs text-amber-400">Só aparece agora. Se o perderes, gera outro.</p>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-gray-800 bg-black/40 p-4">
        <div className="text-sm font-semibold text-[#E9C46A]">Enviar um vídeo por URL</div>
        <input value={envio.url} onChange={(e) => setEnvio({ ...envio, url: e.target.value })} placeholder="https://…/video.mp4" className={cx} />
        <input value={envio.titulo} onChange={(e) => setEnvio({ ...envio, titulo: e.target.value })} placeholder="título" className={cx} />
        <button onClick={enviar} disabled={ocupado || !estado?.ligada || !envio.url.startsWith("https://")} className={btn}>{ocupado ? "A enviar…" : "Enviar (não listado)"}</button>
      </section>

      {aviso && <p className="text-sm text-[#E9C46A]">{aviso}</p>}

      {estado?.videos?.length ? (
        <section className="space-y-2">
          <div className="text-sm font-semibold text-[#E9C46A]">Últimos vídeos</div>
          {estado.videos.map((v) => (
            <div key={v.svid} className="flex items-center justify-between gap-3 rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-sm">
              <div className="min-w-0">
                <div className="truncate">{v.titulo || v.svid}</div>
                <div className="text-xs text-gray-500">{min(v.duracaoSeg)} · {v.visibilidade}{v.aProcessar ? " · a processar" : ""}{v.visualizacoes != null ? ` · ${v.visualizacoes} vistas` : ""}</div>
              </div>
              <div className="flex shrink-0 gap-3 text-xs">
                <a href={v.pagina} target="_blank" rel="noreferrer" className="text-[#E9C46A] underline">Abrir</a>
                <button onClick={() => navigator.clipboard.writeText(`<iframe src="${v.embed}" style="width:100%;aspect-ratio:16/9;border:0" allow="fullscreen; autoplay" allowfullscreen></iframe>`)} className="text-gray-300 underline">Copiar embed</button>
              </div>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  )
}

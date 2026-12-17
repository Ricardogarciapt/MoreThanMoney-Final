"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ExternalLink,
  CheckCircle2,
  Circle,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Info,
  Shield,
  TrendingUp,
  User,
  FileText,
  CreditCard,
  Smartphone,
  AlertCircle,
} from "lucide-react"
import Link from "next/link"
import { supabase } from "@/lib/supabase"
import { useToast } from "@/hooks/use-toast"
import { MIN_DEPOSIT } from "@/lib/broker/deposito-minimo"

// Corretora de registo. PU Prime por defeito (site + Android + web); VT Markets só
// no app iOS nativo (que tem o seu próprio fluxo nativo — isto é rede de segurança).
type Broker = { key: string; name: string; referral: string; blurb: string; tags: string[] }
const BROKERS: Record<string, Broker> = {
  puprime: {
    key: "puprime",
    name: "PU Prime",
    // Pelo /abrir-conta e não pelo link fixo: é lá que roda o IB do dia e se contam os cliques.
    // Um link da PU Prime escrito aqui à mão fazia todos os registos desta página caírem no mesmo IB.
    referral: "https://www.morethanmoney.pt/abrir-conta",
    blurb: "Spreads competitivos, execução rápida, MT4/MT5 e depósitos flexíveis. Suporte em português.",
    tags: ["MT4 / MT5", "Execução rápida", "Suporte PT", "Spreads baixos"],
  },
  tradequo: {
    key: "tradequo",
    name: "TradeQuo",
    // Também pelo /abrir-conta, com ?corretora=tradequo: o link de IB fica num só sítio.
    referral: "https://www.morethanmoney.pt/abrir-conta?corretora=tradequo",
    blurb: "Corretora internacional com MT5, conta a partir de valores baixos e registo rápido. Confirma no site se aceita o teu país.",
    tags: ["MT5", "Registo rápido", "Global"],
  },
  vtmarkets: {
    key: "vtmarkets",
    name: "VT Markets",
    referral: "https://www.vtmarkets.net/campaign?cs=7d17097uqs",
    blurb: "Regulada pela ASIC (Austrália) e FSCA (África do Sul). Spreads competitivos, execução rápida e suporte em português.",
    tags: ["Regulada ASIC", "MT4 / MT5", "Suporte PT", "Spreads baixos"],
  },
}

/**
 * Duas corretoras parceiras em pé de igualdade (decisão do Ricardo, 3/12/2026): o membro escolhe.
 * Sem escolha, ou com ?corretora=…, abre a pedida; por omissão PU Prime (o funil do Telegram é PU Prime).
 */
const ESCOLHAS: Broker[] = [BROKERS.puprime, BROKERS.tradequo]

function pickBroker(): Broker {
  if (typeof window !== "undefined") {
    const q = new URLSearchParams(window.location.search).get("corretora")
    if (q && BROKERS[q] && ESCOLHAS.includes(BROKERS[q])) return BROKERS[q]
  }
  return BROKERS.puprime
}

/** O passo do UID — é o último, e é o único que o perfil consegue confirmar sozinho. */
const ID_UID = 7

/**
 * A ordem é a do registo na PU Prime: perfil e verificação primeiro, conta real depois, depósito no
 * fim. O passo da conta Live entrou a 25/10/2026: sem ele havia quem depositasse numa conta Demo,
 * ou ficasse à procura de onde se escolhe a plataforma.
 */
function makeSteps(b: string) {
  return [
    { id: 1, icon: ExternalLink, title: `Abre o registo da ${b} pelo nosso link`, description: `Clica no botão abaixo. Tem de ser por este link: uma conta aberta diretamente no site da ${b} não fica ligada à MTM.`, detail: "Usa o mesmo email que tens na MTM. É por ele que confirmamos que a conta é tua e do grupo MTM.", action: "open_link" as const },
    { id: 2, icon: User, title: "Cria o teu perfil", description: "Nome completo, email, telemóvel e país de residência.", detail: `Usa dados reais: a ${b} é uma corretora regulada e vai confirmar a tua identidade.`, action: null },
    { id: 3, icon: FileText, title: "Verifica a identidade", description: "Envia o Cartão de Cidadão ou o passaporte e um comprovativo de morada recente (fatura ou extrato).", detail: "Demora entre uns minutos e 24 horas. Sem a verificação concluída não consegues depositar.", action: null },
    { id: 4, icon: Shield, title: "Abre uma conta real (Live)", description: "No painel, escolhe abrir conta Live: tipo Standard, plataforma MT5, moeda USD.", detail: `A ${b} envia-te por email o número da conta, a palavra-passe e o servidor. Guarda esse email: vais precisar dele para ligar a conta à MTM.`, action: null },
    { id: 5, icon: CreditCard, title: "Faz o primeiro depósito", description: b === "PU Prime" ? `A partir de ${MIN_DEPOSIT} $ ficas com o bónus da ${b} e passas a MTM Founder: acesso a tudo + Mentoria VIP por 35 €/mês (valida o UID no nosso bot do Telegram), enquanto mantiveres esse saldo.` : `Deposita o valor mínimo que a ${b} indicar no painel. Recomendamos começar com ${MIN_DEPOSIT} $ para teres margem nos lotes mínimos.`, detail: "Podes depositar por transferência, cartão ou carteiras digitais. Deposita só dinheiro de que não precisas.", action: null },
    { id: 6, icon: Smartphone, title: "Instala o MetaTrader 5", description: "Descarrega o MT5 na App Store, na Play Store ou no site da corretora, e entra com os dados do email.", detail: "Se usares o MTM Auto, a ligação faz-se lá dentro com esses mesmos dados.", action: null },
    { id: ID_UID, icon: TrendingUp, title: "Guarda o teu UID na MTM", description: `Copia o número da tua conta ${b} (UID) e guarda-o aqui.`, detail: `O UID é o número da tua conta na ${b} (ex: 12345678), no painel da ${b} depois de entrares. Este passo desbloqueia as salas exclusivas de Trade Ideas.`, action: "save_uid" as const },
  ]
}

export default function AccountOpenPage() {
  const router = useRouter()
  /**
   * Dentro da app iOS esta página não se mostra.
   *
   * A Apple rejeitou a 3.7.2 (02/09/2026) depois de fotografar exactamente este ecrã: angariação
   * para um terceiro financeiro, com KYC e depósito, dentro da app. Esconder o atalho não chega —
   * o revisor pode chegar aqui pelo URL, e foi assim que ele lá chegou da primeira vez.
   *
   * No site e no Android fica tudo igual. O REGISTO DO UID continua a existir no iOS, nas
   * Definições: isso é validação de acesso, não é angariação.
   */
  const [noAppIos, setNoAppIos] = useState<boolean | null>(null)
  useEffect(() => {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : ""
    setNoAppIos(/MTMNativeApp/i.test(ua) && /iPhone|iPad|iPod/i.test(ua))
  }, [])
  const { toast } = useToast()
  const [completedSteps, setCompletedSteps] = useState<number[]>([])
  const [expandedStep, setExpandedStep] = useState<number | null>(1)
  const [copiedLink, setCopiedLink] = useState(false)
  const [uid, setUid] = useState("")
  const [savedUid, setSavedUid] = useState("")
  const [savingUid, setSavingUid] = useState(false)
  // PrimeGate (PrimeVerse): confirma se a conta ficou no ramo MTM. Só aparece com a chave ligada.
  const [pgAtivo, setPgAtivo] = useState(false)
  const [pgEmail, setPgEmail] = useState("")
  const [pgEstado, setPgEstado] = useState<string | null>(null)
  const [pgMensagem, setPgMensagem] = useState<string | null>(null)
  const [linkOpened, setLinkOpened] = useState(false)
  const [broker, setBroker] = useState<Broker>(BROKERS.puprime)
  // As corretoras vêm do admin (/api/corretoras): nome, descrição e link mudam lá e aqui ao mesmo tempo.
  // Enquanto a resposta não chega (ou se falhar), ficam as duas de sempre.
  const [escolhas, setEscolhas] = useState<Broker[]>(ESCOLHAS)

  const STEPS = makeSteps(broker.name)

  useEffect(() => {
    setBroker(pickBroker())
    loadSavedUid()
    fetch("/api/corretoras")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { corretoras?: { slug: string; nome: string; descricao: string | null; url: string }[] } | null) => {
        const lista = (j?.corretoras ?? []).map((c): Broker => ({
          key: c.slug,
          name: c.nome,
          referral: c.url,
          blurb: c.descricao || BROKERS[c.slug]?.blurb || "",
          tags: BROKERS[c.slug]?.tags ?? [],
        }))
        if (!lista.length) return
        setEscolhas(lista)
        const q = new URLSearchParams(window.location.search).get("corretora")
        setBroker(lista.find((b) => b.key === q) ?? lista[0])
      })
      .catch(() => {})
  }, [])

  const loadSavedUid = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) return
      setPgEmail((e) => e || session.user.email || "")
      void fetch("/api/primegate/verificar", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" })
        .then((r) => r.json())
        .then((j) => {
          if (!j?.ok) return
          setPgAtivo(Boolean(j.ativo))
          if (j.email) setPgEmail(j.email)
          setPgEstado(j.estado ?? null)
          setPgMensagem(j.mensagem ?? null)
        })
        .catch(() => {})
      const { data } = await supabase
        .from("profiles")
        .select("broker_uid")
        .eq("id", session.user.id)
        .single()
      if (data?.broker_uid) {
        setSavedUid(data.broker_uid)
        setUid(data.broker_uid)
        // O UID já guardado dá o último passo por feito
        setCompletedSteps(prev => prev.includes(ID_UID) ? prev : [...prev, ID_UID])
      }
    } catch {}
  }

  const toggleStep = (stepId: number) => {
    setExpandedStep(prev => prev === stepId ? null : stepId)
  }

  const markStepDone = (stepId: number) => {
    setCompletedSteps(prev =>
      prev.includes(stepId) ? prev.filter(s => s !== stepId) : [...prev, stepId]
    )
  }

  const handleOpenLink = () => {
    window.open(broker.referral, "_blank", "noopener,noreferrer")
    setLinkOpened(true)
    markStepDone(1)
    setTimeout(() => setExpandedStep(2), 400)
  }

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(broker.referral)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2000)
      toast({ title: "Link copiado!" })
    } catch {}
  }

  const handleSaveUid = async () => {
    if (!uid.trim()) {
      toast({ title: "Insere o teu UID", description: "O campo não pode estar vazio.", variant: "destructive" })
      return
    }
    setSavingUid(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) throw new Error("Sem sessão")
      const { error } = await supabase
        .from("profiles")
        .update({ broker_uid: uid.trim() })
        .eq("id", session.user.id)
      if (error) throw error
      setSavedUid(uid.trim())
      markStepDone(ID_UID)
      toast({
        title: "UID guardado!",
        description: "O teu número de conta foi registado com sucesso.",
      })
      // Reforço PrimeGate: confirma no ramo de IB. Se falhar ou estiver desligado, o UID já ficou guardado.
      let ficaAberto = false
      if (pgAtivo) {
        try {
          const r = await fetch("/api/primegate/verificar", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({ uid: uid.trim(), email: pgEmail.trim() || undefined }),
          })
          const j = await r.json()
          if (j?.ok && j.ativo) {
            setPgEstado(j.estado ?? null)
            setPgMensagem(j.mensagem ?? null)
            ficaAberto = j.estado !== "confirmed"
          } else if (j?.error) {
            setPgMensagem(j.error)
            ficaAberto = true
          }
        } catch {}
      }
      if (!ficaAberto) setTimeout(() => setExpandedStep(null), 500)
    } catch (err) {
      console.error(err)
      toast({ title: "Erro ao guardar UID", description: "Tenta novamente.", variant: "destructive" })
    } finally {
      setSavingUid(false)
    }
  }

  const allDone = completedSteps.length >= STEPS.length

  // `null` = ainda não se sabe. Não se pinta nada até saber, senão o ecrã pisca o conteúdo
  // que se está a tentar não mostrar.
  if (noAppIos !== false) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center p-6">
        {noAppIos === true && (
          <div className="max-w-sm text-center">
            <p className="text-[15px] text-gray-300">
              A abertura de conta na corretora faz-se no nosso site, fora da app.
            </p>
            <button
              onClick={() => router.back()}
              className="mt-5 rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-200"
            >
              Voltar
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <div
        className="sticky top-0 z-10 bg-gray-900/95 backdrop-blur-sm border-b border-gray-800 px-4 py-3 flex items-center gap-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top, 0px))" }}
      >
        <button
          onClick={() => router.back()}
          className="p-2 rounded-lg hover:bg-gray-800 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-gray-400" />
        </button>
        <div className="flex-1">
          <h1 className="font-bold text-white text-base">Abrir Conta na Corretora</h1>
          <p className="text-xs text-gray-400">{broker.name} — Corretora parceira MTM</p>
        </div>
        <div className="w-8 h-8 rounded-lg bg-[#D2A63C]/10 border border-[#D2A63C]/30 flex items-center justify-center">
          <TrendingUp className="w-4 h-4 text-[#D2A63C]" />
        </div>
      </div>

      <div className="px-4 py-5 space-y-5 pb-10">

        {/* Escolha da corretora: as duas parceiras lado a lado */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
          <p className="text-sm font-medium text-white mb-3">Escolhe a corretora</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Corretora">
            {escolhas.map(b => (
              <button
                key={b.key}
                role="radio"
                aria-checked={broker.key === b.key}
                onClick={() => { setBroker(b); setLinkOpened(false) }}
                className={`rounded-lg px-3 py-2.5 text-sm font-semibold border transition-colors ${
                  broker.key === b.key
                    ? "bg-[#D2A63C]/15 border-[#D2A63C] text-[#E9C46A]"
                    : "bg-gray-800 border-gray-700 text-gray-300 hover:border-gray-500"
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-gray-500 mt-3 leading-relaxed">
            A MoreThanMoney recebe uma comissão de referência de ambas as corretoras, sem custo extra para ti.
            O trading envolve risco de perda de capital. Conteúdo educativo, não é consultoria financeira.
          </p>
        </div>

        {/* Hero banner */}
        <div className="rounded-2xl overflow-hidden bg-gradient-to-br from-gray-900 to-gray-800 border border-[#D2A63C]/20">
          <div className="h-1.5 bg-gradient-to-r from-[#D2A63C] to-[#BB8525]" />
          <div className="p-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#D2A63C]/10 border border-[#D2A63C]/30 flex items-center justify-center flex-shrink-0">
                <Shield className="w-6 h-6 text-[#D2A63C]" />
              </div>
              <div>
                <h2 className="font-bold text-white text-lg leading-tight">{broker.name} — Corretora Parceira</h2>
                <p className="text-sm text-gray-300 mt-1 leading-relaxed">
                  {broker.blurb}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {broker.tags.map(tag => (
                    <span
                      key={tag}
                      className="text-xs px-2 py-0.5 rounded-full bg-[#D2A63C]/10 text-[#D2A63C] border border-[#D2A63C]/20"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Progress */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-white">O teu progresso</span>
            <span className="text-sm text-[#D2A63C] font-semibold">{completedSteps.length}/{STEPS.length}</span>
          </div>
          <div className="w-full bg-gray-800 rounded-full h-2">
            <div
              className="bg-gradient-to-r from-[#D2A63C] to-[#BB8525] h-2 rounded-full transition-all duration-500"
              style={{ width: `${(completedSteps.length / STEPS.length) * 100}%` }}
            />
          </div>
          {allDone && (
            <div className="mt-3 flex items-center gap-2 text-green-400 text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>Conta configurada! Já tens acesso às salas de Trade Ideas.</span>
            </div>
          )}
        </div>

        {/* Steps */}
        <div className="space-y-3">
          {STEPS.map(step => {
            const Icon = step.icon
            const isCompleted = completedSteps.includes(step.id)
            const isExpanded = expandedStep === step.id

            return (
              <div
                key={step.id}
                className={`bg-gray-900 rounded-xl border transition-all duration-200 overflow-hidden ${
                  isCompleted
                    ? "border-green-500/30 bg-green-500/5"
                    : isExpanded
                    ? "border-[#D2A63C]/40"
                    : "border-gray-800"
                }`}
              >
                {/* Step header */}
                <button
                  onClick={() => toggleStep(step.id)}
                  className="w-full flex items-center gap-3 p-4 text-left"
                >
                  {/* Step number / check */}
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold transition-colors ${
                    isCompleted
                      ? "bg-green-500/20 text-green-400"
                      : isExpanded
                      ? "bg-[#D2A63C]/20 text-[#D2A63C]"
                      : "bg-gray-800 text-gray-400"
                  }`}>
                    {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : step.id}
                  </div>

                  {/* Icon */}
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    isCompleted ? "bg-green-500/10" : "bg-gray-800"
                  }`}>
                    <Icon className={`w-5 h-5 ${isCompleted ? "text-green-400" : isExpanded ? "text-[#D2A63C]" : "text-gray-400"}`} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className={`font-semibold text-sm ${isCompleted ? "text-green-300" : "text-white"}`}>
                      {step.title}
                    </p>
                    {!isExpanded && (
                      <p className="text-xs text-gray-500 truncate mt-0.5">{step.description}</p>
                    )}
                  </div>

                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-gray-500 flex-shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-gray-500 flex-shrink-0" />
                  )}
                </button>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="px-4 pb-4 space-y-3">
                    <p className="text-sm text-gray-300 leading-relaxed">{step.description}</p>

                    {/* Detail box */}
                    <div className="flex gap-2 bg-gray-800/60 rounded-lg p-3">
                      <Info className="w-4 h-4 text-[#D2A63C] flex-shrink-0 mt-0.5" />
                      <p className="text-xs text-gray-400 leading-relaxed">{step.detail}</p>
                    </div>

                    {/* Step 1 actions — open link */}
                    {step.action === "open_link" && (
                      <div className="space-y-2">
                        <button
                          onClick={handleOpenLink}
                          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#D2A63C] to-[#BB8525] text-black font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                        >
                          <ExternalLink className="w-4 h-4" />
                          Abrir {broker.name} com o nosso link
                        </button>
                        <button
                          onClick={handleCopyLink}
                          className="w-full py-2.5 px-4 rounded-xl bg-gray-800 text-gray-300 font-medium text-sm flex items-center justify-center gap-2 hover:bg-gray-700 transition-colors"
                        >
                          {copiedLink ? (
                            <><Check className="w-4 h-4 text-green-400" /> Copiado!</>
                          ) : (
                            <><Copy className="w-4 h-4" /> Copiar link</>
                          )}
                        </button>
                        {linkOpened && (
                          <button
                            onClick={() => { markStepDone(1); setExpandedStep(2) }}
                            className="w-full py-2.5 px-4 rounded-xl border border-green-500/30 text-green-400 text-sm font-medium flex items-center justify-center gap-2"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Já abri o link — marcar como feito
                          </button>
                        )}
                      </div>
                    )}

                    {/* Último passo — guardar o UID */}
                    {step.action === "save_uid" && (
                      <div className="space-y-3">
                        {savedUid && (
                          <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2">
                            <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                            <p className="text-sm text-green-300">
                              UID guardado: <span className="font-mono font-bold">{savedUid}</span>
                            </p>
                          </div>
                        )}
                        <div>
                          <label className="text-xs text-gray-400 mb-1.5 block">Número de conta {broker.name} (UID)</label>
                          <input
                            type="text"
                            value={uid}
                            onChange={e => setUid(e.target.value)}
                            placeholder="Ex: 12345678"
                            className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-[#D2A63C]/50 font-mono"
                          />
                        </div>
                        {pgAtivo && (
                          <div>
                            <label htmlFor="pg-email" className="text-xs text-gray-400 mb-1.5 block">Email com que te registaste na {broker.name}</label>
                            <input
                              id="pg-email"
                              type="email"
                              autoComplete="email"
                              value={pgEmail}
                              onChange={e => setPgEmail(e.target.value)}
                              placeholder="o.teu@email.com"
                              className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-[#D2A63C]/50"
                            />
                            <p className="mt-1 text-[11px] text-gray-500">Serve só para confirmarmos que a tua conta ficou ligada à MTM.</p>
                          </div>
                        )}
                        {pgAtivo && pgMensagem && (
                          <div
                            role="status"
                            aria-live="polite"
                            className={`rounded-lg border px-3 py-2 text-sm whitespace-pre-line ${pgEstado === "confirmed" ? "border-green-500/20 bg-green-500/10 text-green-300" : "border-[#D2A63C]/30 bg-[#D2A63C]/10 text-[#E9C46A]"}`}
                          >
                            {pgMensagem}
                          </div>
                        )}
                        <button
                          onClick={handleSaveUid}
                          disabled={savingUid}
                          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#D2A63C] to-[#BB8525] text-black font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-transform"
                        >
                          {savingUid ? "A guardar..." : (
                            <><Check className="w-4 h-4" /> Guardar UID</>
                          )}
                        </button>
                        <p className="text-xs text-gray-500 text-center">
                          Podes actualizar este número a qualquer momento nas Definições.
                        </p>
                      </div>
                    )}

                    {/* Generic done button for steps without actions */}
                    {step.action === null && (
                      <button
                        onClick={() => {
                          markStepDone(step.id)
                          const next = STEPS.find(s => s.id === step.id + 1)
                          if (next) setExpandedStep(next.id)
                          else setExpandedStep(null)
                        }}
                        className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all ${
                          isCompleted
                            ? "bg-gray-800 text-gray-400"
                            : "bg-[#D2A63C]/10 border border-[#D2A63C]/30 text-[#D2A63C] hover:bg-[#D2A63C]/20"
                        }`}
                      >
                        {isCompleted ? (
                          <><CheckCircle2 className="w-4 h-4 text-green-400" /> Concluído</>
                        ) : (
                          <><Circle className="w-4 h-4" /> Marcar como feito</>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Warning disclaimer */}
        <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4 flex gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-yellow-300 mb-1">Aviso de risco</p>
            <p className="text-xs text-gray-400 leading-relaxed">
              O trading de CFDs e Forex envolve um risco elevado de perda de capital. Investe apenas o que podes perder.
              A MTM não é responsável pelas operações que realizas na tua conta de corretora.
            </p>
          </div>
        </div>

        {/* Support link */}
        <div className="text-center pb-2">
          <p className="text-xs text-gray-500">
            Tens dúvidas?{" "}
            <a
              href="mailto:suporte@morethanmoney.pt"
              className="text-[#D2A63C] underline"
            >
              Contacta o suporte MTM
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}

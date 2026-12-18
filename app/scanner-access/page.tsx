"use client"

import { useEffect, useState, useRef, type RefObject } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog"
import type { TradingViewWidgetRef } from "@/components/trading-view-widget"
import ProtectedPage from "@/components/protected-page"
import TradingJournalCalendar from "@/components/trading-journal-calendar"
import TradingJournal from "@/components/trading-journal"
import ScannerMobile from "@/components/mobile/scanner-mobile"
import AlertasMtm from "@/components/alertas-mtm"
import { useIsMobile } from "@/hooks/use-mobile"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/contexts/auth-context"
import { 
  House,
  ChevronRight,
  Brain,
  RefreshCw,
  Clock,
  Target,
  Shield,
  TrendingUp,
  ChartColumn,
  BarChart3,
  Zap,
  Crown,
  Waves,
  Skull,
  Loader2,
  BookOpen,
  Bell,
  Calculator,
  ClipboardList,
} from "lucide-react"

interface ChecklistItem {
  id: string
  label: string
  checked: boolean
}

interface ChecklistSection {
  title: string
  icon: any
  color: string
  bgColor: string
  borderColor: string
  items: ChecklistItem[]
}

export default function ScannerAccessPage() {
  const [mounted, setMounted] = useState(false)
  const isMobile = useIsMobile()
  const { toast } = useToast()
  const { user, isAdmin } = useAuth()
  const tradingViewWidgetRef = useRef<TradingViewWidgetRef>(null)
  const [showJournalCalendar, setShowJournalCalendar] = useState(false)
  const [showTradingJournal, setShowTradingJournal] = useState(false)
  const [showScreener, setShowScreener] = useState(false)
  const [showAlerts, setShowAlerts] = useState(false)

  // Clique num alerta → encaminha o chart do scanner para o símbolo/timeframe/scanner do sinal
  const [scannerSymbol, setScannerSymbol] = useState<string | undefined>()
  const [scannerInterval, setScannerInterval] = useState<string | undefined>()
  const [scannerStudies, setScannerStudies] = useState<("Goldkiller" | "MTMScanner" | "Sensei" | "AurumFlow" | "TrendShot")[] | undefined>()
  const handleSelectAlert = ({ tvSymbol, interval, scannerKey }: { tvSymbol: string; interval: string; scannerKey: "Goldkiller" | "MTMScanner" | "Sensei" | "AurumFlow" | "TrendShot" }) => {
    setScannerSymbol(tvSymbol)
    setScannerInterval(interval)
    setScannerStudies([scannerKey])
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" })
  }

  // Checklist Trading
  const [checklistSections, setChecklistSections] = useState<ChecklistSection[]>([
    {
      title: "Rotina Pre-Trading",
      icon: Clock,
      color: "text-blue-400",
      bgColor: "bg-blue-500/10",
      borderColor: "border-blue-500/30",
      items: [
        { id: "1", label: "Verificar notícias económicas do dia", checked: false },
        { id: "2", label: "Analisar calendário económico", checked: false },
        { id: "3", label: "Verificar correlações entre mercados", checked: false },
        { id: "4", label: "Revisar posições abertas", checked: false }
      ]
    },
    {
      title: "Estratégia de Saída",
      icon: Target,
      color: "text-green-400",
      bgColor: "bg-green-500/10",
      borderColor: "border-green-500/30",
      items: [
        { id: "5", label: "Definir stop loss para cada posição", checked: false },
        { id: "6", label: "Estabelecer take profit targets", checked: false },
        { id: "7", label: "Planificar saída parcial", checked: false }
      ]
    },
    {
      title: "Gestão de Risco",
      icon: Shield,
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      borderColor: "border-red-500/30",
      items: [
        { id: "8", label: "Calcular risco por trade (1-2% do capital)", checked: false },
        { id: "9", label: "Verificar exposição total do portfólio", checked: false },
        { id: "10", label: "Confirmar posição sizing correto", checked: false }
      ]
    },
    {
      title: "Estratégia de Entrada",
      icon: TrendingUp,
      color: "text-purple-400",
      bgColor: "bg-purple-500/10",
      borderColor: "border-purple-500/30",
      items: [
        { id: "11", label: "Identificar setups de entrada válidos", checked: false },
        { id: "12", label: "Confirmar confirmação de sinal", checked: false },
        { id: "13", label: "Verificar alinhamento com tendência", checked: false }
      ]
    },
    {
      title: "Gestão da Trade",
      icon: ChartColumn,
      color: "text-orange-400",
      bgColor: "bg-orange-500/10",
      borderColor: "border-orange-500/30",
      items: [
        { id: "14", label: "Monitorizar posições abertas", checked: false },
        { id: "15", label: "Ajustar stops se necessário", checked: false },
        { id: "16", label: "Registar resultados e aprendizagens", checked: false }
      ]
    }
  ])
  
  const handleCheckboxChange = (sectionIndex: number, itemIndex: number) => {
    setChecklistSections(prev => {
      const newSections = [...prev]
      newSections[sectionIndex].items[itemIndex].checked = !newSections[sectionIndex].items[itemIndex].checked
      return newSections
    })
  }
  
  const handleResetChecklist = () => {
    setChecklistSections(prev => prev.map(section => ({
      ...section,
      items: section.items.map(item => ({ ...item, checked: false }))
    })))
  }
  
  const totalItems = checklistSections.reduce((sum, section) => sum + section.items.length, 0)
  const completedItems = checklistSections.reduce((sum, section) => 
    sum + section.items.filter(item => item.checked).length, 0
  )
  const progressPercentage = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

  useEffect(() => {
    setMounted(true)
    loadChecklistProgress()
  }, [])

  // Carregar progresso da checklist do Supabase
  const loadChecklistProgress = async () => {
    try {
      const response = await fetch('/api/checklist', {
        credentials: 'include',
        cache: 'no-store'
      })
      const data = await response.json()
      
      // Só atualizar se houver dados válidos e não vazios
      if (data.success && 
          data.progress && 
          data.progress.checklist_data?.sections && 
          Array.isArray(data.progress.checklist_data.sections) &&
          data.progress.checklist_data.sections.length > 0) {
        // Validar estrutura dos dados antes de aplicar
        const sections = data.progress.checklist_data.sections
        const isValid = sections.every((section: any) => 
          section && 
          section.title && 
          Array.isArray(section.items) && 
          section.items.length > 0
        )
        
        if (isValid) {
          // Mapear ícones de string para componentes (se necessário)
          const iconMap: Record<string, any> = {
            Clock, Target, Shield, TrendingUp, ChartColumn
          }
          
          const restoredSections = sections.map((section: any) => {
            // Ícone deve ser um componente React (função) ou string mapeável; nunca renderizar objeto
            let icon = section.icon
            if (typeof icon === 'string' && iconMap[icon]) {
              icon = iconMap[icon]
            } else if (typeof icon !== 'function') {
              icon = Clock
            }
            
            return {
              ...section,
              icon: icon,
              // Garantir que cores existem
              color: section.color || "text-blue-400",
              bgColor: section.bgColor || "bg-blue-500/10",
              borderColor: section.borderColor || "border-blue-500/30"
            }
          })
          
          // Restaurar estado da checklist apenas se os dados forem válidos
          setChecklistSections(restoredSections)
        } else {
          console.warn('Dados da checklist inválidos, mantendo estado padrão')
        }
      }
      // Se não houver dados ou estiverem vazios, manter o estado inicial padrão
    } catch (error) {
      console.error('Erro ao carregar checklist:', error)
      // Continuar com estado padrão se falhar
    }
  }

  // Salvar progresso da checklist no Supabase
  const saveChecklistProgress = async (sections: ChecklistSection[]) => {
    try {
      const totalItems = sections.reduce((acc, section) => acc + section.items.length, 0)
      const completedItems = sections.reduce(
        (acc, section) => acc + section.items.filter(item => item.checked).length,
        0
      )

      await fetch('/api/checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          checklist_data: {
            sections: sections
          },
          total_items: totalItems,
          completed_items: completedItems
        })
      })
    } catch (error) {
      console.error('Erro ao salvar checklist:', error)
    }
  }

  // Adicionar XP quando página é visualizada (apenas uma vez por sessão)
  useEffect(() => {
    if (mounted) {
      const viewedKey = 'scanner_access_viewed'
      if (!sessionStorage.getItem(viewedKey)) {
        fetch('/api/xp/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            action_type: 'scanner_access_view',
            action_description: 'Visualizou página Scanner Access'
          })
        }).catch(err => console.error('Erro ao adicionar XP:', err))
        sessionStorage.setItem(viewedKey, 'true')
      }
    }
  }, [mounted])

  const handleCheckboxChangeWithSave = async (sectionIndex: number, itemIndex: number) => {
    const wasChecked = checklistSections[sectionIndex].items[itemIndex].checked
    
    // Atualizar estado
    handleCheckboxChange(sectionIndex, itemIndex)
    
    // Aguardar atualização do estado e depois salvar
    setTimeout(async () => {
      const newSections = [...checklistSections]
      newSections[sectionIndex].items[itemIndex].checked = !wasChecked
      
      // Salvar no Supabase
      await saveChecklistProgress(newSections)
      
      // Adicionar XP quando item é marcado (não quando desmarcado)
      if (!wasChecked) {
        // Adicionar XP para item da checklist
        fetch('/api/xp/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            action_type: 'scanner_checklist_item',
            action_description: `Item marcado: ${newSections[sectionIndex].items[itemIndex].label}`
          })
        }).catch(err => console.error('Erro ao adicionar XP:', err))
        
        // Verificar se checklist completa e adicionar XP bônus
        const totalItems = newSections.reduce((acc, section) => acc + section.items.length, 0)
        const completedItems = newSections.reduce(
          (acc, section) => acc + section.items.filter(item => item.checked).length,
          0
        )
        
        if (completedItems === totalItems && totalItems > 0) {
          // Checklist completa - adicionar XP bônus
          fetch('/api/xp/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              action_type: 'scanner_complete_checklist',
              action_description: 'Checklist completa!'
            })
          }).catch(err => console.error('Erro ao adicionar XP bônus:', err))
        }
      }
    }, 100)
  }

  const handleReset = () => {
    handleResetChecklist()
    const resetSections = checklistSections.map(section => ({
      ...section,
      items: section.items.map(item => ({ ...item, checked: false }))
    }))
    // Salvar estado resetado
    saveChecklistProgress(resetSections)
  }

  if (!mounted) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-black">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin text-mtm-primary mx-auto mb-4" />
          <p className="text-gray-400">A carregar...</p>
        </div>
      </div>
    )
  }

  if (isMobile) {
    return (
      <ProtectedPage redirectPath="/login?redirect=/scanner-access" loadingMessage="A verificar acesso ao scanner...">
        <ScannerMobile
          integration="scanner-access"
          showScreener={showScreener}
          externalSymbol={scannerSymbol}
          externalInterval={scannerInterval}
          externalStudies={scannerStudies}
          alturaGraficoVh={85}
        />
      </ProtectedPage>
    )
  }

  return (
    <ProtectedPage redirectPath="/login?redirect=/scanner-access" loadingMessage="A verificar acesso ao scanner...">
      <main className="scanner-access-page min-h-screen bg-black text-white">
        {/* Breadcrumb */}
        <nav className="bg-black/50 border-b border-gold-500/10">
          <div className="container mx-auto px-4 py-2">
            <ol className="flex items-center space-x-2 text-sm">
              <li className="flex items-center">
                <Link href="/" className="text-gray-400 hover:text-gold-400 flex items-center">
                  <House className="h-3 w-3 mr-1" />
                  <span className="sr-only">Início</span>
                </Link>
              </li>
              <li className="flex items-center">
                <ChevronRight className="h-4 w-4 text-gray-500 mx-1" />
                <span className="text-gold-400">Scanner Access</span>
              </li>
            </ol>
          </div>
        </nav>
        {/* TradingView Widget + Screener - Full Width */}
        <div className="w-full px-2 md:px-4 mb-8 md:mb-12">
          <div className="max-w-[98%] mx-auto overflow-visible bg-gradient-to-br from-[#BB8525]/20 to-[#D2A63C]/10 rounded-lg border border-[#D2A63C]/30 p-3 md:p-6 backdrop-blur-sm hover:border-[#F3F3E6]/50 transition-all duration-300">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4 md:mb-6">
              <h2 className="text-lg md:text-2xl font-semibold text-[#F3F3E6] flex items-center">
                <span className="mr-2">🔍</span>
                Scanner MoreThanMoney ao Vivo
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  variant={showScreener ? "default" : "outline"}
                  className={
                    showScreener
                      ? "bg-[#D2A63C] text-black hover:bg-[#BB8525]"
                      : "border-[#D2A63C]/60 text-[#D2A63C] hover:bg-[#D2A63C]/10"
                  }
                  onClick={() => setShowScreener((prev) => !prev)}
                >
                  <BarChart3 className="h-4 w-4 mr-2" />
                  {showScreener ? "Esconder Screener" : "Mostrar Screener / Heatmap"}
                </Button>
                <Button
                  variant={showAlerts ? "default" : "outline"}
                  className={
                    showAlerts
                      ? "bg-[#D2A63C] text-black hover:bg-[#BB8525]"
                      : "border-[#D2A63C]/60 text-[#D2A63C] hover:bg-[#D2A63C]/10"
                  }
                  onClick={() => setShowAlerts((prev) => !prev)}
                >
                  <Bell className="h-4 w-4 mr-2" />
                  {showAlerts ? "Esconder Alertas" : "Alertas MTM"}
                </Button>
              </div>
            </div>
            <ScannerMobile
              integration="scanner-access"
              showScreener={showScreener}
              widgetRef={tradingViewWidgetRef as RefObject<TradingViewWidgetRef>}
              externalSymbol={scannerSymbol}
              externalInterval={scannerInterval}
              externalStudies={scannerStudies}
              alturaGraficoVh={85}
            />
          </div>
        </div>

        {/* Painel de Alertas MTM */}
        {showAlerts && (
          <div className="w-full px-2 md:px-4 mb-8 md:mb-12">
            <div className="max-w-[98%] mx-auto bg-gradient-to-br from-[#BB8525]/10 to-black rounded-lg border border-[#D2A63C]/30 p-3 md:p-6 backdrop-blur-sm">
              <AlertasMtm onSelectAlert={handleSelectAlert} />
            </div>
          </div>
        )}

        <div className="container mx-auto px-4">

          {/* Checklist de Trading */}
          <div className="mb-12">
            <Card className="bg-black/50 border-amber-500/30">
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg md:text-xl font-semibold text-white flex items-center">
                      <Brain className="h-5 w-5 md:h-6 md:w-6 mr-2 text-amber-400" />
                      Checklist de Trading
                    </CardTitle>
                    <p className="text-xs md:text-sm text-gray-300 mt-2">
                      Complete todos os passos antes de iniciar uma nova trade para maximizar as suas hipóteses de sucesso
                    </p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs md:text-sm">
                      {completedItems}/{totalItems} Completo
                    </Badge>
                    <Button
                      variant="outline"
                      onClick={handleReset}
                      className="border-amber-500 text-amber-400 hover:bg-amber-500/10 bg-black/50 text-xs md:text-sm"
                    >
                      <RefreshCw className="h-3 w-3 md:h-4 md:w-4 mr-1 md:mr-2" />
                      <span className="hidden md:inline">Reset</span>
                      <span className="md:hidden">↺</span>
                    </Button>
                  </div>
                </div>
                <div className="w-full bg-black/50 rounded-full h-3 mt-4">
                  <div
                    className="bg-gradient-to-r from-amber-500 to-amber-600 h-3 rounded-full transition-all duration-500"
                    style={{ width: `${progressPercentage}%` }}
                  ></div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 md:space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                  {checklistSections.map((section, sectionIndex) => {
                    const SectionIcon = typeof section.icon === 'function' ? section.icon : Clock
                    const sectionProgress = (section.items.filter(item => item.checked).length / section.items.length) * 100
                    
                    return (
                      <Card key={sectionIndex} className={`${section.bgColor} ${section.borderColor} border-2`}>
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2 flex-1 min-w-0">
                              <SectionIcon className={`h-4 w-4 md:h-5 md:w-5 ${section.color} flex-shrink-0`} />
                              <CardTitle className={`text-base md:text-lg font-semibold ${section.color} truncate`}>
                                {section.title}
                              </CardTitle>
                            </div>
                            <Badge className="bg-white/10 text-white border-white/20 text-xs ml-2 flex-shrink-0">
                              {section.items.filter(item => item.checked).length}/{section.items.length}
                            </Badge>
                          </div>
                          <div className="w-full bg-[#1a1a1a] rounded-full h-2 mt-2">
                            <div
                              className={`h-2 rounded-full transition-all duration-500 ${
                                sectionProgress === 0 ? 'bg-red-500' : 
                                sectionProgress === 100 ? 'bg-green-500' : 'bg-yellow-500'
                              }`}
                              style={{ width: `${sectionProgress}%` }}
                            ></div>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {section.items.map((item, itemIndex) => (
                              <div key={item.id} className="flex items-start space-x-3">
                                <Checkbox
                                  id={item.id}
                                  checked={item.checked}
                                  onCheckedChange={() => handleCheckboxChangeWithSave(sectionIndex, itemIndex)}
                                  className="mt-1"
                                />
                                <label
                                  htmlFor={item.id}
                                  className="text-sm leading-relaxed cursor-pointer transition-colors text-gray-200 hover:text-white"
                                >
                                  {item.label}
                                </label>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>

                {/* 18/12: a calculadora de posição e o plano de trading vivem no MTM Charts (painel lateral).
                    Aqui fica o atalho para lá e o diário, que continua desta página. */}
                <Card className="bg-gradient-to-r from-[#1a1a1a] to-[#2d2d2d] border-2 border-purple-500/50">
                  <CardHeader>
                    <CardTitle className="text-lg md:text-xl font-semibold text-purple-400 flex items-center">
                      <Zap className="h-5 w-5 mr-2" />
                      📋 Plano, risco e diário
                    </CardTitle>
                    <p className="text-sm text-gray-400">
                      A calculadora de risco e o plano de trading estão no MTM Charts, ao lado do gráfico, com a ficha do símbolo e o risco do teu plano.
                    </p>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-3">
                      <Button asChild className="bg-[#D2A63C] hover:bg-[#E9C46A] text-black border-0">
                        <Link href="/mtmcharts?painel=calculadora">
                          <Calculator className="h-4 w-4 mr-2" />
                          Calculadora de risco
                        </Link>
                      </Button>
                      <Button asChild className="bg-purple-600 hover:bg-purple-700 text-white border-0">
                        <Link href="/mtmcharts?painel=plano">
                          <ClipboardList className="h-4 w-4 mr-2" />
                          Plano de trading
                        </Link>
                      </Button>

                      {/* 2. Trading Journal */}
                      <Dialog open={showTradingJournal} onOpenChange={setShowTradingJournal}>
                        <DialogTrigger asChild>
                          <Button className="bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white border-0">
                            <BookOpen className="h-4 w-4 mr-2" />
                            Trading Journal
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto bg-gray-900 border-green-500/30">
                          <DialogHeader>
                            <DialogTitle className="text-2xl font-bold text-green-400 flex items-center">
                              <BookOpen className="h-6 w-6 mr-2" />
                              Trading Journal
                            </DialogTitle>
                            <DialogDescription className="text-gray-400">
                              Regista e analisa os teus trades com journaling profissional
                            </DialogDescription>
                          </DialogHeader>
                          <TradingJournal />
                        </DialogContent>
                      </Dialog>

                      {/* 3. Ver Desempenho */}
                      <Dialog open={showJournalCalendar} onOpenChange={setShowJournalCalendar}>
                        <DialogTrigger asChild>
                          <Button className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white border-0">
                            <ChartColumn className="h-4 w-4 mr-2" />
                            Ver Desempenho
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto bg-gray-900 border-purple-500/30">
                          <DialogHeader>
                            <DialogTitle className="text-2xl font-bold text-purple-400 flex items-center">
                              <ChartColumn className="h-6 w-6 mr-2" />
                              Calendário de Desempenho
                            </DialogTitle>
                            <DialogDescription className="text-gray-400">
                              Acompanhe as tuas métricas principais de trading
                            </DialogDescription>
                          </DialogHeader>
                          <TradingJournalCalendar />
                        </DialogContent>
                      </Dialog>
                    </div>
                  </CardContent>
                </Card>

                {/* Dicas */}
                <div className="bg-[#1a1a1a]/60 p-4 rounded-lg border border-[#D2A63C]/20">
                  <h3 className="text-sm font-semibold text-[#D2A63C] mb-3 flex items-center">
                    <span className="mr-2">💡</span>
                    Dicas para Trading de Sucesso
                  </h3>
                  <div className="grid md:grid-cols-2 gap-x-4 gap-y-2 text-gray-400 text-xs">
                    <div>
                      <strong className="text-white">🎯 Consistência:</strong> Siga sempre o mesmo processo para cada trade
                    </div>
                    <div>
                      <strong className="text-white">📊 Gestão de Risco:</strong> Nunca arrisque mais de 2% do seu capital
                    </div>
                    <div>
                      <strong className="text-white">⏰ Timing:</strong> Aguarde pela confirmação antes de entrar
                    </div>
                    <div>
                      <strong className="text-white">📈 Tendência:</strong> Trade sempre na direção da tendência dominante
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

        </div>
      </main>
    </ProtectedPage>
  )
}

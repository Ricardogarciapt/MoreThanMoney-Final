'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, Eye, EyeOff, Smartphone, Globe, Check, Loader2, CheckCircle2, XCircle, ChevronLeft, Tag } from 'lucide-react'
import Link from 'next/link'
import { buildOAuthCallbackUrl, OAUTH_PENDING_REG_KEY } from '@/lib/oauth-flow'
import { useT } from '@/components/i18n-provider'
import { FOUNDER_HREF, MEMBRO_A_VENDA, MIN_DEPOSIT, NOME_FOUNDER, OFERTAS_PREMIUM, PRECO_FOUNDER } from '@/lib/escada-precos'

type PlanId = 'app_member_monthly' | 'app_member_annual' | 'premium_monthly' | 'premium_annual'
type BillingCycle = 'monthly' | 'annual'

const PLANS = {
  app_member: {
    name: 'Pack Membro',
    description: 'App mobile · Ferramentas de Trading · Live Sessions',
    features: ['App MTM System (iOS/Android)', 'Ferramentas de trading exclusivas', 'Live Sessions MTM', 'Suporte por email'],
    color: '#D2A63C',
    monthly: { price: 35, label: '35€/mês', id: 'app_member_monthly' as PlanId },
    annual:  { price: 28, label: '28€/mês · 336€/ano', id: 'app_member_annual' as PlanId },
  },
  premium: {
    name: 'Pack Premium',
    description: 'Plano único com tudo incluído (17/12/2026)',
    features: OFERTAS_PREMIUM.map((o) => `${o.nome} · ${o.valor}`),
    color: '#7C3AED',
    monthly: { price: 65, label: '65€/mês', id: 'premium_monthly' as PlanId },
    annual:  { price: 52, label: '52€/mês · 624€/ano', id: 'premium_annual' as PlanId },
  },
}

export default function AppMobileRegisterPage() {
  // O MESMO formulário do site (app/register/page.tsx) e as MESMAS mensagens, nos 21 idiomas: as
  // validações estavam aqui escritas em português, e quem se registava pela app lia-as em
  // português fosse qual fosse o idioma escolhido.
  const t = useT()
  const [selectedPlan, setSelectedPlan] = useState<'app_member' | 'premium'>(MEMBRO_A_VENDA ? 'app_member' : 'premium')
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly')
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    phone: '',
    whatsapp: '',
    sponsorUsername: '',
  })
  const [sponsorStatus, setSponsorStatus] = useState<{ valid: boolean; name?: string } | null>(null)
  const [validatingSponsor, setValidatingSponsor] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [couponCode, setCouponCode] = useState('')
  const [showCoupon, setShowCoupon] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const router = useRouter()
  const searchParams = useSearchParams()
  const infoMessage = searchParams.get('message')
  const refSponsor = searchParams.get('ref')

  useEffect(() => {
    if (refSponsor?.trim()) {
      const sponsor = refSponsor.trim()
      setFormData((prev) => ({ ...prev, sponsorUsername: prev.sponsorUsername || sponsor }))
      localStorage.setItem('mtm_ref_sponsor', sponsor.toLowerCase())
      void validateSponsor(sponsor)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refSponsor])

  const activePlan = PLANS[selectedPlan]
  const activePricing = billingCycle === 'annual' ? activePlan.annual : activePlan.monthly

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const validateSponsor = async (username: string) => {
    if (!username.trim()) { setSponsorStatus(null); return }
    setValidatingSponsor(true)
    try {
      const res = await fetch(`/api/mlm/validate-sponsor?username=${encodeURIComponent(username.trim())}`)
      const data = await res.json()
      setSponsorStatus(data)
    } catch {
      setSponsorStatus({ valid: false })
    } finally {
      setValidatingSponsor(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!formData.full_name.trim()) { setError(t('register.errorFullNameRequired')); return }
    if (!formData.email.trim()) { setError(t('register.errorEmailRequired')); return }
    if (!formData.username.trim()) { setError(t('register.errorUsernameRequired')); return }
    // Telemóvel obrigatório: sem ele não há follow-up por WhatsApp nem recuperação de conta.
    if (!formData.phone.trim()) { setError(t('register.errorPhoneRequired')); return }
    if (formData.password.length < 6) { setError(t('register.errorPasswordShort')); return }
    if (formData.password !== formData.confirmPassword) { setError(t('register.errorPasswordMismatch')); return }

    setIsLoading(true)

    try {
      const regToken = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

      const pendingCoupon = couponCode.trim().toUpperCase()
      if (pendingCoupon) {
        localStorage.setItem('mtm_pending_coupon', pendingCoupon)
        // Cupão de PARCERIA (creator/UGC): concede Premium+VIP pelo prazo do cupão SEM cartão.
        // Cria a conta e resgata direto — não vai ao Stripe.
        try {
          const vr = await fetch('/api/coupons/validate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: pendingCoupon }),
          }).then((r) => r.json()).catch(() => null)
          if (vr?.valid === true && vr?.type === 'partnership') {
            const reg = await fetch('/api/auth/register-trial', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: formData.email,
                password: formData.password,
                full_name: formData.full_name,
                username: formData.username,
                sponsorUsername: formData.sponsorUsername || undefined,
              }),
            })
            if (!reg.ok) {
              const e = await reg.json().catch(() => ({}))
              setError(e.error || 'Erro ao criar conta')
              setIsLoading(false)
              return
            }
            const { data: si } = await supabase.auth.signInWithPassword({
              email: formData.email,
              password: formData.password,
            })
            const token = si.session?.access_token
            if (token) {
              await fetch('/api/partnership/redeem', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ code: pendingCoupon }),
              }).catch(() => {})
            }
            window.location.href = '/app-mobile'
            return
          }
        } catch {
          /* segue fluxo normal (Stripe) se a validação falhar */
        }
      }

      localStorage.setItem(`mtm_pending_reg_${regToken}`, JSON.stringify({
        email: formData.email,
        password: formData.password,
        full_name: formData.full_name,
        username: formData.username,
        phone: formData.phone || '',
        whatsapp: formData.whatsapp || '',
        sponsor_username: formData.sponsorUsername || '',
        plan: selectedPlan,
        billing: billingCycle,
        created_at: Date.now(),
      }))

      if (formData.sponsorUsername.trim()) {
        localStorage.setItem('mtm_ref_sponsor', formData.sponsorUsername.trim().toLowerCase())
      }

      const planId = `${selectedPlan}_${billingCycle}`
      const checkoutRes = await fetch('/api/stripe/register-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          email: formData.email,
          fullName: formData.full_name,
          username: formData.username,
          phone: formData.phone || '',
          regToken,
          sponsorUsername: formData.sponsorUsername || '',
          couponCode: couponCode.trim().toUpperCase() || undefined,
        }),
      })

      if (!checkoutRes.ok) {
        const err = await checkoutRes.json().catch(() => ({}))
        if (err.error?.includes('não encontrado') || err.error?.includes('não configurado')) {
          setError(t('register.errorPlanUnavailable'))
        } else {
          setError(err.error || t('register.errorCheckout'))
        }
        localStorage.removeItem(`mtm_pending_reg_${regToken}`)
        setIsLoading(false)
        return
      }

      const { url } = await checkoutRes.json()
      if (!url) {
        setError(t('register.errorRedirect'))
        localStorage.removeItem(`mtm_pending_reg_${regToken}`)
        setIsLoading(false)
        return
      }

      window.location.href = url
    } catch (err: any) {
      setError(err.message || 'Erro inesperado. Tenta novamente.')
      setIsLoading(false)
    }
  }

  const handleGoogleRegister = async () => {
    setIsLoading(true)
    setError('')
    try {
      sessionStorage.setItem(
        OAUTH_PENDING_REG_KEY,
        JSON.stringify({
          plan: selectedPlan,
          billing: billingCycle,
          sponsor_username: formData.sponsorUsername || '',
          coupon_code: couponCode.trim().toUpperCase() || '',
          created_at: Date.now(),
        })
      )

      const redirectTo = buildOAuthCallbackUrl(window.location.origin, {
        flow: 'register',
        redirect: '/app-mobile',
      })

      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: { access_type: 'offline', prompt: 'select_account' },
        },
      })
      if (oauthError) { setError(oauthError.message); setIsLoading(false); return }
      if (data?.url) window.location.href = data.url
      else { setError('Erro ao gerar URL do Google'); setIsLoading(false) }
    } catch {
      setError('Erro ao iniciar registo com Google')
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl space-y-6">

        {/* Back button → /app-mobile/login (not browser history) */}
        <div className="flex items-center">
          <button
            onClick={() => router.push('/app-mobile/login')}
            className="flex items-center gap-1 text-[#D2A63C] text-sm font-medium active:opacity-60 transition-opacity"
          >
            <ChevronLeft className="w-5 h-5" />
            Voltar
          </button>
        </div>

        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#D2A63C] mb-4">
            <span className="text-black font-black text-2xl">M</span>
          </div>
          <h1 className="text-3xl font-bold text-white">Criar Conta MTM</h1>
          <p className="text-gray-400 mt-2">Escolhe o teu plano e começa hoje</p>
        </div>

        {/* Billing Toggle */}
        <div className="flex justify-center">
          <div className="inline-flex rounded-xl bg-gray-900 p-1 border border-gray-800">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all ${billingCycle === 'monthly' ? 'bg-white text-black shadow' : 'text-gray-400 hover:text-white'}`}
            >
              Mensal
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all ${billingCycle === 'annual' ? 'bg-white text-black shadow' : 'text-gray-400 hover:text-white'}`}
            >
              Anual
              <span className="ml-2 text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full">-20%</span>
            </button>
          </div>
        </div>

        {/* Plan Cards */}
        {/* 17/12/2026: o pack Membro saiu da venda; o Founder é a rota corretora (página própria). */}
        <a href={FOUNDER_HREF} className="mb-3 block rounded-xl border border-[#D2A63C] bg-[#D2A63C]/10 p-3 text-sm text-white/90">
          🏆 <b>{NOME_FOUNDER} · {PRECO_FOUNDER}</b>: conta numa corretora parceira com pelo menos {MIN_DEPOSIT} € lá, sempre → acesso a tudo + Mentoria VIP. <span className="text-[#E9C46A] underline">Ver se tenho direito</span>
        </a>
        <div className={`grid gap-4 ${MEMBRO_A_VENDA ? 'md:grid-cols-2' : ''}`}>
          {((MEMBRO_A_VENDA ? ['app_member', 'premium'] : ['premium']) as ('app_member' | 'premium')[]).map((planKey) => {
            const plan = PLANS[planKey]
            const pricing = billingCycle === 'annual' ? plan.annual : plan.monthly
            const isSelected = selectedPlan === planKey
            return (
              <button
                key={planKey}
                onClick={() => setSelectedPlan(planKey)}
                className={`text-left p-5 rounded-2xl border-2 transition-all ${
                  isSelected
                    ? `border-[${plan.color}] bg-[${plan.color}]/10`
                    : 'border-gray-800 bg-gray-900/40 hover:border-gray-600'
                }`}
                style={isSelected ? { borderColor: plan.color, backgroundColor: `${plan.color}18` } : {}}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {planKey === 'app_member' ? (
                        <Smartphone className="w-4 h-4" style={{ color: plan.color }} />
                      ) : (
                        <Globe className="w-4 h-4" style={{ color: plan.color }} />
                      )}
                      <span className="font-bold text-white">{plan.name}</span>
                    </div>
                    <div className="text-2xl font-black mt-1" style={{ color: plan.color }}>
                      {pricing.label}
                    </div>
                  </div>
                  <div
                    className="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-1"
                    style={{ borderColor: isSelected ? plan.color : '#4B5563' }}
                  >
                    {isSelected && (
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: plan.color }} />
                    )}
                  </div>
                </div>
                <p className="text-gray-400 text-xs mb-3">{plan.description}</p>
                <ul className="space-y-1.5">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-xs text-gray-300">
                      <Check className="w-3.5 h-3.5 shrink-0" style={{ color: plan.color }} />
                      {f}
                    </li>
                  ))}
                </ul>
                {planKey === 'premium' && (
                  <div className="mt-3 text-xs px-2 py-1 rounded-full text-center font-semibold" style={{ backgroundColor: `${plan.color}25`, color: plan.color }}>
                    Mais popular
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {/* Registration Form */}
        <Card className="bg-gray-900/50 border-gray-800">
          <CardHeader>
            <CardTitle className="text-lg text-white">
              Criar conta — <span style={{ color: activePlan.color }}>{activePlan.name}</span>
              <span className="text-gray-400 font-normal text-sm ml-2">({activePricing.label})</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {infoMessage && (
                <div className="bg-amber-500/15 border border-amber-500/40 rounded-lg p-3 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
                  <span className="text-amber-200 text-sm">{infoMessage}</span>
                </div>
              )}
              {error && (
                <div className="bg-red-500/20 border border-red-500 rounded-lg p-3 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />
                  <span className="text-red-500 text-sm">{error}</span>
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="full_name" className="text-gray-300">Nome Completo *</Label>
                  <Input id="full_name" name="full_name" type="text" value={formData.full_name}
                    onChange={handleInputChange} className="bg-gray-800 border-gray-700 text-white"
                    placeholder="O teu nome completo" required disabled={isLoading} />
                </div>
                <div>
                  <Label htmlFor="username" className="text-gray-300">Nome de Utilizador *</Label>
                  <Input id="username" name="username" type="text" value={formData.username}
                    onChange={handleInputChange} className="bg-gray-800 border-gray-700 text-white"
                    placeholder="nome_utilizador" required disabled={isLoading} />
                </div>
              </div>

              <div>
                <Label htmlFor="email" className="text-gray-300">Email *</Label>
                <Input id="email" name="email" type="email" value={formData.email}
                  onChange={handleInputChange} className="bg-gray-800 border-gray-700 text-white"
                  placeholder="email@exemplo.com" required disabled={isLoading} />
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="phone" className="text-gray-300">Telefone</Label>
                  <Input id="phone" name="phone" type="tel" value={formData.phone}
                    onChange={handleInputChange} className="bg-gray-800 border-gray-700 text-white"
                    placeholder="+351 912 345 678" required disabled={isLoading} />
                </div>
                <div>
                  <Label htmlFor="whatsapp" className="text-gray-300">WhatsApp</Label>
                  <Input id="whatsapp" name="whatsapp" type="tel" value={formData.whatsapp}
                    onChange={handleInputChange} className="bg-gray-800 border-gray-700 text-white"
                    placeholder="+351 912 345 678" disabled={isLoading} />
                </div>
              </div>

              <div>
                <Label htmlFor="sponsorUsername" className="text-gray-300">
                  Código do patrocinador <span className="text-gray-500 font-normal">(opcional)</span>
                </Label>
                <div className="relative">
                  <Input
                    id="sponsorUsername"
                    name="sponsorUsername"
                    type="text"
                    value={formData.sponsorUsername}
                    onChange={handleInputChange}
                    onBlur={() => validateSponsor(formData.sponsorUsername)}
                    className="bg-gray-800 border-gray-700 text-white pr-8"
                    placeholder="Username de quem te convidou"
                    disabled={isLoading}
                  />
                  {validatingSponsor && (
                    <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-gray-400" />
                  )}
                </div>
                {sponsorStatus !== null && !validatingSponsor && (
                  <div className={`flex items-center gap-1.5 mt-1 text-xs ${sponsorStatus.valid ? 'text-green-400' : 'text-red-400'}`}>
                    {sponsorStatus.valid ? (
                      <><CheckCircle2 className="w-3.5 h-3.5" /> Patrocinador: {sponsorStatus.name}</>
                    ) : (
                      <><XCircle className="w-3.5 h-3.5" /> Utilizador não encontrado</>
                    )}
                  </div>
                )}
              </div>

              <div>
                <Label htmlFor="password" className="text-gray-300">Palavra-passe *</Label>
                <div className="relative">
                  <Input id="password" name="password" type={showPassword ? "text" : "password"}
                    value={formData.password} onChange={handleInputChange}
                    className="bg-gray-800 border-gray-700 text-white pr-10"
                    placeholder="Mínimo 6 carateres" required disabled={isLoading} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-300" tabIndex={-1}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <Label htmlFor="confirmPassword" className="text-gray-300">Confirmar Palavra-passe *</Label>
                <div className="relative">
                  <Input id="confirmPassword" name="confirmPassword" type={showConfirmPassword ? "text" : "password"}
                    value={formData.confirmPassword} onChange={handleInputChange}
                    className="bg-gray-800 border-gray-700 text-white pr-10"
                    placeholder="Confirma a tua palavra-passe" required disabled={isLoading} />
                  <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-300" tabIndex={-1}>
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Coupon Section */}
              <div>
                {!showCoupon ? (
                  <button
                    type="button"
                    onClick={() => setShowCoupon(true)}
                    className="text-xs text-gray-500 hover:text-[#D2A63C] transition-colors"
                  >
                    Tens um cupão de desconto?
                  </button>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-gray-300 text-sm">
                      Cupão de desconto <span className="text-gray-500 font-normal">(opcional)</span>
                    </Label>
                    <div className="relative">
                      <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#D2A63C]" />
                      <Input
                        type="text"
                        placeholder="Código de cupão"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        disabled={isLoading}
                        autoComplete="off"
                        className="pl-9 bg-gray-800 border-gray-700 text-white uppercase tracking-wider"
                        autoFocus
                      />
                    </div>
                  </div>
                )}
              </div>

              <Button type="submit" disabled={isLoading} size="lg"
                className="w-full font-semibold text-black"
                style={{ background: `linear-gradient(135deg, ${activePlan.color}, ${selectedPlan === 'premium' ? '#5B21B6' : '#BB8525'})` }}>
                {isLoading ? (
                  <><Loader2 className="mr-2 h-5 w-5 animate-spin" />A preparar pagamento...</>
                ) : (
                  <>💳 Pagar e criar conta — {activePlan.name}</>
                )}
              </Button>

              <p className="text-xs text-center text-gray-500 -mt-1">
                🔒 Serás redirecionado para o Stripe para pagamento seguro. Após confirmação, a tua conta é criada automaticamente.
              </p>

              <div className="relative my-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-700" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-gray-900 text-gray-400">Ou regista-te com</span>
                </div>
              </div>

              <Button type="button" onClick={handleGoogleRegister} disabled={isLoading}
                className="w-full bg-white hover:bg-gray-100 text-gray-900" size="lg">
                {isLoading ? (
                  <><Loader2 className="mr-2 h-5 w-5 animate-spin" />A processar...</>
                ) : (
                  <>
                    <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    Google
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 text-center space-y-2">
              <p className="text-gray-400 text-sm">
                Já tens uma conta?{' '}
                <Link href="/app-mobile/login" className="text-[#D2A63C] hover:underline font-medium">Iniciar Sessão</Link>
              </p>
              <p className="text-gray-600 text-xs">
                Subscrição auto-renovável. Cancela a qualquer momento.{' '}
                <br />
                Ao criar conta aceitas os nossos{" "}
                <Link href="/terms" className="text-[#D2A63C] hover:underline">
                  Termos de Serviço
                </Link>{" "}
                e{" "}
                <Link href="/privacidade" className="text-[#D2A63C] hover:underline">
                  Política de Privacidade
                </Link>
                .
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

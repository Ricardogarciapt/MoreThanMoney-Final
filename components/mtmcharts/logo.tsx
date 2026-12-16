/** Marca do MTM Charts (16/12): três velas que desenham um M e a linha a subir, ouro sobre carvão. */
export function MarcaMtmCharts({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="mcg-ouro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F3D77E" /><stop offset="1" stopColor="#C08F2B" /></linearGradient>
        <linearGradient id="mcg-fundo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1A1B20" /><stop offset="1" stopColor="#0A0B0E" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#mcg-fundo)" />
      <rect x="1" y="1" width="62" height="62" rx="13" fill="none" stroke="#D2A63C" strokeOpacity=".35" strokeWidth="1.5" />
      <g fill="url(#mcg-ouro)">
        <rect x="16.5" y="12" width="2" height="40" rx="1" /><rect x="13" y="18" width="9" height="28" rx="2" />
        <rect x="31" y="22" width="2" height="22" rx="1" /><rect x="27.5" y="27" width="9" height="12" rx="2" />
        <rect x="45.5" y="12" width="2" height="40" rx="1" /><rect x="42" y="18" width="9" height="28" rx="2" />
      </g>
      <path d="M10 50 L26 40 L36 44 L54 26" fill="none" stroke="#0A0B0E" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 50 L26 40 L36 44 L54 26" fill="none" stroke="#F3D77E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="54" cy="26" r="2.6" fill="#F3D77E" />
    </svg>
  )
}

export default function LogoMtmCharts({ comTexto = true }: { comTexto?: boolean }) {
  return (
    <span className="flex items-center gap-1.5" translate="no">
      <MarcaMtmCharts className="h-6 w-6 shrink-0" />
      {comTexto && <span className="hidden whitespace-nowrap text-[14px] font-extrabold tracking-tight lg:inline"><span className="text-[#D2A63C]">MTM</span> <span className="font-semibold text-[var(--mc-forte)]">Charts</span></span>}
    </span>
  )
}

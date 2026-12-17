'use client'
import { useEffect, useState } from 'react'

export default function CopiarLicenca({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false)
  const ligar = `dreamstitch://licenca?c=${encodeURIComponent(codigo)}`
  useEffect(() => {
    // Abre a app já com a licença (se estiver instalada); se não, nada acontece.
    const t = setTimeout(() => {
      window.location.href = ligar
    }, 400)
    return () => clearTimeout(t)
  }, [ligar])
  return (
    <div className="space-y-3">
      <code className="block break-all rounded-lg bg-black/40 p-3 text-xs text-[#E9C46A]">{codigo}</code>
      <div className="flex gap-3">
        <button
          onClick={() => navigator.clipboard.writeText(codigo).then(() => setCopiado(true))}
          className="rounded-lg bg-[#D2A63C] px-4 py-2 text-sm font-medium text-black"
        >
          {copiado ? 'Copiado' : 'Copiar código'}
        </button>
        <a href={ligar} className="rounded-lg border border-white/20 px-4 py-2 text-sm">
          Abrir na app
        </a>
      </div>
    </div>
  )
}

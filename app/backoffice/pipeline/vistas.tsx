/**
 * O SELETOR DE VISTAS DO PIPELINE (30/11/2026). Um só separador com tudo o que se faz com os contactos:
 * lista, quadro, fila de WhatsApp, conversas de WhatsApp e conversas de Telegram. Só ligações: cada
 * vista tem as suas próprias fechaduras de acesso, por isso o seletor não decide quem vê o quê.
 */
const VISTAS: Array<{ id: string; rotulo: string }> = [
  { id: 'lista', rotulo: 'Lista' },
  { id: 'quadro', rotulo: 'Quadro' },
  { id: 'fila', rotulo: 'Fila de WhatsApp' },
  { id: 'whatsapp', rotulo: 'Conversas WhatsApp' },
  { id: 'telegram', rotulo: 'Conversas Telegram' },
  { id: 'chamadas', rotulo: 'Chamadas' },
]

export function VistaCentral({ atual, children }: { atual: string; children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <nav aria-label="Vistas do pipeline" className="flex flex-wrap gap-1.5 rounded-xl border border-white/[0.06] bg-zinc-950/60 p-1.5">
        {VISTAS.map((v) => (
          <a
            key={v.id}
            href={v.id === 'lista' ? '/backoffice/pipeline' : `/backoffice/pipeline?vista=${v.id}`}
            className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
              v.id === atual ? 'bg-[#D2A63C]/15 font-medium text-[#E9C46A]' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {v.rotulo}
          </a>
        ))}
      </nav>
      {children}
    </div>
  )
}

import { COR_LIGACAO, type Ligacao } from '@/lib/mtmfunded/ligacoes-contas'

/**
 * As etiquetas «a que sistema está ligada» de uma conta (lib/mtmfunded/ligacoes-contas.ts).
 * As mesmas no /admin e no painel pessoal. Sem ligações diz-se «Sem ligações» (só WebTrader),
 * para nunca ficar a dúvida entre «não está ligada» e «não carregou».
 */
export default function EtiquetasLigacao({ ligacoes, vazio = true }: { ligacoes: Ligacao[] | null | undefined; vazio?: boolean }) {
  if (!ligacoes) return null
  if (!ligacoes.length) {
    return vazio ? <span className="rounded border border-zinc-700/70 px-1.5 py-0.5 text-[10px] text-zinc-500" title="Não é mestre, não copia nem é copiada, e não está ligada ao T2T nem à app MTM Auto.">Sem ligações · só WebTrader</span> : null
  }
  return (
    <span className="inline-flex flex-wrap gap-1">
      {ligacoes.map((l, i) => (
        <span
          key={`${l.tipo}-${i}`}
          title={l.detalhe}
          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] ${l.tipo === 'mestre_rota' ? 'font-bold' : 'font-semibold'}`}
          style={{ color: COR_LIGACAO[l.tipo], background: `${COR_LIGACAO[l.tipo]}1f`, border: `1px solid ${COR_LIGACAO[l.tipo]}40` }}
        >
          {l.rotulo}
        </span>
      ))}
    </span>
  )
}

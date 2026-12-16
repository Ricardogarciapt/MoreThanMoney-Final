/** Condições de alerta de preço (iguais às do TradingView). Sem dependências: serve cliente e servidor. */
export type CondicaoPreco =
  | 'cruza' | 'cruza_acima' | 'cruza_abaixo' | 'maior' | 'menor'
  | 'entra_canal' | 'sai_canal' | 'dentro_canal' | 'fora_canal' | 'sobe_pct' | 'desce_pct'

/** Condições que precisam do segundo campo (preco2). */
export const CONDICOES_COM_DOIS = new Set<CondicaoPreco>(['entra_canal', 'sai_canal', 'dentro_canal', 'fora_canal', 'sobe_pct', 'desce_pct'])

export const ROTULO_CONDICAO: Record<CondicaoPreco, string> = {
  cruza: 'Cruza', cruza_acima: 'Cruza para cima', cruza_abaixo: 'Cruza para baixo',
  maior: 'Maior que', menor: 'Menor que',
  entra_canal: 'Entra no canal', sai_canal: 'Sai do canal', dentro_canal: 'Dentro do canal', fora_canal: 'Fora do canal',
  sobe_pct: 'Sobe %', desce_pct: 'Desce %',
}


/** MOTOR PINE MTM — a árvore sintáctica. Cada nó tem um `id` único (chave do estado por chamada). */

export interface Base { id: number; linha: number }

export type Expr =
  | (Base & { k: "num"; v: number })
  | (Base & { k: "str"; v: string })
  | (Base & { k: "bool"; v: boolean })
  | (Base & { k: "cor"; v: string })
  | (Base & { k: "na" })
  | (Base & { k: "id"; nome: string })
  | (Base & { k: "membro"; obj: Expr; nome: string })
  | (Base & { k: "indice"; obj: Expr; i: Expr })
  | (Base & { k: "chamada"; fn: Expr; args: Expr[]; nomeados: Record<string, Expr>; tipos?: string[] })
  | (Base & { k: "bin"; op: string; a: Expr; b: Expr })
  | (Base & { k: "un"; op: string; a: Expr })
  | (Base & { k: "ter"; c: Expr; a: Expr; b: Expr })
  | (Base & { k: "tuplo"; itens: Expr[] })
  | (Base & { k: "se"; ramos: Array<{ c: Expr | null; corpo: Stmt[] }> })
  | (Base & { k: "escolha"; alvo: Expr | null; casos: Array<{ c: Expr | null; corpo: Stmt[] }> })
  | (Base & { k: "para"; var: string; de: Expr; ate: Expr; passo: Expr | null; corpo: Stmt[] })
  | (Base & { k: "paraEm"; var: string; idx: string | null; col: Expr; corpo: Stmt[] })
  | (Base & { k: "enquanto"; c: Expr; corpo: Stmt[] })

export interface Param { nome: string; tipo: string | null; defeito: Expr | null }

export type Stmt =
  | (Base & { k: "decl"; nome: string; modo: "" | "var" | "varip"; tipo: string | null; valor: Expr })
  | (Base & { k: "declTuplo"; nomes: string[]; valor: Expr })
  | (Base & { k: "atrib"; alvo: Expr; op: string; valor: Expr })
  | (Base & { k: "expr"; e: Expr })
  | (Base & { k: "func"; nome: string; params: Param[]; corpo: Stmt[]; metodo: boolean })
  | (Base & { k: "tipo"; nome: string; campos: Array<{ nome: string; tipo: string; defeito: Expr | null }> })
  | (Base & { k: "enum"; nome: string; valores: Array<{ nome: string; titulo: string | null }> })
  | (Base & { k: "parar" })
  | (Base & { k: "continuar" })
  | (Base & { k: "importar"; caminho: string; alias: string })

export interface Programa { corpo: Stmt[]; versao: number }

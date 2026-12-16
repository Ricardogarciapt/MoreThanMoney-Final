/**
 * Verificação rápida de um Pine na consola do MTM Charts (antes de o motor o correr): versão,
 * declaração e parênteses/colchetes/aspas equilibrados. Devolve avisos com a linha.
 */
export interface AvisoPine { linha: number; texto: string; grave: boolean }

export function verificarPine(codigo: string): AvisoPine[] {
  const avisos: AvisoPine[] = []
  const linhas = codigo.split("\n")
  const versao = codigo.match(/^\s*\/\/\s*@version\s*=\s*(\d+)/m)
  if (!versao) avisos.push({ linha: 1, texto: "Falta a linha //@version=5 (ou 6).", grave: false })
  else if (Number(versao[1]) < 5) avisos.push({ linha: 1, texto: `Versão ${versao[1]}: o motor MTM corre Pine v5 e v6.`, grave: true })
  if (!/^\s*(indicator|strategy|library|study)\s*\(/m.test(codigo.replace(/\/\/.*$/gm, ""))) {
    avisos.push({ linha: 1, texto: "Falta a declaração indicator(…), strategy(…) ou library(…).", grave: true })
  }
  const pilha: Array<{ c: string; linha: number }> = []
  const par: Record<string, string> = { ")": "(", "]": "[", "}": "{" }
  linhas.forEach((l, i) => {
    let aspas: string | null = null
    for (let j = 0; j < l.length; j++) {
      const c = l[j]
      if (aspas) { if (c === "\\") j++; else if (c === aspas) aspas = null; continue }
      if (c === "/" && l[j + 1] === "/") break
      if (c === '"' || c === "'") { aspas = c; continue }
      if (c === "(" || c === "[" || c === "{") pilha.push({ c, linha: i + 1 })
      else if (c in par) {
        const topo = pilha.pop()
        if (!topo || topo.c !== par[c]) avisos.push({ linha: i + 1, texto: `«${c}» sem abertura correspondente.`, grave: true })
      }
    }
    if (aspas) avisos.push({ linha: i + 1, texto: "Texto entre aspas sem fecho.", grave: true })
  })
  // Uma linha que termina com operador ou vírgula continua na seguinte (Pine): parênteses abertos
  // ao fim da linha são normais; só no fim do ficheiro é que é erro.
  for (const p of pilha) avisos.push({ linha: p.linha, texto: `«${p.c}» aberto e nunca fechado.`, grave: true })
  return avisos
}

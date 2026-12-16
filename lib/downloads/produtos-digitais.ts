/**
 * Ficheiros pagos que se descarregam (apps, instaladores), guardados num bucket PRIVADO do Supabase.
 *
 * O ficheiro nunca vai para `public/`: quem tem o endereço não tem o ficheiro. A rota
 * `/api/downloads/<slug>` confirma a compra (as mesmas regras da Biblioteca) e só então devolve
 * um link assinado com prazo. Para um produto novo basta acrescentar uma linha aqui e carregar o
 * ficheiro no bucket.
 */
export const BUCKET_DOWNLOADS = 'downloads-produtos'

/** Validade do link assinado: chega para descarregar, e o cliente pede outro na Biblioteca. */
export const VALIDADE_LINK_S = 24 * 3600

export type FicheiroDigital = { caminho: string; nome: string }

export const DOWNLOADS: Record<string, FicheiroDigital> = {
  dreamstitch: {
    caminho: 'dreamstitch/DreamStitch-1.0.0-macOS-AppleSilicon.dmg',
    nome: 'DreamStitch-1.0.0-macOS-AppleSilicon.dmg',
  },
}

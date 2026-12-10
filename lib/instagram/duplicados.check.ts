import assert from 'node:assert/strict'
import { eDuplicado, ganchoNormalizado } from './duplicados'

const a = { media_urls: ['https://x/v1.mp4?t=1'], caption: 'A conta demo não é um jogo. 🎮\nresto' }
assert.ok(eDuplicado({ media_urls: ['https://x/v1.mp4?t=2'], caption: 'outra' }, [a]), 'mesmo vídeo')
assert.ok(eDuplicado({ media_urls: ['https://x/v2.mp4'], caption: 'A CONTA DEMO NÃO É UM JOGO!' }, [a]), 'mesmo gancho noutra versão')
assert.ok(!eDuplicado({ media_urls: ['https://x/v3.mp4'], caption: 'Ninguém te vem buscar.' }, [a]), 'reel diferente passa')
assert.equal(ganchoNormalizado('Olá!'), null, 'gancho curto não conta')
console.log('ok — duplicados')

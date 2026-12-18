import React from 'react'
import { Composition } from 'remotion'
import { Video as Solucoes } from './projetos/solucoes/Video'
import { TOTAL as TOTAL_SOLUCOES } from './projetos/solucoes/tempo'
import { Video as LandingRicardo } from './projetos/landing-ricardo/Video'
import { TOTAL as TOTAL_LANDING_RICARDO } from './projetos/landing-ricardo/tempo'
import { Video as AnuncioReel } from './projetos/anuncio-reel/Video'
import { duracao as duracaoAnuncio } from './projetos/anuncio-reel/anuncios'
import { FPS, formatoPedido } from './motor/marca'
import { Video as DemoApps, duracaoParte } from './projetos/demo-apps/Video'
import { getInputProps } from 'remotion'
import { Video as PlanosCgi, DURACAO as DURACAO_PLANOS } from './projetos/planos-cgi/Video'
import { Video as FastStartV1 } from './projetos/fast-start-forex/Video'
import { TOTAL as TOTAL_FAST_V1 } from './projetos/fast-start-forex/cenas'

// Cada projecto (guião + cenas) regista aqui a sua composição. O motor (src/motor) e a marca são comuns.
export const Root: React.FC = () => (
  <>
    <Composition id="FastStartV1" component={FastStartV1} durationInFrames={TOTAL_FAST_V1} fps={FPS} {...formatoPedido('youtube')} />
    {/* Vídeos 2 a 4: cenas e duração vêm das props (--props=ficheiro.json, gerado por cenas-sync.mjs a partir da narração) */}
    <Composition id="FastStart" component={FastStartV1} durationInFrames={TOTAL_FAST_V1} fps={FPS} {...formatoPedido('youtube')}
      calculateMetadata={({ props }) => { const c = (props as { cenas?: { dur: number }[] }).cenas; return c && c.length ? { durationInFrames: c.reduce((a, x) => a + x.dur, 0) } : {} }} />
    <Composition id="Solucoes" component={Solucoes} durationInFrames={TOTAL_SOLUCOES} fps={FPS} {...formatoPedido('youtube')} />
    <Composition id="LandingRicardo" component={LandingRicardo} durationInFrames={TOTAL_LANDING_RICARDO} fps={FPS} {...formatoPedido('youtube')} />
    <Composition id="AnuncioReel" component={AnuncioReel} durationInFrames={300} fps={FPS} width={1080} height={1920}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.round(duracaoAnuncio(String((props as { anuncio?: string }).anuncio || 'cor'), props as never) * FPS) })} />
    <Composition id="DemoApps" component={DemoApps} durationInFrames={Math.round(duracaoParte(String((getInputProps() as { parte?: string }).parte || 'p1'), (getInputProps() as { lingua?: string }).lingua) * FPS)} fps={FPS} {...formatoPedido('reel')} />
    <Composition id="PlanosCgi" component={PlanosCgi} durationInFrames={DURACAO_PLANOS * FPS} fps={FPS} {...formatoPedido('youtube')} />
  </>
)

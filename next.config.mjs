import { withOpinlyConfig } from '@opinly/next'

// E-books entregues por /api/ebooks (PT) e /api/ebooks-traducoes (EN/ES). Livro novo: acrescentar aqui.
const LIVROS = ['destrui-tudo-e-ainda-bem', 'a-primeira-chave', 'so-as-maos', 'o-metodo-frio', 'a-decisao-que-adias', 'o-primeiro-passo', 'o-plano-de-3-passos', 'guia-dos-scanners',
  // Circle Hub (só PDF, PT + EN)
  'circlehub-forex-sem-misterio', 'circlehub-ouro-xau-usd', 'circlehub-defy-volatilidade-medida', 'circlehub-trendshot-seguir-tendencia', 'circlehub-mente-e-risco', 'circlehub-desafios-prop-firm']
const servidos = (slugs) => slugs.flatMap((s) => [`./conteudo-privado/ebooks/${s}/${s}.html`, `./conteudo-privado/ebooks/${s}/${s}.pdf`])

// Pastas do public/ que só se servem estáticas. Rotas que leem o public/ com caminho dinâmico
// (carrossel diário → publicoComoDataUri) levavam-nas todas para a função; ficam lá só capas, reels,
// fonts e certificados, que são os que se leem do disco.
const PUBLIC_PESADO = ['public/skool/**', 'public/scanners/**', 'public/studio/**', 'public/rubenpereira/**', 'public/livros-gratis/**', 'public/marketplace/**', 'public/ricardogarcia/**', 'public/educador/**', 'public/educadores/**', 'public/testimonials/**', 'public/canais/**', 'public/youtube/**']

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Os vídeos de public/ são servidos estáticos pela CDN; nenhuma função os lê. Sem isto o
  // rastreio de ficheiros mete-os nas funções que tocam em process.cwd() e passam os 250 MB.
  // Os e-books vivem fora de public/ e só saem pela rota com acesso: têm de ir no bundle dela.
  // Só os ficheiros servidos (nunca o -grafica.pdf, que é para a gráfica) e PT/EN/ES em funções
  // separadas: tudo junto dava 360 MB e a Vercel recusa funções acima de 250 MB.
  outputFileTracingIncludes: {
    '/api/ebooks/[slug]': servidos(LIVROS),
    '/api/ebooks-traducoes/[slug]': servidos(LIVROS.flatMap((l) => [`${l}-en`, `${l}-es`, `${l}-fr`, `${l}-de`])),
    // material do curso do Ruben (slides, caderno e guia nas 4 línguas, ~31 MB): só sai pela rota com acesso
    '/api/cursos/a-primeira-chave/material': ['./conteudo-privado/cursos/a-primeira-chave/**/*.pdf'],
    // fonte dos Pine MTM: só os admins a leem na consola do MTM Charts
    '/api/mtmcharts/pine-mtm': ['./docs/pine/**/*.pine', './docs/pine/**/*.txt'],
    // estratégias MTM a correr com o Pine original (o resultado sai, a fonte não)
    '/api/mtmcharts/casa/[chave]/correr': ['./docs/pine/**/*.pine', './docs/pine/**/*.txt'],
    // alertas «qualquer alert()» avaliados na Vercel (rede de segurança do VPS e «Avaliar agora»)
    '/api/mtmcharts/avaliar': ['./docs/pine/**/*.pine', './docs/pine/**/*.txt'],
  },
  outputFileTracingExcludes: {
    // public/social (imagens das redes, servidas pelo raw/estático) e public/downloads (APKs) nunca se leem
    // do disco numa função: no rastreio levavam o webhook do Telegram e o assistente de marketing acima dos 250 MB (3/12).
    '*': ['public/videos/**', 'public/livros/**', 'public/social/**', 'public/downloads/**', 'public/**/*.mp4', 'public/**/*.mov', ...PUBLIC_PESADO],
    // O formulário grátis só assina links: não precisa dos livros nem do public/ (passava os 250 MB).
    '/api/ebooks/[slug]/gratis': ['conteudo-privado/**', 'public/**'],
    // A rota PT lê o ficheiro com um caminho dinâmico (`ebooks/<slug>/…`), e o rastreio apanhava
    // TODAS as versões (-en, -es, -fr) em cada função: 253 MB, acima do limite de 250 MB. Estas
    // versões têm as suas próprias rotas (/api/ebooks-traducoes), por isso saem daqui.
    '/api/ebooks/[slug]': ['conteudo-privado/ebooks/*-en/**', 'conteudo-privado/ebooks/*-es/**', 'conteudo-privado/ebooks/*-fr/**', 'conteudo-privado/ebooks/*-de/**'],
    // A rota das traduções faz o mesmo ao contrário: o rastreio apanha os livros em PT.
    '/api/ebooks-traducoes/[slug]': LIVROS.map((s) => `conteudo-privado/ebooks/${s}/**`),
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'iwscxotvmtkphajmasof.supabase.co',
        port: '',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  serverExternalPackages: ["ssh2", "metaapi.cloud-sdk", "pdfkit"],
  async rewrites() {
    return {
      // Páginas estáticas em public/ servidas sem o «/index.html» no endereço. Sem isto,
      // /ricardogarcia dava 404 (o Next não abre o index.html de uma pasta de public/).
      beforeFiles: [
        { source: '/ricardogarcia', destination: '/ricardogarcia/index.html' },
        { source: '/ricardogarcia/', destination: '/ricardogarcia/index.html' },
        // Painel pessoal do Ricardo (só admin; a API é que guarda o acesso).
        { source: '/ricardogarcia/painel', destination: '/ricardogarcia/painel.html' },
        { source: '/ricardogarcia/app', destination: '/ricardogarcia/app.html' },
        // Finanças do Ricardo (só super admin; os dados vêm da API protegida).
        { source: '/ricardogarcia/financas', destination: '/ricardogarcia/financas.html' },
        // Landing do Ruben Pereira (PT/FR/EN, seletor na página) e o calendário de advento cripto.
        { source: '/rubenpereira', destination: '/rubenpereira/index.html' },
        { source: '/rubenpereira/', destination: '/rubenpereira/index.html' },
        { source: '/rubenpereira/advento', destination: '/rubenpereira/advento/index.html' },
        { source: '/rubenpereira/advento/', destination: '/rubenpereira/advento/index.html' },
        { source: '/rubenpereira/admin', destination: '/rubenpereira/admin/index.html' },
        { source: '/rubenpereira/admin/', destination: '/rubenpereira/admin/index.html' },
        { source: '/rubenpereira/os', destination: '/rubenpereira/os/index.html' },
        { source: '/rubenpereira/os/', destination: '/rubenpereira/os/index.html' },
        // Site próprio da app «Missão»; a app em si vive em /ricardogarcia/app.
        { source: '/missao', destination: '/missao/index.html' },
        { source: '/missao/', destination: '/missao/index.html' },
        // MTMOS no site (só super admin: middleware + APIs /api/mtmos/*).
        { source: '/mtmos', destination: '/mtmos/index.html' },
        { source: '/mtmos/', destination: '/mtmos/index.html' },
      ],
    }
  },
  async redirects() {
    return [
      // Vídeos do Skool que estavam no git (1,6 GB) passaram a viver só no YouTube, não listados
      // (18/12/2026): o repositório estava a pôr os deploys da Vercel a clonar devagar. Links antigos
      // aos .mp4 caem no vídeo do YouTube.
      { source: '/skool/videos/fast-start/v1-introducao-mt5.mp4', destination: 'https://www.youtube.com/watch?v=02GAEhoNYD4', permanent: false },
      { source: '/skool/videos/fast-start/v2-tipos-de-ordem-pips.mp4', destination: 'https://www.youtube.com/watch?v=sg0t-p_d9ZY', permanent: false },
      { source: '/skool/videos/fast-start/v3-risco-recompensa-lotes.mp4', destination: 'https://www.youtube.com/watch?v=tkoJAxWpwhg', permanent: false },
      { source: '/skool/videos/fast-start/v4-preparacao-bootcamp.mp4', destination: 'https://www.youtube.com/watch?v=fTLMgCihyuU', permanent: false },
      { source: '/skool/videos/fast-start/en/en-v1-intro-mt5.mp4', destination: 'https://www.youtube.com/watch?v=OPVqH487w-k', permanent: false },
      { source: '/skool/videos/fast-start/en/en-v2-order-types-pips.mp4', destination: 'https://www.youtube.com/watch?v=ZaNuEVHeaqw', permanent: false },
      { source: '/skool/videos/fast-start/en/en-v3-risk-reward-lots.mp4', destination: 'https://www.youtube.com/watch?v=Tz39br3YMW8', permanent: false },
      { source: '/skool/videos/fast-start/en/en-v4-bootcamp-prep.mp4', destination: 'https://www.youtube.com/watch?v=Af4NthFWsxY', permanent: false },
      { source: '/skool/videos/inicio-rapido-antes-de-comecar-pt-final.mp4', destination: 'https://www.youtube.com/watch?v=LEiiKM3U-ng', permanent: false },
      { source: '/skool/videos/inicio-rapido-antes-de-comecar-en-final.mp4', destination: 'https://www.youtube.com/watch?v=ecXAoc_Gtfk', permanent: false },
      { source: '/skool/videos/fast-start/es/es-v1-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=nn0cW7fN0L0', permanent: false },
      { source: '/skool/videos/fast-start/es/es-v2-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=Isvrg-B3QRY', permanent: false },
      { source: '/skool/videos/fast-start/es/es-v3-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=F_dsDtHG2G4', permanent: false },
      { source: '/skool/videos/fast-start/es/es-v4-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=NLylDnk8xZI', permanent: false },
      { source: '/skool/videos/fast-start/fr/fr-v1-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=Nds89ViqMTg', permanent: false },
      { source: '/skool/videos/fast-start/fr/fr-v2-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=AFR-DwIrKBo', permanent: false },
      { source: '/skool/videos/fast-start/fr/fr-v3-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=L1S1vnyUbII', permanent: false },
      { source: '/skool/videos/fast-start/fr/fr-v4-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=mVxQKcfd3gw', permanent: false },
      { source: '/skool/videos/fast-start/de/de-v1-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=YsFo1DznMgg', permanent: false },
      { source: '/skool/videos/fast-start/de/de-v2-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=E6E1wSfHHyk', permanent: false },
      { source: '/skool/videos/fast-start/de/de-v3-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=mWvlzKI0_K4', permanent: false },
      { source: '/skool/videos/fast-start/de/de-v4-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=cKKcglGJe3w', permanent: false },
      { source: '/skool/videos/fast-start/it/it-v1-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=gRB9zPjZz6U', permanent: false },
      { source: '/skool/videos/fast-start/it/it-v2-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=jM3l1pydfC8', permanent: false },
      { source: '/skool/videos/fast-start/it/it-v3-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=aFCMpjZnd58', permanent: false },
      { source: '/skool/videos/fast-start/it/it-v4-fast-start-mt5.mp4', destination: 'https://www.youtube.com/watch?v=paWj4ca6ho4', permanent: false },
      // A página do Ricardo saiu de /marca/ricardogarciapt para /ricardogarcia (pedido do dono 20/11/2026);
      // o kit de marca deixou de existir. Links antigos caem na página nova.
      { source: '/marca/ricardogarciapt', destination: '/ricardogarcia', permanent: true },
      { source: '/marca/ricardogarciapt/', destination: '/ricardogarcia', permanent: true },
      { source: '/marca/ricardogarciapt/index.html', destination: '/ricardogarcia', permanent: true },
      { source: '/marca/ricardogarciapt/kit.html', destination: '/ricardogarcia', permanent: true },
      { source: '/marca/ricardogarciapt/:ficheiro*', destination: '/ricardogarcia/:ficheiro*', permanent: true },
      {
        // AIOS saiu do site (decisão do dono 06/10): links guardados de /aios e /jarvis vão para
        // o admin em vez de dar 404. O AIOS vive agora só localmente.
        source: '/aios/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/jarvis/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/logo-new.png',
        destination: '/icon-512x512.png',
        permanent: false,
      },
      {
        // Página /trading-ideas removida — encaminha para a homepage.
        source: '/trading-ideas',
        destination: '/',
        permanent: true,
      },
      {
        // Documentos legais da MTM Auto: vivem na app (é lá que são mantidos), mas os links que
        // vão para a App Store e para os clientes são do domínio da marca.
        source: '/mtmauto/legal/:caminho*',
        destination: 'https://mtm-auto.vercel.app/legal/:caminho*',
        permanent: false,
      },
      // ── MTM Copy descontinuado (fase 1) ─────────────────────────────────────────────────────
      // As páginas do MTM Copy passam a MTM Auto. 308 (permanente, mantém o método). As rotas
      // /api/mtmcopy/* NÃO entram aqui — as apps instaladas continuam a chamá-las (o caminho da
      // API é /api/mtmcopy, que não bate com '/mtmcopy/:caminho*').
      // As métricas não têm página própria no MTM Auto (o histórico vive dentro da app), por
      // isso vão também para /mtmauto.
      { source: '/mtmcopy', destination: '/mtmauto', statusCode: 308 },
      { source: '/mtmcopy/:caminho*', destination: '/mtmauto', statusCode: 308 },
      { source: '/app-mobile/mtmcopier', destination: '/mtmauto', statusCode: 308 },
      {
        // Atalho de marca para a app. É um REDIRECT, não um domínio: um domínio na Vercel é um
        // hostname, e um caminho não pode ser um. Para a app viver mesmo em morethanmoney.pt o
        // caminho certo é um subdomínio (app.morethanmoney.pt) apontado ao projeto mtm-auto.
        //
        // `?casa=1` diz à app que esta é a porta da MTM: apaga o cookie de um convite antigo,
        // para quem abre a app pelo site não a ver com a marca de um franchisado que espreitou
        // há três semanas. A marca só muda por convite.
        source: '/mtmautoapp',
        destination: 'https://mtm-auto.vercel.app/?casa=1',
        permanent: false,
      },
      {
        source: '/mtmautoapp/:caminho*',
        destination: 'https://mtm-auto.vercel.app/:caminho*',
        permanent: false,
      },
    ]
  },
  async headers() {
    return [
      {
        // Vídeos do Skool: o carregamento na página About é feito a partir de skool.com, que os vai buscar aqui.
        source: '/skool/video/:ficheiro*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: 'https://www.skool.com' }],
      },
      {
        // Capas e infográficos dos cursos: carregados no Skool a partir de skool.com.
        source: '/skool/:pasta(capas|infograficos)/:ficheiro*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: 'https://www.skool.com' }],
      },
      {
        source: '/.well-known/apple-app-site-association',
        headers: [{ key: 'Content-Type', value: 'application/json' }],
      },
      {
        source: '/.well-known/assetlinks.json',
        headers: [{ key: 'Content-Type', value: 'application/json' }],
      },
      {
        source: '/app-mobile',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, proxy-revalidate' },
          { key: 'Pragma', value: 'no-cache' },
          { key: 'Expires', value: '0' },
        ],
      },
    ]
  },
}

// Blog Opinly: injeta env vars OPINLY_* e o rewrite /blog-images/* → cdn.opinly.ai/<namespace>.
export default withOpinlyConfig({
  blogPath: '/blog',
  imagesPath: '/blog-images',
  companyName: 'MoreThanMoney',
  cdnNamespace: 'fwjEFLvk0748WGopncr8A',
  siteUrl: 'https://www.morethanmoney.pt',
  // o projeto já corre com images.unoptimized — mantém coerência nas imagens do blog
  unoptimizedImages: true,
})(nextConfig)

# Conector muse.ai (skiv.com)

Liga a videoteca do Ricardo na muse.ai ao Claude (coordenador e threads), aos 12 agentes do Dashboard,
ao `/api/mcp` e ao back-office. A muse.ai passou a chamar-se **skiv.com** (mesma conta, mesmas chaves e
respostas; os redirects de muse.ai são só de transição). API: https://skiv.com/api · análise: https://api.skiv.com

## Ligar (uma vez, tudo no site, sem Vercel)

1. Na muse.ai/skiv.com: **Settings → API** → criar chave.
2. Em **morethanmoney.pt/admin/museai**: colar a chave → «Gravar e testar». Fica em `integracoes_privadas.museai_api_key`.
   A partir daqui os agentes do Dashboard já leem a videoteca.
3. No mesmo ecrã: «Gerar URL do conector» → copiar o URL (`/api/mcp/museai/<chave>`) → claude.ai → Definições →
   Conectores → Adicionar conector personalizado. Gerar outro roda a chave e desliga o antigo.

Alternativa por env (Vercel, Production): `MUSEAI_API_KEY`, `MUSEAI_MCP_TOKEN`. A env ganha ao cofre.
Opcionais: `MUSEAI_SITE` (omissão `https://skiv.com`), `MUSEAI_BASE`, `MUSEAI_ANALISE`.
Nunca em `site_settings` (é público), nunca no código nem no chat.

## Endpoints

| URL | Autenticação |
|---|---|
| `POST /api/mcp/museai` | `Authorization: Bearer <MUSEAI_MCP_TOKEN>` |
| `POST /api/mcp/museai/<chave>` | chave no URL (conectores do claude.ai) |
| `/admin/museai` + `/api/admin/museai` | super admin |

## Ferramentas

Leitura (também nos agentes, via `lib/mcp/ferramentas.ts`): `museai_estado` · `museai_videos` · `museai_video` ·
`museai_pesquisar` (dentro do que se diz/vê nos vídeos) · `museai_colecoes` · `museai_embed`.

Escrita (só no conector): `museai_enviar` (por URL https, máx. 500 MB, não listado) · `museai_editar` (título, descrição,
visibilidade, domínios do embed) · `museai_capa` · `museai_cortar` (clip para reels/shorts) · `museai_colecao_criar` ·
`museai_colecao_mexer` · `museai_legendas` (SRT/VTT) · `museai_transcricao` · `museai_analisar` (speech, sounds, faces,
actions, scenes; pode gastar créditos) · `museai_apagar`.

Pôr público ou apagar exige `confirmar: true` depois de o Ricardo aprovar.

## Limites conhecidos

- A muse.ai **não tem webhooks**: o fim do processamento vê-se com `museai_video` (`aProcessar`).
- O envio só aceita multipart: o servidor descarrega o URL e reenvia (vídeo inteiro em memória, daí o teto de 500 MB).
- `museai_transcricao` usa `/files/i/speech/{svid}` (vem do guia de migração, não da referência): confirmar no 1.º uso.
- Embed: `https://skiv.com/embed/<svid>` · página: `https://skiv.com/v/<svid>`.

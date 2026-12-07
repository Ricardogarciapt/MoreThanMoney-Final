# Skool · editar aulas pela api2 (formato confirmado a 23/11/2026)

O formato foi confirmado com a sessão do dono no Chrome do Mac a 23/11/2026, quando se editaram aulas do
Início Rápido e se criou o set «Fast Start Forex · MetaTrader 5» (0b3797cf). O Skool não tem API pública:
isto é o mesmo backend que o site usa (`https://api2.skool.com`, cookies da sessão, `credentials: 'include'`).

## Editar uma aula (unit_type `course` dentro de um set ou curso)

`PUT /courses/{id}` com corpo **plano**, sem `metadata` embrulhado (um `metadata` embrulhado é ignorado):

```json
{ "title": "<título actual>", "desc": "<desc actual, formato [v2]+JSON TipTap>", "video_link": "https://youtu.be/<id>", "transcript": null, "video_id": "" }
```

- Ler primeiro o título e a descrição actuais da aula e reenviá-los iguais. O PUT substitui-os.
- Recursos: juntar `update_resources: true` e `resources: [{ "title": "...", "link": "..." }]`. Sem estes campos, os recursos não mudam.
- Só se faz PUT a **aulas**. Um PUT ao curso raiz exige privacy, min_tier e amount juntos, e não é usado aqui.

## Publicar ou pôr em rascunho

`PUT /courses/{id}/state?state=published` (ou `draft`), sem corpo.

## Criar uma aula

`POST /courses` com `unit_type: "course"`, `parent_id` e `root_id` do curso, e `metadata` igual ao das aulas
irmãs, incluindo `drip_config: '{"days":1}'` (obrigatório) e `min_access_level` ≥ 1. A posição vem do pai.

## Ler

A página `https://www.skool.com/morethanmoney-1132/classroom/<curso>?md=<aula>` traz tudo no `__NEXT_DATA__`
(`props.pageProps.course`, com `children[].course.id`, `metadata.title`, `metadata.desc`, `metadata.videoLink`).

## Exemplo (consola de um separador do Skool com sessão do dono)

```js
// 1) ler a aula a partir do __NEXT_DATA__ da página do curso aberta
const raiz = JSON.parse(document.getElementById('__NEXT_DATA__').textContent).props.pageProps.course
const todas = []; (function andar(n){ for (const c of n.children || []) { todas.push(c.course); andar(c) } })(raiz)
const aula = todas.find(c => c.metadata?.title?.startsWith('Vídeo 1'))
// 2) pôr o vídeo, mantendo título e descrição
await fetch(`https://api2.skool.com/courses/${aula.id}`, { method: 'PUT', credentials: 'include',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ title: aula.metadata.title, desc: aula.metadata.desc ?? '', video_link: 'https://youtu.be/02GAEhoNYD4', transcript: null, video_id: '' }) })
// 3) publicar
await fetch(`https://api2.skool.com/courses/${aula.id}/state?state=published`, { method: 'PUT', credentials: 'include' })
// 4) recarregar a página e confirmar que a aula mostra o vídeo
```

O WAF do Skool corta depois de cerca de 300 pedidos seguidos. Faz uma aula de cada vez e relê-a.

## Mudar a ordem de uma aula

`POST https://api2.skool.com/courses/{id}/move2?dst={índice}`, sem corpo, com a sessão (credentials include). `dst` é o índice entre as aulas irmãs (0 = topo). Responde 200. O `PUT /courses/{id}` ignora campos de ordem.

Na interface, o arrasto normal do rato não grava; o pedido sai ao disparar `pointerdown`, `pointermove` em passos e `pointerup` sobre o elemento ordenável da barra lateral.

Títulos de aula: máximo de ~50 caracteres (acima disso dá 422).

# FreeLLMAPI · gateway próprio da MTM

Gateway compatível com OpenAI para os agentes e ferramentas internas. **Não** é a cadeia de produção (essa é `lib/ia/chamar.ts`).

## Arranque (num sítio de confiança, ex.: Mac mini ou VPS)

```bash
cd infra/freellmapi
cp .env.example .env
# gerar a chave de cifragem e colocá-la no .env
printf "ENCRYPTION_KEY=%s\n" "$(openssl rand -hex 32)" > .env
docker compose up -d --build
```

Depois abrir http://127.0.0.1:3001, criar a conta de administração e adicionar as chaves no ecrã **Keys**.

## Regras
- Só fornecedores oficiais e com conta própria. Nada de proxies ou «chaves partilhadas».
- Não mandar dados de clientes por este gateway sem decisão explícita.
- Atualizar só mudando o commit fixo no `docker-compose.yml`, depois de ler o diff.
- Mistral fica de fora (402 sem subscrição, ver PR #684).

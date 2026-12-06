# IA Generativa Node

> 📚 **Projeto de estudos**, feito acompanhando o curso **"Node.js com IA Generativa na prática"**, da **Rocketseat**. A base (rotas, fluxo de function calling, RAG) vem do curso; a organização em camadas, os testes, a documentação Scalar e boa parte das decisões registradas em [Detalhes de implementação](#detalhes-de-implementação) são adaptações e extensões próprias em cima do conteúdo original.

A ideia é experimentar, na prática, os quatro pilares de uma integração com LLM num backend Node/TypeScript:

| Conceito | Onde aparece |
|---|---|
| **Function calling** — o modelo chama funções do seu código | `/generate`, `/chat` |
| **Embeddings** — transformar texto em vetor | `/embeddings`, `/upload` |
| **Busca por similaridade** — comparar vetores | `/cart` |
| **RAG** — usar um documento como fonte da resposta | `/response`, `/vector-search` |
| **Agente** — o modelo escolhe qual ferramenta usar | `/chat` |

Tem também um **front end em React** (`frontend/`) que conversa só com o `/chat`.

> ⚠️ **Por enquanto, use só o backend.** O front ainda precisa de vários ajustes e não deve
> ser considerado estável. O backend está completo — teste as rotas por `curl` ou pelo
> [Scalar](#documentação-interativa-scalar) em `http://localhost:3333/docs`.

---

## Sumário

- [Como rodar](#como-rodar)
- [Documentação interativa (Scalar)](#documentação-interativa-scalar)
- [Indexação: tudo em memória](#indexação-tudo-em-memória)
- [As rotas, uma por uma](#as-rotas-uma-por-uma)
- [Os conceitos por trás](#os-conceitos-por-trás)
- [Estrutura de arquivos](#estrutura-de-arquivos)
- [Providers usados](#providers-usados)
- [Detalhes de implementação](#detalhes-de-implementação)
- [Pendente](#pendente)

---

## Como rodar

**1. Instale as dependências do backend**

```bash
cd backend
yarn install
```

**2. Crie o `.env` dentro de `backend/`**

Copie o `backend/.env.example` e preencha com suas chaves:

```
GROQ_API_KEY=
NVIDIA_API_KEY=
```

- `GROQ_API_KEY` — pegue em [console.groq.com](https://console.groq.com) (gratuita)
- `NVIDIA_API_KEY` — pegue em [build.nvidia.com](https://build.nvidia.com) (gratuita)

**3. Suba o servidor**

```bash
yarn dev
```

```
Server running on http://localhost:3333
Documentação (Scalar) em http://localhost:3333/docs
Indexando catálogo e receitas...
Produtos indexados: 52/52
Chunks de receita indexados: 4
```

**4. (Opcional, ainda instável) Suba o front**

```bash
yarn --cwd frontend dev
```

Abre em **http://localhost:5173**. Na primeira vez, rode `yarn install` dentro de `frontend/`.
O front ainda está em ajuste — prefira testar pelo `/docs` ou por `curl` enquanto isso.

**Rodando os testes**

```bash
# dentro de backend/
yarn test
```

---

## Documentação interativa (Scalar)

Com o servidor rodando, abra:

**http://localhost:3333/docs**

Ali você tem a referência completa da API com **"Test Request"** — dá para disparar as chamadas direto do navegador, sem Postman nem curl. Cada rota traz o corpo esperado, os exemplos de resposta e um aviso de qual pré-requisito ela tem.

A especificação OpenAPI crua fica em `http://localhost:3333/docs/openapi.json` (útil para importar no Postman/Insomnia de uma vez só, em vez de criar as requests na mão).

> A documentação é gerada a partir dos próprios `schema` declarados em [`src/routes/`](backend/src/routes) — ela não é um arquivo separado que precisa ser mantido em sincronia. Mudou a rota, mudou o `/docs`.

---

## Indexação: tudo em memória

> **Os índices vivem num array dentro do processo Node.**
> Não há banco de dados nem cache em disco. **Todo restart do servidor zera tudo.**

O [`server.ts`](backend/src/server.ts) reindexa catálogo e receitas **no boot**, logo após o `listen`. Não é preciso chamar `/embeddings` e `/upload` na mão — elas continuam existindo para reindexar sem reiniciar (por exemplo, depois de editar `receitas.md`).

Como o `yarn dev` roda com `tsx watch`, **qualquer arquivo salvo reinicia o processo** e refaz os ~56 embeddings. Nos primeiros segundos após um restart, as rotas respondem sem contexto.

### Como saber se está indexado

O log do boot diz. Se `Produtos indexados` vier menor que o total, os nomes que falharam aparecem logo abaixo — e esses produtos ficam invisíveis para `/cart` e `/chat`:

```
Produtos indexados: 50/52
Falharam: Leite de Coco, Leite
Chunks de receita indexados: 4
```

A causa mais comum é `429` (rate limit) do provider de embeddings. Por isso a indexação roda em lotes de 8, e não tudo de uma vez.

---

## As rotas, uma por uma

Todas são **POST** e, quando têm corpo, recebem o mesmo campo: `{ "message": "..." }` com `Content-Type: application/json`.

> **Se você só quer ver o projeto funcionando, use `/chat`.** As outras rotas expõem cada peça isolada, para estudo — o `/chat` junta todas atrás de um agente.

---

### `POST /chat` — O agente (rota usada pelo front)

**Pré-requisito:** nenhum (o boot já indexa).

É a única rota que o front chama. Em vez de o cliente decidir entre `/cart`, `/vector-search` e `/response`, quem decide é o **modelo**, via function calling, entre três ferramentas:

| Ferramenta | O que faz por dentro |
|---|---|
| `buscar_produtos` | busca vetorial no catálogo (o mesmo que `/cart`) |
| `buscar_receita` | retrieval em `receitas.md` (o mesmo que `/vector-search`) |
| `montar_carrinho` | RAG + geração do carrinho (o mesmo que `/response`) |

```bash
curl -X POST http://localhost:3333/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"tem macarrão?"}'
```

```json
{
  "resposta": "Sim, temos macarrão disponível.",
  "acoes": [
    {
      "tipo": "produtos",
      "dados": {
        "consulta": "macarrão",
        "produtos": [
          { "nome": "Macarrão", "descricao": "Massa alimentícia feita de trigo...", "similaridade": 0.4687 }
        ]
      }
    }
  ]
}
```

**Por que devolve `acoes` além do texto?** Porque o front precisa renderizar *cards* de produto com botão de adicionar, não um parágrafo. O `resposta` vai para o balão do chat; o `acoes` vira componente. Cada ferramenta chamada gera uma ação, na ordem.

**A rota é stateless.** O histórico da conversa vem no corpo, em `historico`, e quem guarda é o front:

```json
{
  "message": "e o que mais eu preciso?",
  "historico": [
    { "role": "user", "content": "tem macarrão?" },
    { "role": "assistant", "content": "Sim, temos macarrão disponível." }
  ]
}
```

---

### `POST /generate` — Function calling

**Pré-requisito:** nenhum.

O modelo recebe sua pergunta junto com a descrição de duas ferramentas: `produtos_em_estoque` e `produtos_em_falta`. Ele decide **sozinho** se precisa chamá-las antes de responder. Se decidir que sim, o servidor executa a função de verdade em [`produtoRepository.ts`](backend/src/repositories/produtoRepository.ts), devolve o resultado ao modelo, e ele então formula a resposta final.

É o que impede o modelo de inventar estoque: ele não *adivinha* o que tem no mercado, ele *consulta*.

```bash
curl -X POST http://localhost:3333/generate \
  -H "Content-Type: application/json" \
  -d '{"message":"o que tem em estoque para fazer um bolo?"}'
```

```json
{ "produtos": ["Farinha", "Açúcar", "Leite", "Óleo"] }
```

> O ciclo se repete ([`completarComTools`](backend/src/services/produtoService.ts)): a cada rodada o modelo pode pedir mais uma ferramenta, e o loop roda de novo até ele parar de pedir e devolver o texto final. É a mesma mecânica do `/chat`, só que com ferramentas mais simples.

---

### `POST /cart` — Busca vetorial pura

**Pré-requisito:** `POST /embeddings`.

**Nenhum LLM é chamado aqui.** É só matemática:

1. Sua mensagem vira um vetor (embedding).
2. Esse vetor é comparado com o vetor de cada produto por **cosine similarity**.
3. Volta o ranking dos mais próximos, **com o score**.

```bash
curl -X POST http://localhost:3333/cart \
  -H "Content-Type: application/json" \
  -d '{"message":"macarrão"}'
```

```json
[
  { "nome": "Macarrão", "descricao": "Massa alimentícia feita de trigo...", "similaridade": 0.4687 }
]
```

Use esta rota quando quiser **enxergar a similaridade crua** — ela mostra o que o modelo de embedding realmente "acha" parecido, sem um LLM no meio filtrando o resultado.

> Os scores costumam ser baixos (0,2–0,4) e isso é normal: o `nv-embedqa-e5-v5` é um modelo de *question answering*, calibrado para ranquear, não para produzir similaridades altas em termos absolutos. **O que importa é a ordem, não o valor.**

**Quantos itens voltam varia.** O resultado passa por um corte relativo ao primeiro colocado (85%), então uma consulta específica devolve poucos e uma vaga devolve mais. O corte é relativo, e não fixo, por um motivo medido no catálogo real:

| Consulta | Melhor resultado | Score |
|---|---|---|
| `pneu de carro` | Pão Integral | **0,41** |
| `feijoada` | Feijão | **0,31** |

Ou seja: o score absoluto de um resultado **irrelevante** pode ser maior que o de um **relevante**. Qualquer corte fixo (`> 0.4`) derrubaria a feijoada e aprovaria o pneu. O que separa os dois casos é a distância até o topo, não o valor em si — e mesmo assim isso só corta a cauda. Quem julga se o resultado presta é o LLM, no `/chat`.

---

### `POST /embeddings` — Reindexa o catálogo

**Pré-requisito:** nenhum. **O boot já roda isso** — a rota serve para reindexar sem reiniciar.

Percorre os 52 produtos de [`src/repositories/produtoRepository.ts`](backend/src/repositories/produtoRepository.ts), gera o embedding de cada um (a partir de `nome: descrição`) e guarda em memória.

```bash
curl -X POST http://localhost:3333/embeddings
```

```json
{
  "mensagem": "Catálogo indexado com sucesso",
  "totalProdutos": 52,
  "indexados": 52,
  "falhas": []
}
```

Sem corpo na requisição. **Confira o `indexados`:** produto que aparecer em `falhas` ficou sem embedding e some da busca. Antes essa rota respondia só `ok`, o que escondia exatamente esse caso.

---

### `POST /upload` — Reindexa as receitas

**Pré-requisito:** nenhum. **O boot já roda isso** — a rota serve para reindexar depois de editar o `.md`.

Lê [`static/receitas.md`](backend/static/receitas.md), quebra em pedaços (*chunks*) e gera o embedding de cada pedaço.

```bash
curl -X POST http://localhost:3333/upload
```

```json
{ "mensagem": "Arquivo indexado com sucesso", "totalChunks": 4 }
```

**Como o chunking funciona:** o arquivo é dividido por parágrafo (linha em branco) e os parágrafos são reagrupados até formar blocos de ~800 caracteres. Isso mantém cada bloco pequeno o bastante para caber no limite de 512 tokens do modelo de embedding, sem cortar uma receita no meio de uma frase.

Quer indexar outro conteúdo? Basta editar `static/receitas.md` e chamar `/upload` de novo — a store é limpa e reconstruída do zero a cada chamada.

---

### `POST /response` — Carrinho com contexto (RAG)

**Pré-requisitos:** `POST /upload` **e** `POST /embeddings`.

É a rota que junta as duas pontas do projeto. O ciclo completo de RAG:

1. **Retrieval** — busca em `receitas.md` os 3 trechos mais relevantes para a mensagem.
2. **Augmented** — injeta esses trechos no prompt, junto com a lista de produtos reais do catálogo.
3. **Generation** — o LLM monta o carrinho.
4. **Filtro anti-alucinação** — o resultado ainda passa por um `filter` que descarta qualquer nome que não exista no catálogo, e corta em 5 itens.

```bash
curl -X POST http://localhost:3333/response \
  -H "Content-Type: application/json" \
  -d '{"message":"feijoada"}'
```

```json
{ "produtos": ["Feijão", "Carne de Charque", "Arroz", "Farofa", "Laranja"] }
```

**Repare no que acontece aqui:** você pediu "feijoada" e recebeu *Farofa* e *Laranja*. Esses nomes não têm relação textual nenhuma com a palavra "feijoada" — eles vieram da **receita** que estava no `.md`. É exatamente isso que o RAG entrega: o modelo respondeu com base num documento que ele nunca viu no treinamento.

Sem rodar o `/upload` antes, a mesma chamada ainda responde, mas sem contexto — e o resultado fica visivelmente mais pobre.

---

### `POST /vector-search` — Pergunta sobre as receitas (RAG)

**Pré-requisito:** `POST /upload`.

Mesmo *retrieval* do `/response`, mas o resultado aqui é **a receita em si**, não um carrinho. O catálogo de produtos não é consultado.

```bash
curl -X POST http://localhost:3333/vector-search \
  -H "Content-Type: application/json" \
  -d '{"message":"como faço feijoada?"}'
```

```json
{
  "resposta": {
    "encontrado": true,
    "resposta": "A feijoada é preparada cozinhando feijão preto com carnes dessalgadas e servida com arroz branco, farofa e laranja fatiada.",
    "ingredientes": ["Feijão preto", "Carne de charque", "Carne de sol", "Linguiça calabresa"],
    "modoPreparo": [
      "Cozinhe o feijão na panela de pressão.",
      "Refogue as carnes dessalgadas com cebola e pimentão.",
      "Misture ao feijão e deixe apurar."
    ]
  }
}
```

O campo **`encontrado`** é a trava anti-alucinação: o modelo é instruído a responder **apenas** com base no contexto recuperado. Se você perguntar algo que não está em `receitas.md`, ele devolve `encontrado: false` e listas vazias, em vez de inventar uma receita.

---

### `/response` × `/vector-search` × `/cart`

As três buscam por similaridade, mas entregam coisas diferentes:

| | Busca em | Chama LLM? | Devolve |
|---|---|:---:|---|
| **`/cart`** | catálogo de produtos | ❌ | ranking com score de similaridade |
| **`/response`** | receitas + catálogo | ✅ | lista de produtos para comprar |
| **`/vector-search`** | receitas | ✅ | a receita estruturada |

`/response` e `/vector-search` **compartilham a mesma vector store** — a diferença é o que cada um faz com o contexto recuperado.

---

## Os conceitos por trás

### Embedding

Um embedding é a tradução de um texto para uma **lista de números** (um vetor) que representa o *significado* daquele texto. Textos com sentido parecido geram vetores apontando para direções parecidas — mesmo sem compartilhar nenhuma palavra.

É por isso que "bolo" consegue encontrar "Farinha": não há nenhuma letra em comum, mas os dois ocupam regiões próximas nesse espaço de significado.

### Cosine similarity

A conta que mede o quão próximas duas direções estão. Vai de `-1` (opostos) a `1` (idênticos). A implementação está em [`src/utils/similarity.ts`](backend/src/utils/similarity.ts) — são cinco linhas, sem biblioteca nenhuma:

```ts
export function cosineSimilarity(a: number[], b: number[]): number {
  const dotProduct = a.reduce((sum, val, i) => sum + val * (b[i] ?? 0), 0)
  const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0))
  const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0))

  if (magnitudeA === 0 || magnitudeB === 0) return 0

  return dotProduct / (magnitudeA * magnitudeB)
}
```

### RAG (Retrieval-Augmented Generation)

O nome assusta, mas são três passos:

1. **Retrieval** — achar, no seu documento, os trechos relevantes para a pergunta (via embeddings + cosine similarity).
2. **Augmented** — colar esses trechos dentro do prompt.
3. **Generation** — deixar o LLM responder usando aquilo como fonte.

Serve para o modelo responder sobre conteúdo que ele nunca viu — documentos internos, dados privados, coisas posteriores ao treinamento — sem precisar de fine-tuning.

### Vector store

O "banco de dados" dos embeddings. Em produção seria Pinecone, Qdrant, pgvector. Aqui é literalmente **um array em memória** ([`src/repositories/receitaRepository.ts`](backend/src/repositories/receitaRepository.ts)) — o que é ruim para produção, mas ótimo para estudo: dá para ler a implementação inteira em 30 linhas e entender exatamente o que essas ferramentas fazem por baixo.

### Agente

Um LLM que, em vez de só responder, **escolhe qual ferramenta chamar** e usa o resultado para formular a resposta. É a diferença entre o `/chat` e as outras rotas: nelas você decide o que quer; nele, o modelo decide.

O loop está em [`chatService.ts`](backend/src/services/chatService.ts) e é mais simples do que parece: manda as mensagens com a lista de ferramentas, e se o modelo pedir alguma, executa, devolve o resultado como mensagem `tool` e chama de novo. Repete até ele responder em texto — com teto de 4 rodadas, senão um modelo teimoso trava o request.

---

## Estrutura de arquivos

O backend é separado em camadas: a **rota** declara URL e schema, o **controller** só traduz req/reply, o **service** tem a regra de negócio e o **repository** guarda os dados.

```
backend/                   # API Fastify (package.json próprio)
├── src/
│   ├── server.ts              # Sobe o servidor e indexa no boot
│   ├── app.ts                 # buildApp(): monta o Fastify sem subir (permite testar com inject)
│   ├── config/
│   │   ├── env.ts             # .env, modelos e caminhos
│   │   └── llm.ts             # Clients da Groq e da NVIDIA
│   ├── routes/                # URL + schema OpenAPI de cada rota
│   ├── controllers/           # Recebem req/reply, sem regra de negócio
│   ├── services/
│   │   ├── chatService.ts     # O agente: ferramentas e loop de tool calling
│   │   ├── produtoService.ts  # Function calling e busca por similaridade
│   │   ├── receitaService.ts  # Indexação e RAG das receitas
│   │   ├── carrinhoService.ts # Montagem do carrinho
│   │   └── embeddingService.ts
│   ├── repositories/
│   │   ├── produtoRepository.ts  # Catálogo em memória + ranking
│   │   └── receitaRepository.ts  # Vector store caseira
│   └── utils/                 # cosineSimilarity, chunking, lotes
├── static/
│   └── receitas.md            # Base de conhecimento indexada no boot
├── tests/
│   ├── unit/                  # Lógica pura: similaridade, chunking, ranking
│   └── e2e/                   # Rotas via app.inject(), com os services mockados
├── package.json
└── .env                        # Suas chaves (GROQ_API_KEY, NVIDIA_API_KEY)
frontend/                  # React + Vite (package.json próprio)
├── src/api.ts             # Client do POST /chat
├── src/App.tsx            # Tela do chat + carrinho
└── src/components/CardAcao.tsx  # Renderiza cada acao do agente
```

**Por que o `app.ts` não sobe o servidor?** Porque `buildApp()` devolve a instância montada, e aí o teste chama `app.inject()` — que executa a rota inteira (validação, controller, serialização) sem abrir socket nem porta. O `listen` fica no `server.ts`, que os testes não importam.

---

## Providers usados

Como o projeto é de estudo, ele mistura providers diferentes por tarefa, escolhendo o que cada um oferece de graça:

| Provider | Modelo | Uso |
|---|---|---|
| **Groq** | `openai/gpt-oss-120b` | Chat, function calling, geração de texto |
| **NVIDIA** | `nvidia/nv-embedqa-e5-v5` | Geração de embeddings |

Ambos são acessados pelo **SDK da `openai`**, só trocando o `baseURL` — os dois expõem uma API compatível com o formato da OpenAI, então não é preciso um client diferente para cada.

---

## Detalhes de implementação

Decisões que valem registro, geralmente tomadas depois de bater de frente com alguma limitação:

**Por que não usar o File Search da OpenAI?**
A API de Files/Vector Stores (`client.files.create` + `client.vectorStores.create`) é **exclusiva da OpenAI oficial** — exige uma key `sk-...` e não existe na Groq, NVIDIA ou OpenRouter. Em vez de pagar por isso, o mesmo trabalho foi implementado à mão em [`receitaRepository.ts`](backend/src/repositories/receitaRepository.ts) + [`receitaService.ts`](backend/src/services/receitaService.ts): chunking + embedding + cosine similarity. Dá mais trabalho e ensina bem mais.

**Por que Zod em vez de `response_format: json_schema`?**
A Groq não suporta `json_schema`. A saída usa `json_object` (que só garante *um JSON válido*, não *o formato certo*) e a validação do formato fica por conta do Zod, manualmente.

**Por que o `filter` no final do `montarCarrinho`?**
Porque `json_object` não garante conteúdo. Mesmo instruído a escolher só da lista, o modelo às vezes inventa um produto ou devolve mais de 5. O `filter` + `slice` em [`carrinhoService.ts`](backend/src/services/carrinhoService.ts) é a rede de segurança.

**Por que a indexação roda em lotes de 8?**
Porque indexar os 52 produtos e os chunks das receitas de uma vez dispara ~56 requisições simultâneas e a NVIDIA responde `429`. Aconteceu de verdade: 2 produtos ficaram sem embedding e sumiram da busca, sem erro visível na API. Quem denunciou foi o campo `falhas` do `/embeddings`. O [`emLotes`](backend/src/utils/lotes.ts) resolve, e o boot indexa catálogo e receitas em sequência, não em `Promise.all`.

**Por que os testes de rota mockam os services?**
Porque o objetivo é testar a rota — validação do body, status, formato da resposta — e não a Groq. Sem o mock, o teste fica lento, gasta cota e quebra sem internet. A lógica que dá para testar de verdade (similaridade, chunking, ranking) tem teste de unidade sem mock nenhum.

**Por que `input_type: 'query'` e `'passage'`?**
O `nv-embedqa-e5-v5` é assimétrico: ele gera vetores diferentes conforme o texto seja uma *pergunta* ou um *documento*. Por isso a indexação usa `'passage'` e a busca usa `'query'`. Usar o mesmo tipo nos dois lados piora sensivelmente o ranking.

**Por que o split de chunks usa `\r?\n`?**
Porque em arquivos salvos no Windows (CRLF) a separação de parágrafo é `\r\n\r\n`, que **nunca casa** com `/\n{2,}/`. Com a regex ingênua, o arquivo inteiro virava um chunk só, estourava o limite de 512 tokens do modelo, a API rejeitava, o erro era engolido por um `Promise.allSettled` e o `/upload` respondia `201 sucesso` com `totalChunks: 0`. Silenciosamente.

---

## Limitações conhecidas

São coisas aceitáveis num projeto de estudo, mas que não sobreviveriam a produção:

- **Tudo em memória.** Embeddings e chunks somem a cada restart, e são recalculados no boot. Com `tsx watch`, cada arquivo salvo refaz ~56 chamadas de embedding. Um banco com pgvector resolveria os dois problemas de uma vez.
- **Carrinho não persiste.** É `useState` no React: dar F5 zera. `localStorage` resolveria sem backend.
- **Sem autenticação.** Não existe usuário; o carrinho é de quem está com a aba aberta.
- **Falha de indexação de receita é silenciosa.** O `indexarReceitas` descarta o chunk quando o embedding falha, sem reportar quais — só o `totalChunks` denuncia. O `/embeddings` já reporta em `falhas`; o `/upload` ainda não.

---

## Pendente

### 🔴 Comparação de preços entre lojas

**É a funcionalidade principal do projeto e ainda não existe.** A ideia é o usuário perguntar por um produto e ver em qual mercado sai mais barato — hoje o catálogo não tem nem preço, nem loja.

O que falta:

- **Modelo de dados.** `Product` precisa de `preco` e `store_id`; `Store` não existe. Hoje [`produtoRepository.ts`](backend/src/repositories/produtoRepository.ts) guarda só `nome`, `estoque`, `descricao` e `embedding`, num array.
- **Banco de dados.** Este é o ponto em que ele passa a ser necessário de verdade: o mesmo produto em várias lojas com preços diferentes não cabe bem num array em memória. Postgres + pgvector resolveria junto o problema de reindexar os embeddings a cada restart.
- **Nova ferramenta no agente.** Algo como `comparar_precos(produto)` em [`chatService.ts`](backend/src/services/chatService.ts).
- **Ajustar o prompt e a tool existente.** ⚠️ Atenção: o `SYSTEM_PROMPT` atual **proíbe explicitamente** o assistente de falar sobre preço, e a `buscar_produtos` não devolve esse campo. Adicionar preço só no banco e no front não basta — a tela mostraria o valor e o assistente continuaria dizendo que não sabe.
- **Card novo no front.** Uma ação `tipo: 'comparacao'` em [`CardAcao.tsx`](frontend/src/components/CardAcao.tsx).

### Outras pendências

- **Persistir o carrinho** com `localStorage` (rápido, não depende de banco).
- **Validar o comportamento do agente com consulta irrelevante.** A busca vetorial sempre devolve algo, então o modelo é instruído a dizer que não encontrou. Falta confirmar que ele obedece — por exemplo, pedindo "me vê um pneu de carro".
- **Rodar `yarn test` depois das últimas mudanças.** Os testes passaram antes do refactor de lotes; depois disso só o typecheck foi verificado.

---

## Status

Projeto em evolução conforme o andamento do curso. Várias decisões de arquitetura foram tomadas e documentadas em comentários no próprio código, à medida que os problemas apareceram durante os testes.

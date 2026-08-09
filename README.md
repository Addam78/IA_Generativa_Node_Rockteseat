# IA Generativa Node

Projeto de **estudos** feito acompanhando o curso "Node.js com IA Generativa na prática" (Rocketseat), com adaptações e implementações próprias em cima do conteúdo original.

A ideia é experimentar, na prática, os quatro pilares de uma integração com LLM num backend Node/TypeScript:

| Conceito | Onde aparece |
|---|---|
| **Function calling** — o modelo chama funções do seu código | `/generate` |
| **Embeddings** — transformar texto em vetor | `/embeddings`, `/upload` |
| **Busca por similaridade** — comparar vetores | `/cart` |
| **RAG** — usar um documento como fonte da resposta | `/response`, `/vector-search` |

---

## Sumário

- [Como rodar](#como-rodar)
- [Documentação interativa (Scalar)](#documentação-interativa-scalar)
- [⚠️ A ordem de execução importa](#️-a-ordem-de-execução-importa)
- [As rotas, uma por uma](#as-rotas-uma-por-uma)
- [Os conceitos por trás](#os-conceitos-por-trás)
- [Estrutura de arquivos](#estrutura-de-arquivos)
- [Providers usados](#providers-usados)
- [Detalhes de implementação](#detalhes-de-implementação)

---

## Como rodar

**1. Instale as dependências**

```bash
yarn install
```

**2. Crie o `.env` na raiz**

Copie o `.env.example` e preencha com suas chaves:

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
```

---

## Documentação interativa (Scalar)

Com o servidor rodando, abra:

**http://localhost:3333/docs**

Ali você tem a referência completa da API com **"Test Request"** — dá para disparar as chamadas direto do navegador, sem Postman nem curl. Cada rota traz o corpo esperado, os exemplos de resposta e um aviso de qual pré-requisito ela tem.

A especificação OpenAPI crua fica em `http://localhost:3333/docs/openapi.json` (útil para importar no Postman/Insomnia de uma vez só, em vez de criar as requests na mão).

> A documentação é gerada a partir dos próprios `schema` declarados nas rotas em [`src/app.ts`](src/app.ts) — ela não é um arquivo separado que precisa ser mantido em sincronia. Mudou a rota, mudou o `/docs`.

---

## ⚠️ A ordem de execução importa

Este é o ponto que mais confunde no projeto, então vale destacar:

> **Os índices vivem em memória, num array dentro do processo Node.**
> Não há banco de dados nem cache em disco. **Todo restart do servidor zera tudo.**

E como o `yarn dev` roda com `tsx watch`, **qualquer arquivo salvo reinicia o processo** — inclusive uma vírgula no README. Se as rotas de repente pararem de achar contexto, quase sempre é isso.

### Fluxo correto

```mermaid
flowchart TD
    A[yarn dev] --> B[POST /upload<br/>indexa receitas.md]
    A --> C[POST /embeddings<br/>indexa o catálogo]
    B --> D[POST /vector-search<br/>pergunta sobre receitas]
    B --> E[POST /response<br/>carrinho com contexto]
    C --> E
    C --> F[POST /cart<br/>similaridade pura]
    A --> G[POST /generate<br/>function calling]
```

### Quem depende de quem

| Rota | Precisa de `/upload`? | Precisa de `/embeddings`? |
|---|:---:|:---:|
| `/generate` | ❌ | ❌ |
| `/cart` | ❌ | ✅ |
| `/response` | ✅ | ✅ |
| `/vector-search` | ✅ | ❌ |

**Na dúvida, rode `/upload` e `/embeddings` logo após subir o servidor.** São rápidos e não têm efeito colateral.

### Como saber se está indexado

O `/upload` devolve `totalChunks`. Se vier **`0`**, nada foi indexado — as rotas de RAG vão responder, mas sem contexto nenhum:

```json
{ "mensagem": "Arquivo indexado com sucesso", "totalChunks": 4 }
```

---

## As rotas, uma por uma

Todas são **POST** e, quando têm corpo, recebem o mesmo campo: `{ "message": "..." }` com `Content-Type: application/json`.

---

### `POST /generate` — Function calling

**Pré-requisito:** nenhum.

O modelo recebe sua pergunta junto com a descrição de duas ferramentas: `produtos_em_estoque` e `produtos_em_falta`. Ele decide **sozinho** se precisa chamá-las antes de responder. Se decidir que sim, o servidor executa a função de verdade em [`src/database.ts`](src/database.ts), devolve o resultado ao modelo, e ele então formula a resposta final.

É o que impede o modelo de inventar estoque: ele não *adivinha* o que tem no mercado, ele *consulta*.

```bash
curl -X POST http://localhost:3333/generate \
  -H "Content-Type: application/json" \
  -d '{"message":"o que tem em estoque para fazer um bolo?"}'
```

```json
{ "produtos": ["Farinha", "Açúcar", "Leite", "Óleo"] }
```

> O ciclo é recursivo ([`generateCompletion`](src/openai.ts)): a cada rodada o modelo pode pedir mais uma ferramenta, e a função se chama de novo até ele parar de pedir e devolver o texto final.

---

### `POST /cart` — Busca vetorial pura

**Pré-requisito:** `POST /embeddings`.

**Nenhum LLM é chamado aqui.** É só matemática:

1. Sua mensagem vira um vetor (embedding).
2. Esse vetor é comparado com o vetor de cada produto por **cosine similarity**.
3. Volta o ranking dos 10 mais próximos, **com o score**.

```bash
curl -X POST http://localhost:3333/cart \
  -H "Content-Type: application/json" \
  -d '{"message":"bolo"}'
```

```json
[
  { "nome": "Farinha", "similiaridade": 0.2357 },
  { "nome": "Carne Moída", "similiaridade": 0.2197 }
]
```

Use esta rota quando quiser **enxergar a similaridade crua** — ela mostra o que o modelo de embedding realmente "acha" parecido, sem um LLM no meio filtrando o resultado.

> Os scores costumam ser baixos (0,2–0,4) e isso é normal: o `nv-embedqa-e5-v5` é um modelo de *question answering*, calibrado para ranquear, não para produzir similaridades altas em termos absolutos. **O que importa é a ordem, não o valor.**

---

### `POST /embeddings` — Indexa o catálogo

**Pré-requisito:** nenhum. **É ele que habilita `/cart` e `/response`.**

Percorre os ~50 produtos de [`src/database.ts`](src/database.ts), gera o embedding de cada um (a partir de `nome: descrição`) e guarda em memória.

```bash
curl -X POST http://localhost:3333/embeddings
```

```
ok
```

Sem corpo na requisição. Rode uma vez a cada restart.

---

### `POST /upload` — Indexa as receitas

**Pré-requisito:** nenhum. **É ele que habilita `/vector-search` e o contexto do `/response`.**

Lê [`static/receitas.md`](static/receitas.md), quebra em pedaços (*chunks*) e gera o embedding de cada pedaço.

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

A conta que mede o quão próximas duas direções estão. Vai de `-1` (opostos) a `1` (idênticos). A implementação está em [`src/database.ts`](src/database.ts) — são cinco linhas, sem biblioteca nenhuma:

```ts
export function cosineSimilarity(a: number[], b: number[]): number {
  const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0)
  const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0))
  const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0))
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

O "banco de dados" dos embeddings. Em produção seria Pinecone, Qdrant, pgvector. Aqui é literalmente **um array em memória** ([`src/vectorStore.ts`](src/vectorStore.ts)) — o que é ruim para produção, mas ótimo para estudo: dá para ler a implementação inteira em 60 linhas e entender exatamente o que essas ferramentas fazem por baixo.

---

## Estrutura de arquivos

```
src/
├── app.ts           # Servidor Fastify, rotas e schemas OpenAPI
├── openai.ts        # Clients dos providers, function calling, embeddings, prompts
├── database.ts      # Catálogo de produtos (em memória) + cosineSimilarity
└── vectorStore.ts   # Vector store caseira: chunking, indexação e busca
static/
└── receitas.md      # Base de conhecimento indexada pelo /upload
```

---

## Providers usados

Como o projeto é de estudo, ele mistura providers diferentes por tarefa, escolhendo o que cada um oferece de graça:

| Provider | Modelo | Uso |
|---|---|---|
| **Groq** | `llama-3.3-70b-versatile` | Chat, function calling, geração de texto |
| **NVIDIA** | `nvidia/nv-embedqa-e5-v5` | Geração de embeddings |

Ambos são acessados pelo **SDK da `openai`**, só trocando o `baseURL` — os dois expõem uma API compatível com o formato da OpenAI, então não é preciso um client diferente para cada.

---

## Detalhes de implementação

Decisões que valem registro, geralmente tomadas depois de bater de frente com alguma limitação:

**Por que não usar o File Search da OpenAI?**
A API de Files/Vector Stores (`client.files.create` + `client.vectorStores.create`) é **exclusiva da OpenAI oficial** — exige uma key `sk-...` e não existe na Groq, NVIDIA ou OpenRouter. Em vez de pagar por isso, o mesmo trabalho foi implementado à mão em [`src/vectorStore.ts`](src/vectorStore.ts): chunking + embedding + cosine similarity. Dá mais trabalho e ensina bem mais.

**Por que Zod em vez de `response_format: json_schema`?**
A Groq não suporta `json_schema` na Responses API. A saída usa `json_object` (que só garante *um JSON válido*, não *o formato certo*) e a validação do formato fica por conta do Zod, manualmente.

**Por que o `filter` no final do `generateCart`?**
Porque `json_object` não garante conteúdo. Mesmo instruído a escolher só da lista, o modelo às vezes inventa um produto ou devolve mais de 5. O `filter` + `slice` em [`src/openai.ts`](src/openai.ts) é a rede de segurança.

**Por que `input_type: 'query'` e `'passage'`?**
O `nv-embedqa-e5-v5` é assimétrico: ele gera vetores diferentes conforme o texto seja uma *pergunta* ou um *documento*. Por isso a indexação usa `'passage'` e a busca usa `'query'`. Usar o mesmo tipo nos dois lados piora sensivelmente o ranking.

**Por que o split de chunks usa `\r?\n`?**
Porque em arquivos salvos no Windows (CRLF) a separação de parágrafo é `\r\n\r\n`, que **nunca casa** com `/\n{2,}/`. Com a regex ingênua, o arquivo inteiro virava um chunk só, estourava o limite de 512 tokens do modelo, a API rejeitava, o erro era engolido por um `Promise.allSettled` e o `/upload` respondia `201 sucesso` com `totalChunks: 0`. Silenciosamente.

---

## Limitações conhecidas

São coisas aceitáveis num projeto de estudo, mas que não sobreviveriam a produção:

- **Tudo em memória.** Embeddings e chunks somem a cada restart. Um banco (pgvector, Qdrant) resolveria.
- **Falhas silenciosas.** `embedProducts` e `indexarArquivo` usam `Promise.allSettled` com um `if (embedding)` que descarta erros sem avisar. O `/upload` chega a responder `201 sucesso` mesmo indexando zero chunks — só o `totalChunks` denuncia.
- **`similiaridade` está escrito errado** na resposta do `/cart`. Mantido por enquanto para não quebrar quem já usa a rota.
- **Sem testes automatizados.** A verificação é manual, via `/docs` ou Postman.

---

## Status

Projeto em evolução conforme o andamento do curso. Várias decisões de arquitetura foram tomadas e documentadas em comentários no próprio código, à medida que os problemas apareceram durante os testes.

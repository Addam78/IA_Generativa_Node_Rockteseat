# IA Generativa Node

Projeto de **estudos** feito acompanhando o curso "Node.js com IA Generativa na prática" (Rocketseat), com algumas adaptações e implementações próprias em cima do conteúdo original.

O foco é experimentar, na prática, os principais conceitos de integração com LLMs num backend Node/TypeScript: function calling, embeddings, busca por similaridade (RAG) e geração estruturada de respostas.

## Stack

- **Node.js + TypeScript** (ESM, `tsx` pra rodar sem build)
- **Fastify** — servidor HTTP
- **Zod** — validação de schema das respostas do modelo
- **SDK `openai`** — usado como client genérico (compatível com múltiplos providers via `baseURL`)

## Providers usados

Como o projeto é de estudo, ele mistura providers diferentes pra cada tipo de tarefa, dependendo do que cada um suporta de graça/mais barato:

| Provider | Uso | Motivo |
|---|---|---|
| **Groq** (`llama-3.3-70b-versatile`) | Chat, function calling, geração de texto | Rápido e gratuito pra uso de estudo |
| **NVIDIA** (`nvidia/nv-embedqa-e5-v5`) | Geração de embeddings | Endpoint de embeddings gratuito, compatível com SDK da OpenAI |

> A API de **Files/Vector Stores** da OpenAI (usada pra "File Search") é exclusiva da OpenAI oficial — não existe equivalente na Groq, NVIDIA ou OpenRouter. Por isso, em vez de usar esse recurso, foi implementada uma **vector store caseira** (ver seção abaixo).

## O que foi implementado

### 1. Function calling (`generateProducts`)
O modelo decide, sozinho, se precisa chamar as ferramentas `produtos_em_estoque` ou `produtos_em_falta` (que consultam o "banco de dados" em [`src/database.ts`](src/database.ts)) antes de responder — evita que ele invente informação de estoque.

### 2. Embeddings + busca por similaridade (produtos)
- `generateEmbedding` transforma texto em vetor via NVIDIA.
- `embedProducts` gera o embedding de cada produto do catálogo.
- `produtosSimilares` (em [`src/database.ts`](src/database.ts)) compara o embedding da mensagem do usuário com os embeddings dos produtos via **cosine similarity**, retornando os mais relevantes.

### 3. Vector store caseira (RAG sobre arquivo)
Alternativa ao "File Search" da OpenAI, implementada em [`src/vectorStore.ts`](src/vectorStore.ts):
1. O arquivo [`static/receitas.md`](static/receitas.md) é dividido em chunks por parágrafo.
2. Cada chunk vira um embedding (NVIDIA).
3. Na consulta, a pergunta do usuário também vira embedding e é comparada (cosine similarity) contra os chunks indexados, retornando os mais relevantes como contexto.

Isso é literalmente RAG (Retrieval-Augmented Generation) implementado na mão: retrieval (busca por similaridade) + augmented (contexto injetado no prompt) + generation (o LLM responde usando esse contexto).

### 4. Geração estruturada com Zod
Como a Groq não suporta `response_format: json_schema` na Responses API, as respostas usam `json_object` + validação manual com Zod — usado tanto pra montar carrinho de produtos (`generateCart`) quanto pra respostas estruturadas do RAG (`generateRespostaComContexto`, que devolve `{ encontrado, resposta, ingredientes, modoPreparo }`).

## Rotas disponíveis

| Rota | Método | Descrição |
|---|---|---|
| `/generate` | POST | Gera lista de produtos via function calling |
| `/cart` | POST | Busca produtos similares à mensagem, via embeddings |
| `/embeddings` | POST | Gera/atualiza embeddings de todos os produtos |
| `/response` | POST | Monta um carrinho de produtos, usando contexto de receitas (RAG) quando disponível |
| `/upload` | POST | Indexa `static/receitas.md` na vector store caseira |
| `/vector-search` | POST | Consulta a vector store e responde de forma estruturada |

## Como rodar

```bash
yarn install
```

Crie um `.env` na raiz com:
```
GROQ_API_KEY=...
NVIDIA_API_KEY=...
```

```bash
yarn dev
```

Servidor sobe em `http://localhost:3333`.

## Status

Projeto em evolução conforme o andamento do curso — várias decisões de arquitetura (providers, chunking, validação anti-alucinação) foram tomadas e documentadas em comentários no próprio código à medida que os problemas apareceram durante os testes.

import Fastify from 'fastify'
import { generateProducts } from './openai'
import { embedProducts, generateEmbedding, generateCart, generateRespostaComContexto } from './openai.js'
import { produtosSimilares, todosProdutos } from './database.js'
import { indexarArquivo, buscarContexto } from './vectorStore.js'
import { todo } from 'node:test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = Fastify()

app.post<{ Body: { message: string } }>('/generate', async (req, res) => {
  try {
    const products = await generateProducts(req.body.message)
    res.send(products)
  } catch (e) {
    console.error(e)
    res.status(500).send({ error: 'Internal Server Error' })
  }
})

app.post<{ Body: { message: string } }>('/cart', async (req, reply) => {
  const { message } = req.body
  const embedding = await generateEmbedding(message)

  if (!embedding) {
    return reply.status(500).send('Embedding não gerada ')
  }
  const produtos = produtosSimilares(embedding)
  return reply.send(produtos.map(p => ({
    nome: p.nome, similiaridade: p.similaridade
  })))
})

app.post('/embeddings', async (req, reply) => {
  await embedProducts()
  console.log(todosProdutos())
  reply.status(200).send('ok')
})

app.post<{ Body: { input: string } }>('/response', async (req, reply) => {
  const { input } = req.body
  const contexto = await buscarContexto(input)
  const cart = await generateCart(input, todosProdutos().map(p=>p.nome), contexto)
  reply.send(cart)
})

// Alternativa caseira ao "File Search" da OpenAI (vector_store_ids + tool file_search):
// indexa o arquivo localmente (chunk + embedding via NVIDIA) em vez de subir pra API de Files da OpenAI.
app.post('/upload', async (req, reply) => {
  const totalChunks = await indexarArquivo(path.join(__dirname, '..', 'static', 'receitas.md'))
  reply.status(201).send({ mensagem: 'Arquivo indexado com sucesso', totalChunks })
})

app.post<{ Body: { message: string } }>('/vector-search', async (req, reply) => {
  const { message } = req.body
  const contexto = await buscarContexto(message)
  const resposta = await generateRespostaComContexto(message, contexto)
  reply.send({  resposta })
})

app.listen({ port: 3333 }, () => {
  console.log('Server running on http://localhost:3333')
})

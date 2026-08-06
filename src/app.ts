import Fastify from 'fastify'
import { generateProducts } from './openai'
import { embedProducts, generateEmbedding, generateCart } from './openai.js'
import { produtosSimilares, todosProdutos } from './database.js'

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
  const cart = await generateCart(input, ['Feijão', 'Detergente'])
  reply.send(cart)
})

app.listen({ port: 3333 }, () => {
  console.log('Server running on http://localhost:3333')
})

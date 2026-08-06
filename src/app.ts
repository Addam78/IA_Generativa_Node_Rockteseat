import Fastify from 'fastify'
import { generateProducts } from './openai'
import { embedProducts, generateEmbedding } from './openai.js'
import { todosProdutos } from './database.js'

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

app.post("/embeddings",async (req,reply)=>{
  await embedProducts()
  console.log(todosProdutos())
  reply.status(200).send('ok')
})

app.listen({ port: 3333 }, () => {
  console.log('Server running on http://localhost:3333')
})

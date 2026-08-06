import Fastify from 'fastify'
import { generateProducts } from './openai'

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

app.listen({ port: 3333 }, () => {
  console.log('Server running on http://localhost:3333')
})

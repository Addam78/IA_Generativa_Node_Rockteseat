import Fastify from 'fastify'
import fastifySwagger from '@fastify/swagger'
import fastifyCors from '@fastify/cors'
import scalarApiReference from '@scalar/fastify-api-reference'
import { produtoRoutes } from './routes/produtoRoutes.js'
import { receitaRoutes } from './routes/receitaRoutes.js'
import { carrinhoRoutes } from './routes/carrinhoRoutes.js'
import { embeddingRoutes } from './routes/embeddingRoutes.js'
import { chatRoutes } from './routes/chatRoutes.js'

// Monta o app sem subir o servidor. O server.ts chama o listen; os testes usam
// app.inject(), que executa a rota inteira sem abrir socket nenhum.
export const buildApp = async () => {
  const app = Fastify()

  // Sem isso o front (Vite em :5173) não consegue chamar a API em :3333.
  await app.register(fastifyCors, { origin: true })

  await app.register(fastifySwagger, {
    openapi: {
      info: {
        title: 'IA Generativa Node — API',
        description:
          'API de estudos sobre integração com LLMs: function calling, embeddings, busca por similaridade e RAG.\n\n' +
          'O front usa uma rota só: `POST /chat`. O modelo decide via *function calling* se vai buscar produtos, ' +
          'consultar receitas ou montar um carrinho. As demais rotas expõem cada peça isolada, para estudo.\n\n' +
          'Os índices vivem **em memória** e são gerados no boot do servidor. Como o `yarn dev` roda com ' +
          '`tsx watch`, qualquer arquivo salvo reinicia o processo e reindexa.',
        version: '2.0.0',
      },
      servers: [{ url: 'http://localhost:3333', description: 'Ambiente local' }],
      tags: [
        { name: 'Setup', description: 'Reindexação manual. O boot já faz isso automaticamente.' },
        { name: 'Busca', description: 'Busca vetorial pura, sem LLM.' },
        { name: 'Geração', description: 'Rotas que chamam o LLM para produzir a resposta.' },
      ],
    },
  })

  await app.register(scalarApiReference, { routePrefix: '/docs' })

  await app.register(produtoRoutes)
  await app.register(receitaRoutes)
  await app.register(carrinhoRoutes)
  await app.register(embeddingRoutes)
  await app.register(chatRoutes)

  return app
}

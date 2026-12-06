import type { FastifyInstance } from 'fastify'
import { indexar } from '../controllers/embeddingController.js'

export const embeddingRoutes = async (app: FastifyInstance) => {
  app.post('/embeddings', {
    schema: {
      tags: ['Setup'],
      summary: 'Reindexa o catálogo de produtos',
      description:
        'Gera o embedding de cada produto do catálogo (`nome: descrição`) via NVIDIA e guarda **em memória**.\n\n' +
        'O servidor já roda isso no boot — esta rota serve para reindexar sem reiniciar.\n\n' +
        'Confira o `indexados`: produtos que a NVIDIA recusar aparecem em `falhas` e ficam invisíveis para ' +
        '`/cart` e `/chat`.',
      response: {
        200: {
          description: 'Catálogo indexado.',
          type: 'object',
          properties: {
            mensagem: { type: 'string' },
            totalProdutos: { type: 'integer', description: 'Quantos produtos existem no catálogo.' },
            indexados: { type: 'integer', description: 'Quantos ganharam embedding. Se for `0`, `/cart` responde `[]`.' },
            falhas: {
              type: 'array',
              items: { type: 'string' },
              description: 'Nomes dos produtos cujo embedding não foi gerado.',
            },
          },
        },
      },
    },
  }, indexar)
}

import type { FastifyInstance } from 'fastify'
import { conversarController } from '../controllers/chatController.js'
import { erro } from './schemas.js'

export const chatRoutes = async (app: FastifyInstance) => {
  app.post('/chat', {
    schema: {
      tags: ['Geração'],
      summary: 'Conversa com o agente — ele escolhe sozinho o que fazer',
      description:
        'Rota única do front. Em vez de o cliente decidir entre `/cart`, `/vector-search` e `/response`, o modelo ' +
        'escolhe via *function calling* entre três ferramentas: `buscar_produtos` (vetorial), `buscar_receita` ' +
        '(RAG) e `montar_carrinho`.\n\n' +
        'Além do texto, devolve `acoes` — o resultado de cada ferramenta, para o front renderizar cards de produto ' +
        'ou carrinho em vez de texto corrido.\n\n' +
        'É **stateless**: o histórico da conversa vem no corpo e é responsabilidade do front guardar.',
      body: {
        type: 'object',
        required: ['message'],
        properties: {
          message: { type: 'string', minLength: 1, description: 'Mensagem do usuário.' },
          historico: {
            type: 'array',
            description: 'Turnos anteriores, em ordem cronológica. Omita na primeira mensagem.',
            items: {
              type: 'object',
              required: ['role', 'content'],
              properties: {
                role: { type: 'string', enum: ['user', 'assistant'] },
                content: { type: 'string' },
              },
            },
          },
        },
      },
      response: {
        200: {
          description: 'Resposta do agente e as ações que ele executou.',
          type: 'object',
          properties: {
            resposta: { type: 'string', description: 'Texto para exibir no balão do chat.' },
            acoes: {
              type: 'array',
              description: 'Resultado de cada ferramenta chamada, na ordem. Vazio quando o modelo respondeu direto.',
              items: {
                type: 'object',
                properties: {
                  tipo: { type: 'string', enum: ['produtos', 'receita', 'carrinho'] },
                  dados: { type: 'object', additionalProperties: true },
                },
              },
            },
          },
        },
        500: { description: 'Falha na chamada ao modelo.', ...erro },
      },
    },
  }, conversarController)
}

import type { FastifyInstance } from 'fastify'
import { indexar, perguntar } from '../controllers/receitaController.js'
import { bodyMessage, erro } from './schemas.js'

export const receitaRoutes = async (app: FastifyInstance) => {
  app.post('/upload', {
    schema: {
      tags: ['Setup'],
      summary: 'Reindexa static/receitas.md na vector store',
      description:
        'Lê `static/receitas.md`, quebra em chunks por parágrafo (agrupando até 800 caracteres), gera o embedding ' +
        'de cada chunk e guarda **em memória**.\n\n' +
        'Substitui o *File Search* da OpenAI, que exige key `sk-...` oficial e não existe na Groq/NVIDIA.\n\n' +
        'O servidor já roda isso no boot — esta rota serve para reindexar sem reiniciar. Confira o `totalChunks`: ' +
        'se vier `0`, nada foi indexado e as rotas de RAG vão responder sem contexto.',
      response: {
        201: {
          description: 'Arquivo indexado.',
          type: 'object',
          properties: {
            mensagem: { type: 'string' },
            totalChunks: { type: 'integer', description: 'Quantos chunks foram indexados. `0` indica falha silenciosa.' },
          },
        },
      },
    },
  }, indexar)

  app.post('/vector-search', {
    schema: {
      tags: ['Geração'],
      summary: 'Pergunta sobre as receitas, com resposta estruturada (RAG)',
      description:
        'O modelo é instruído a responder apenas com base no contexto recuperado de `receitas.md`. Quando a ' +
        'informação não está lá, devolve `encontrado: false` em vez de inventar.',
      body: bodyMessage,
      response: {
        200: {
          description: 'Resposta estruturada validada com Zod.',
          type: 'object',
          properties: {
            resposta: {
              type: 'object',
              properties: {
                encontrado: { type: 'boolean', description: '`false` quando a resposta não está em `receitas.md`.' },
                resposta: { type: 'string', description: 'Resumo curto em texto corrido.' },
                ingredientes: { type: 'array', items: { type: 'string' } },
                modoPreparo: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
        500: { description: 'O modelo não retornou resposta.', ...erro },
      },
    },
  }, perguntar)
}

import type { FastifyInstance } from 'fastify'
import { gerar, buscar } from '../controllers/produtoController.js'
import { bodyMessage, erro, listaProdutos } from './schemas.js'

export const produtoRoutes = async (app: FastifyInstance) => {
  app.post('/generate', {
    schema: {
      tags: ['Geração'],
      summary: 'Gera lista de produtos via function calling',
      description:
        'O modelo (Groq / llama-3.3-70b) decide sozinho se precisa chamar as ferramentas `produtos_em_estoque` ou ' +
        '`produtos_em_falta` antes de responder, consultando o catálogo real do repositório. Isso evita que ele ' +
        'invente informação de estoque.\n\n' +
        '**Não depende de nenhuma outra rota** — pode ser chamada com o servidor recém-iniciado.',
      body: bodyMessage,
      response: {
        200: { description: 'Lista de produtos validada com Zod.', ...listaProdutos },
        500: { description: 'Falha na chamada ao modelo ou resposta fora do formato esperado.', ...erro },
      },
    },
  }, gerar)

  app.post('/cart', {
    schema: {
      tags: ['Busca'],
      summary: 'Produtos mais similares à mensagem (busca vetorial pura)',
      description:
        'Transforma a mensagem em embedding (NVIDIA) e compara com o embedding de cada produto por **cosine ' +
        'similarity**. Nenhum LLM é chamado aqui — é matemática de vetores pura.\n\n' +
        'O resultado passa por um corte relativo ao primeiro colocado, então o número de itens varia: uma consulta ' +
        'bem específica devolve poucos.\n\n' +
        '**Requer `POST /embeddings` antes** (ou o índice do boot).',
      body: bodyMessage,
      response: {
        200: {
          description: 'Produtos ordenados do mais para o menos similar.',
          type: 'array',
          items: {
            type: 'object',
            properties: {
              nome: { type: 'string' },
              descricao: { type: 'string' },
              similaridade: { type: 'number', description: 'Score de 0 a 1. Quanto maior, mais próximo semanticamente.' },
            },
          },
        },
        500: { description: 'Falha ao gerar o embedding da consulta.', ...erro },
      },
    },
  }, buscar)
}

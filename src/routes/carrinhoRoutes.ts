import type { FastifyInstance } from 'fastify'
import { montar } from '../controllers/carrinhoController.js'
import { bodyMessage, listaProdutos } from './schemas.js'

export const carrinhoRoutes = async (app: FastifyInstance) => {
  app.post('/response', {
    schema: {
      tags: ['Geração'],
      summary: 'Monta um carrinho de compras usando o contexto das receitas (RAG)',
      description:
        'Junta as duas pontas do projeto:\n\n' +
        '1. Busca na vector store os trechos de `receitas.md` mais relevantes para a mensagem (*retrieval*).\n' +
        '2. Injeta esses trechos no prompt junto com a lista de produtos reais (*augmented*).\n' +
        '3. O LLM devolve o carrinho (*generation*), que ainda passa por um filtro contra o catálogo para ' +
        'descartar produtos alucinados.\n\n' +
        'É por isso que pedir "feijoada" retorna *Azeite de Dendê* e *Carne de Sol*: esses nomes vêm da receita, ' +
        'não do nome do prato.',
      body: bodyMessage,
      response: {
        200: { description: 'Carrinho com até 5 produtos, todos existentes no catálogo.', ...listaProdutos },
      },
    },
  }, montar)
}

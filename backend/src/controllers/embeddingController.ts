import type { FastifyRequest, FastifyReply } from 'fastify'
import { indexarProdutos } from '../services/embeddingService.js'

export const indexar = async (_req: FastifyRequest, reply: FastifyReply) => {
  const { totalProdutos, indexados, falhas } = await indexarProdutos()

  return reply.send({
    mensagem: falhas.length
      ? `Catálogo indexado parcialmente: ${indexados} de ${totalProdutos} produtos`
      : 'Catálogo indexado com sucesso',
    totalProdutos,
    indexados,
    falhas,
  })
}

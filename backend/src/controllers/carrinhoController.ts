import type { FastifyRequest, FastifyReply } from 'fastify'
import { montarCarrinho } from '../services/carrinhoService.js'

export const montar = async (
  req: FastifyRequest<{ Body: { message: string } }>,
  reply: FastifyReply
) => {
  return reply.send(await montarCarrinho(req.body.message))
}

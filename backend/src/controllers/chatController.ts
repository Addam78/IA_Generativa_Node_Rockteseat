import type { FastifyRequest, FastifyReply } from 'fastify'
import { conversar, type MensagemChat } from '../services/chatService.js'

export const conversarController = async (
  req: FastifyRequest<{ Body: { message: string; historico?: MensagemChat[] } }>,
  reply: FastifyReply
) => {
  try {
    const { message, historico = [] } = req.body
    return reply.send(await conversar(message, historico))
  } catch (e) {
    console.error(e)
    return reply.status(500).send({ error: 'Internal Server Error' })
  }
}

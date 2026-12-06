import type { FastifyRequest, FastifyReply } from 'fastify'
import { buscarContexto, responderComContexto, indexarReceitas } from '../services/receitaService.js'

export const indexar = async (_req: FastifyRequest, reply: FastifyReply) => {
  const totalChunks = await indexarReceitas()
  return reply.status(201).send({ mensagem: 'Arquivo indexado com sucesso', totalChunks })
}

export const perguntar = async (
  req: FastifyRequest<{ Body: { message: string } }>,
  reply: FastifyReply
) => {
  const contexto = await buscarContexto(req.body.message)
  const resposta = await responderComContexto(req.body.message, contexto)

  if (!resposta) {
    return reply.status(500).send({ error: 'O modelo não retornou resposta' })
  }

  return reply.send({ resposta })
}

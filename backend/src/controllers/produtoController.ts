import type { FastifyRequest, FastifyReply } from 'fastify'
import { gerarListaProdutos, buscarSimilares } from '../services/produtoService.js'

type CorpoMensagem = { message: string }

export const gerar = async (req: FastifyRequest<{ Body: CorpoMensagem }>, reply: FastifyReply) => {
  try {
    return reply.send(await gerarListaProdutos(req.body.message))
  } catch (e) {
    console.error(e)
    return reply.status(500).send({ error: 'Internal Server Error' })
  }
}

export const buscar = async (req: FastifyRequest<{ Body: CorpoMensagem }>, reply: FastifyReply) => {
  const produtos = await buscarSimilares(req.body.message)

  if (!produtos) {
    return reply.status(500).send({ error: 'Não foi possível gerar o embedding da consulta' })
  }

  return reply.send(produtos)
}

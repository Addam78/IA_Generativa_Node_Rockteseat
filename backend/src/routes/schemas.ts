// Schema reaproveitado: quase todas as rotas recebem o mesmo corpo { message }.
// Declarar isso faz o Fastify devolver 400 (e não 500) quando o body vem vazio.
export const bodyMessage = {
  type: 'object',
  required: ['message'],
  properties: {
    message: {
      type: 'string',
      minLength: 1,
      description: 'Texto em linguagem natural enviado pelo usuário.',
    },
  },
} as const

export const erro = {
  type: 'object',
  properties: { error: { type: 'string' } },
} as const

export const listaProdutos = {
  type: 'object',
  properties: { produtos: { type: 'array', items: { type: 'string' } } },
} as const

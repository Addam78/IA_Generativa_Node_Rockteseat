import type { ChatCompletionTool, ChatCompletionMessageParam } from 'openai/resources/index'
import { z } from 'zod'
import { groq } from '../config/llm.js'
import { env } from '../config/env.js'
import { gerarEmbedding } from './embeddingService.js'
import { produtosEmEstoque, produtosEmFalta, produtosSimilares } from '../repositories/produtoRepository.js'

const listaProdutosSchema = z.object({
  produtos: z.array(z.string()),
})

const tools: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'produtos_em_estoque',
      description: 'Lista os produtos que estão em estoque.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      strict: true,
    },
  },
  {
    type: 'function',
    function: {
      name: 'produtos_em_falta',
      description: 'Lista os produtos que estão em falta.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      strict: true,
    },
  },
]

const funcoes: Record<string, () => string[]> = {
  produtos_em_estoque: produtosEmEstoque,
  produtos_em_falta: produtosEmFalta,
}

// A cada rodada o modelo pode pedir uma tool. Repete até ele parar de pedir e responder.
// A Groq não deixa combinar `tools` com `response_format`, então o json final depende
// só da instrução no prompt.
const completarComTools = async (messages: ChatCompletionMessageParam[], rodadas = 4) => {
  for (let i = 0; i < rodadas; i++) {
    const completion = await groq.chat.completions.create({
      model: env.MODELO_CHAT,
      max_completion_tokens: 500,
      tools,
      messages,
    })

    const mensagem = completion.choices[0]?.message
    if (!mensagem) throw new Error('Resposta vazia do modelo')
    if (mensagem.refusal) throw new Error('Refusal')

    const toolCalls = mensagem.tool_calls ?? []
    if (!toolCalls.length) return mensagem.content ?? ''

    messages.push({ role: 'assistant', content: mensagem.content, tool_calls: toolCalls })

    for (const toolCall of toolCalls) {
      if (toolCall.type !== 'function') continue
      const funcao = funcoes[toolCall.function.name]
      messages.push({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(funcao ? funcao() : { erro: 'Ferramenta desconhecida' }),
      })
    }
  }

  throw new Error('Limite de rodadas de tool calling atingido')
}

export const gerarListaProdutos = async (message: string) => {
  const conteudo = await completarComTools([
    {
      role: 'system',
      content:
        'Consulte sempre os produtos reais do banco de dados através das ferramentas disponíveis antes de responder. ' +
        'Nunca invente produtos ou informações de estoque. Responda sempre em formato json {produtos: string[]}.',
    },
    { role: 'user', content: message },
  ])

  return listaProdutosSchema.parse(JSON.parse(conteudo))
}

export const buscarSimilares = async (message: string, limite = 10) => {
  const embedding = await gerarEmbedding(message)
  if (!embedding) return null

  return produtosSimilares(embedding, { limite }).map(p => ({
    nome: p.nome,
    descricao: p.descricao,
    similaridade: Number(p.similaridade.toFixed(4)),
  }))
}

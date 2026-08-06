import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import OpenAI from 'openai'
import type { ChatCompletionTool, ChatCompletionMessageParam } from 'openai/resources/index'
import { z } from 'zod'
import { produtosEmEstoque, produtosEmFalta } from './database'
import { todosProdutos, setarEmbedding } from './database.js'
import type { ResponseCreateParams } from 'openai/resources/beta.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '..', '.env') })

const schema = z.object({
  produtos: z.array(z.string()),
})

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1',
})

const embeddingClient = new OpenAI({
  apiKey: process.env.NVIDIA_API_KEY,
  baseURL: 'https://integrate.api.nvidia.com/v1',
})

const tools: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'produtos_em_estoque',
      description: 'Lista os produtos que estão em estoque.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      strict: true,
    },
  },
  {
    type: 'function',
    function: {
      name: 'produtos_em_falta',
      description: 'Lista os produtos que estão em falta.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      strict: true,
    },
  },
]

const toolsMap: Record<string, () => unknown> = {
  produtos_em_estoque: produtosEmEstoque,
  produtos_em_falta: produtosEmFalta,
}

// Recursivo: a cada round o modelo pode pedir uma nova tool call. A função se chama de novo
// até ele parar de pedir tools e devolver o conteúdo final. A Groq não deixa combinar `tools`
// com `response_format` na mesma chamada, então o JSON final depende só da instrução no prompt.
const generateCompletion = async (messages: ChatCompletionMessageParam[]) => {
  const completion = await client.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_completion_tokens: 500,
    tools,
    messages,
  })

  if (completion.choices[0].message.refusal) {
    throw new Error('Refusal')
  }

  const { tool_calls: toolCalls } = completion.choices[0].message

  if (toolCalls && toolCalls.length > 0) {
    const [toolCall] = toolCalls

    const functionToCall = toolsMap[toolCall.function.name]
    if (!functionToCall) {
      throw new Error('Function not found')
    }

    const result = functionToCall()

    messages.push({
      role: 'assistant',
      content: completion.choices[0].message.content,
      tool_calls: toolCalls,
    })
    messages.push({
      role: 'tool',
      tool_call_id: toolCall.id,
      content: JSON.stringify(result),
    })

    return generateCompletion(messages)
  }

  return completion
}

export const generateProducts = async (message: string) => {
  const messages: ChatCompletionMessageParam[] = [
    {
      role: 'system',
      content: 'Consulte sempre os produtos reais do banco de dados através das ferramentas disponíveis antes de responder. Nunca invente produtos ou informações de estoque. Responda sempre em formato json {produtos: string[]}.',
    },
    {
      role: 'user',
      content: message,
    },
  ]

  const completion = await generateCompletion(messages)
  const output = JSON.parse(completion.choices[0].message.content ?? '')
  return schema.parse(output)
}

export const generateEmbedding = async (input: string, inputType: 'query' | 'passage' = 'query') => {
  try {
    const response = await embeddingClient.embeddings.create({
      input,
      model: 'nvidia/nv-embedqa-e5-v5',
      // @ts-expect-error campos exigidos pela API da NVIDIA, fora do tipo padrão da SDK da OpenAI
      input_type: inputType,
      encoding_format: 'float',
    })

    return response.data[0].embedding ?? null
  } catch (e) {
    console.error(e)
    return null
  }
}

export const embedProducts = async () => {
  const produtos = todosProdutos()

  await Promise.allSettled(
    produtos.map(async (p, index) => {
      const embedding = await generateEmbedding(`${p.nome}: ${p.descricao}`, 'passage')
      if (embedding) {
        setarEmbedding(index, embedding)
      }
    })
  )
}
export const generateResponse = async (params : ResponseCreateParams) =>{
  const response = await client.responses.create(params)
  
  if(response.output_parsed){
    return response.output_text
  }
  if(response.output_text){
    return response.output_text
  }
  return null
}

export const generateCart = async (input: string, products: string[]) => {
  // A Groq não suporta text.format json_schema (zodTextFormat/.parse) na Responses API,
  // mesmo erro "does not support response format json_schema" de antes. Usa json_object
  // + validação manual com Zod, igual no restante do projeto.
  const output = await generateResponse({
    model: 'llama-3.3-70b-versatile',
    instructions: `Retorne uma lista de até 5 produtos que satisfação a necessidade do usuário. Os produtos disponíveis são os seguintes ${JSON.stringify(products)}. Responda sempre em formato json {produtos: string[]}.`,
    input,
    text: { format: { type: 'json_object' } },
  })

  if (!output) return null

  const parsed = JSON.parse(output)
  return schema.parse(parsed)
}
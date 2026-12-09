import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { groq } from '../config/llm.js'
import { env } from '../config/env.js'
import { dividirEmChunks } from '../utils/chunking.js'
import { emLotes } from '../utils/lotes.js'
import { gerarEmbedding } from './embeddingService.js'
import { limparChunks, salvarChunk, totalChunks, chunksSimilares } from '../repositories/receitaRepository.js'

const respostaSchema = z.object({
  encontrado: z.boolean(),
  resposta: z.string(),
  ingredientes: z.array(z.string()),
  modoPreparo: z.array(z.string()),
})

export const indexarReceitas = async (caminho = env.CAMINHO_RECEITAS) => {
  const conteudo = await readFile(caminho, 'utf-8')
  const chunks = dividirEmChunks(conteudo)

  limparChunks()

  await emLotes(chunks, async (texto) => {
    const embedding = await gerarEmbedding(texto, 'passage')
    if (embedding) salvarChunk({ texto, embedding })
  })

  return totalChunks()
}

export const buscarContexto = async (pergunta: string, topK = 3) => {
  const embedding = await gerarEmbedding(pergunta, 'query')
  if (!embedding) return []

  return chunksSimilares(embedding, topK).map(c => c.texto)
}

export const responderComContexto = async (pergunta: string, contexto: string[]) => {
  // A Groq não aceita response_format json_schema, então pedimos json_object
  // e validamos na mão com Zod.
  const completion = await groq.chat.completions.create({
    model: env.MODELO_CHAT,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'Responda usando apenas as informações do contexto abaixo. Se a resposta não estiver no contexto, ' +
          'defina "encontrado" como false e explique em "resposta" que não encontrou, deixando "ingredientes" ' +
          `e "modoPreparo" vazios.\n\nContexto:\n${contexto.join('\n\n---\n\n')}\n\n` +
          'Responda sempre em json {encontrado: boolean, resposta: string, ingredientes: string[], modoPreparo: string[]}. ' +
          '"resposta" é um resumo curto em texto corrido. "ingredientes" e "modoPreparo" são listas, um item por elemento.',
      },
      { role: 'user', content: pergunta },
    ],
  })

  const conteudo = completion.choices[0]?.message.content
  if (!conteudo) return null

  return respostaSchema.parse(JSON.parse(conteudo))
}

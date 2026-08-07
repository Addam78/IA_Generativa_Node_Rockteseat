// Alternativa caseira ao "File Search" da OpenAI (client.files.create + client.vectorStores.create).
// Aquela API é exclusiva da OpenAI oficial (precisa de key sk-..., não funciona com Groq/NVIDIA/OpenRouter).
// Aqui fazemos o mesmo trabalho manualmente: dividir o arquivo em chunks, gerar embedding de cada um
// (via NVIDIA, reaproveitando generateEmbedding) e buscar por cosineSimilarity na hora da consulta.
import { readFile } from 'node:fs/promises'
import { generateEmbedding } from './openai.js'
import { cosineSimilarity } from './database.js'

type Chunk = {
  texto: string
  embedding: number[]
}

const vectorStore: Chunk[] = []

function dividirEmChunks(texto: string, tamanho = 800): string[] {
  const paragrafos = texto.split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
  const chunks: string[] = []
  let atual = ''

  for (const paragrafo of paragrafos) {
    if (atual && (atual.length + paragrafo.length + 2) > tamanho) {
      chunks.push(atual)
      atual = paragrafo
    } else {
      atual = atual ? `${atual}\n\n${paragrafo}` : paragrafo
    }
  }
  if (atual) chunks.push(atual)

  return chunks
}

export const indexarArquivo = async (caminho: string) => {
  const conteudo = await readFile(caminho, 'utf-8')
  const chunks = dividirEmChunks(conteudo)

  vectorStore.length = 0

  await Promise.allSettled(
    chunks.map(async (texto) => {
      const embedding = await generateEmbedding(texto, 'passage')
      if (embedding) {
        vectorStore.push({ texto, embedding })
      }
    })
  )

  return vectorStore.length
}

export const buscarContexto = async (pergunta: string, topK = 3) => {
  const embedding = await generateEmbedding(pergunta, 'query')
  if (!embedding) return []

  return vectorStore
    .map(chunk => ({ ...chunk, similaridade: cosineSimilarity(chunk.embedding, embedding) }))
    .sort((a, b) => b.similaridade - a.similaridade)
    .slice(0, topK)
    .map(c => c.texto)
}

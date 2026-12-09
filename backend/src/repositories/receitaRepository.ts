// Vector store caseira, tudo em memória.
// É a alternativa ao "File Search" da OpenAI (client.files.create + client.vectorStores.create),
// que é exclusivo da OpenAI oficial (key sk-...) e não existe na Groq/NVIDIA.
// Aqui o trabalho é manual: quebrar o arquivo em chunks, gerar embedding de cada um e
// buscar por cosineSimilarity na hora da consulta.
import { cosineSimilarity } from '../utils/similarity.js'

export type Chunk = {
  texto: string
  embedding: number[]
}

const chunks: Chunk[] = []

export const limparChunks = () => {
  chunks.length = 0
}

export const salvarChunk = (chunk: Chunk) => {
  chunks.push(chunk)
}

export const totalChunks = () => chunks.length

export const chunksSimilares = (embedding: number[], topK = 3) => {
  return chunks
    .map(chunk => ({ ...chunk, similaridade: cosineSimilarity(chunk.embedding, embedding) }))
    .sort((a, b) => b.similaridade - a.similaridade)
    .slice(0, topK)
}

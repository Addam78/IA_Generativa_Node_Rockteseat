import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const raiz = path.resolve(__dirname, '..', '..')

dotenv.config({ path: path.join(raiz, '.env') })

export const env = {
  PORT: Number(process.env.PORT ?? 3333),
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  NVIDIA_API_KEY: process.env.NVIDIA_API_KEY,

  // Groq responde o chat/function calling; a NVIDIA gera os embeddings.
  // Separado porque a Groq não expõe modelo de embedding.
  MODELO_CHAT: 'llama-3.3-70b-versatile',
  MODELO_EMBEDDING: 'nvidia/nv-embedqa-e5-v5',

  CAMINHO_RECEITAS: path.join(raiz, 'static', 'receitas.md'),
} as const

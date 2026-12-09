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
  MODELO_CHAT: 'openai/gpt-oss-120b',
  // nv-embedqa-e5-v5, llama-3.2-nv-embedqa-1b-v2 e nemotron-3-embed-1b foram descontinuados
  // em sequência pela NVIDIA (410 Gone). nemotron-3.5-embed-1b é o substituto atual,
  // mesmo contrato de input_type query/passage - confirmado via curl direto na API.
  MODELO_EMBEDDING: 'nvidia/nemotron-3.5-embed-1b',

  CAMINHO_RECEITAS: path.join(raiz, 'static', 'receitas.md'),
} as const

import OpenAI from 'openai'
import { env } from './env.js'

// Os dois provedores falam o protocolo da OpenAI, então a mesma SDK atende ambos -
// muda só a baseURL e a key.
export const groq = new OpenAI({
  apiKey: env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1',
})

export const nvidia = new OpenAI({
  apiKey: env.NVIDIA_API_KEY,
  baseURL: 'https://integrate.api.nvidia.com/v1',
})

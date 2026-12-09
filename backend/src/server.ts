import { buildApp } from './app.js'
import { env } from './config/env.js'
import { indexarProdutos } from './services/embeddingService.js'
import { indexarReceitas } from './services/receitaService.js'

const app = await buildApp()

await app.listen({ port: env.PORT })
console.log(`Server running on http://localhost:${env.PORT}`)
console.log(`Documentação (Scalar) em http://localhost:${env.PORT}/docs`)

// Indexa depois do listen, não antes: o front não deve depender de alguém chamar
// /embeddings e /upload na mão, mas também não faz sentido segurar o boot por ~10s.
// Enquanto não termina, /chat e /cart respondem sem resultado.
console.log('Indexando catálogo e receitas...')

// Um de cada vez, não em Promise.all: os dois disputam o mesmo rate limit da NVIDIA.
const produtos = await indexarProdutos()
const chunks = await indexarReceitas()

console.log(`Produtos indexados: ${produtos.indexados}/${produtos.totalProdutos}`)
if (produtos.falhas.length) console.warn('Falharam:', produtos.falhas.join(', '))
console.log(`Chunks de receita indexados: ${chunks}`)

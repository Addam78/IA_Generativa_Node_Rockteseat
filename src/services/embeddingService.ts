import { nvidia } from '../config/llm.js'
import { env } from '../config/env.js'
import { todosProdutos, setarEmbedding } from '../repositories/produtoRepository.js'
import { emLotes } from '../utils/lotes.js'

// inputType: a NVIDIA exige dizer se o texto é a pergunta ('query') ou o conteúdo indexado
// ('passage'). Usar o tipo errado piora bastante a similaridade.
export const gerarEmbedding = async (input: string, inputType: 'query' | 'passage' = 'query') => {
  try {
    const response = await nvidia.embeddings.create({
      input,
      model: env.MODELO_EMBEDDING,
      // @ts-expect-error campo exigido pela NVIDIA, fora do tipo padrão da SDK da OpenAI
      input_type: inputType,
      encoding_format: 'float',
    })

    return response.data[0]?.embedding ?? null
  } catch (e) {
    console.error(e)
    return null
  }
}

export const indexarProdutos = async () => {
  const produtos = todosProdutos()

  const resultados = await emLotes(produtos, async (p, index) => {
    const embedding = await gerarEmbedding(`${p.nome}: ${p.descricao}`, 'passage')
    if (!embedding) {
      throw new Error(`Embedding não gerada para "${p.nome}"`)
    }
    setarEmbedding(index, embedding)
  })

  // Devolve o balanço em vez de um "ok" cego: se a NVIDIA recusar alguns produtos,
  // quem chamou precisa saber quais ficaram de fora.
  const falhas = produtos
    .filter((_, i) => resultados[i]?.status === 'rejected')
    .map(p => p.nome)

  return {
    totalProdutos: produtos.length,
    indexados: produtos.length - falhas.length,
    falhas,
  }
}

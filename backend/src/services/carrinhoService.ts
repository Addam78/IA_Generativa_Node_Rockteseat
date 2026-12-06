import { z } from 'zod'
import { groq } from '../config/llm.js'
import { env } from '../config/env.js'
import { todosProdutos } from '../repositories/produtoRepository.js'
import { buscarContexto } from './receitaService.js'

const listaProdutosSchema = z.object({
  produtos: z.array(z.string()),
})

export const montarCarrinho = async (pedido: string) => {
  // RAG: busca os trechos das receitas relacionados ao pedido e injeta no prompt.
  // É por isso que "feijoada" traz Azeite de Dendê - o nome vem da receita, não do prato.
  const contexto = await buscarContexto(pedido)
  const nomes = todosProdutos().map(p => p.nome)

  const contextoTexto = contexto.length
    ? `\n\nContexto (receita relacionada ao pedido, use para entender o que o usuário precisa):\n${contexto.join('\n\n---\n\n')}`
    : ''

  const completion = await groq.chat.completions.create({
    model: env.MODELO_CHAT,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'Retorne uma lista de até 5 produtos que atendam à necessidade do usuário. Escolha SOMENTE produtos ' +
          `que existam, com grafia EXATAMENTE igual, na lista a seguir - nunca invente ou altere um nome: ${JSON.stringify(nomes)}.` +
          `${contextoTexto} Responda sempre em formato json {produtos: string[]}.`,
      },
      { role: 'user', content: pedido },
    ],
  })

  const conteudo = completion.choices[0]?.message.content
  if (!conteudo) return { produtos: [] }

  const { produtos } = listaProdutosSchema.parse(JSON.parse(conteudo))

  // Defesa contra alucinação: às vezes o modelo inventa produto fora da lista
  // ou ignora o limite de 5.
  return { produtos: produtos.filter(nome => nomes.includes(nome)).slice(0, 5) }
}

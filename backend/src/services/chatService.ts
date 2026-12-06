// O agente do /chat: em vez de o front escolher qual rota chamar, o modelo decide sozinho
// entre buscar produtos, consultar receitas e montar carrinho.
// As rotas antigas continuam existindo - aqui elas viram ferramentas.
import type { ChatCompletionTool, ChatCompletionMessageParam } from 'openai/resources/index'
import { groq } from '../config/llm.js'
import { env } from '../config/env.js'
import { buscarSimilares } from './produtoService.js'
import { buscarContexto } from './receitaService.js'
import { montarCarrinho } from './carrinhoService.js'

export type Acao = {
  tipo: 'produtos' | 'receita' | 'carrinho'
  dados: Record<string, unknown>
}

export type MensagemChat = {
  role: 'user' | 'assistant'
  content: string
}

const tools: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'buscar_produtos',
      description:
        'Busca produtos no catálogo por similaridade. Use quando o usuário procura um item ' +
        'específico ("tem macarrão?", "produtos de limpeza").',
      parameters: {
        type: 'object',
        properties: {
          consulta: { type: 'string', description: 'O que procurar, em linguagem natural.' },
        },
        required: ['consulta'],
        additionalProperties: false,
      },
      strict: true,
    },
  },
  {
    type: 'function',
    function: {
      name: 'buscar_receita',
      description:
        'Consulta a base de receitas e devolve os trechos mais relevantes. Use para perguntas ' +
        'sobre como preparar um prato, ingredientes ou modo de preparo.',
      parameters: {
        type: 'object',
        properties: {
          pergunta: { type: 'string', description: 'A pergunta sobre a receita.' },
        },
        required: ['pergunta'],
        additionalProperties: false,
      },
      strict: true,
    },
  },
  {
    type: 'function',
    function: {
      name: 'montar_carrinho',
      description:
        'Monta uma lista de compras com produtos reais do catálogo a partir de um pedido ' +
        '("quero fazer uma feijoada"). Já consulta as receitas por dentro.',
      parameters: {
        type: 'object',
        properties: {
          pedido: { type: 'string', description: 'O que o usuário quer cozinhar ou comprar.' },
        },
        required: ['pedido'],
        additionalProperties: false,
      },
      strict: true,
    },
  },
]

// Cada executor devolve o que vai para o modelo e, quando faz sentido, a ação que o front
// usa para desenhar cards de produto/carrinho em vez de só texto.
type Saida = { resultado: unknown; acao?: Acao }

const executarFerramenta = async (nome: string, args: any): Promise<Saida> => {
  if (nome === 'buscar_produtos') {
    const consulta = String(args.consulta ?? '')
    const produtos = await buscarSimilares(consulta, 5)

    if (!produtos) return { resultado: { erro: 'Não foi possível gerar o embedding da consulta.' } }

    return {
      resultado: {
        produtos,
        // O score sozinho não separa relevante de irrelevante (ver produtoRepository),
        // então o aviso vai junto para o modelo julgar.
        aviso: 'A busca é por proximidade e SEMPRE devolve algo. Se os produtos não tiverem relação com a consulta, diga que não encontrou.',
      },
      acao: { tipo: 'produtos', dados: { consulta, produtos } },
    }
  }

  if (nome === 'buscar_receita') {
    const pergunta = String(args.pergunta ?? '')
    const trechos = await buscarContexto(pergunta)

    if (!trechos.length) {
      return { resultado: { trechos: [], aviso: 'Nenhum trecho relevante. Não invente a receita.' } }
    }

    return {
      resultado: { trechos, aviso: 'Responda apenas com base nestes trechos.' },
      acao: { tipo: 'receita', dados: { pergunta, trechos } },
    }
  }

  if (nome === 'montar_carrinho') {
    const pedido = String(args.pedido ?? '')
    const { produtos } = await montarCarrinho(pedido)

    return {
      resultado: { produtos },
      acao: { tipo: 'carrinho', dados: { pedido, produtos } },
    }
  }

  return { resultado: { erro: `Ferramenta desconhecida: ${nome}` } }
}

const SYSTEM_PROMPT =
  'Você é um assistente de compras de supermercado. Responda sempre em português do Brasil, de forma curta e direta.\n\n' +
  'Use as ferramentas disponíveis - nunca invente produtos, preços, receitas ou estoque. Se a ferramenta não ' +
  'trouxer nada relacionado ao que o usuário pediu, diga isso em vez de improvisar.\n\n' +
  'Não repita listas longas: o resultado já aparece na tela do aplicativo. Comente em uma ou duas frases.'

// Teto de rodadas: sem isso um modelo que insiste em chamar ferramenta trava o request.
const MAX_RODADAS = 4

export const conversar = async (mensagem: string, historico: MensagemChat[] = []) => {
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...historico,
    { role: 'user', content: mensagem },
  ]

  const acoes: Acao[] = []

  for (let rodada = 0; rodada < MAX_RODADAS; rodada++) {
    const completion = await groq.chat.completions.create({
      model: env.MODELO_CHAT,
      max_completion_tokens: 600,
      tools,
      messages,
    })

    const escolha = completion.choices[0]?.message
    if (!escolha) throw new Error('Resposta vazia do modelo')
    if (escolha.refusal) throw new Error('Refusal')

    const toolCalls = escolha.tool_calls ?? []
    if (!toolCalls.length) {
      return { resposta: escolha.content ?? '', acoes }
    }

    messages.push({ role: 'assistant', content: escolha.content, tool_calls: toolCalls })

    // O modelo pode pedir várias ferramentas na mesma rodada, e a API exige uma resposta
    // `tool` para CADA tool_call_id - senão a próxima chamada é rejeitada.
    for (const toolCall of toolCalls) {
      if (toolCall.type !== 'function') continue

      let resultado: unknown
      let acao: Acao | undefined

      try {
        const saida = await executarFerramenta(
          toolCall.function.name,
          JSON.parse(toolCall.function.arguments || '{}')
        )
        resultado = saida.resultado
        acao = saida.acao
      } catch (e) {
        // Erro de ferramenta volta como conteúdo, não como exceção: assim o modelo
        // consegue avisar o usuário em vez de derrubar o request.
        console.error(e)
        resultado = { erro: 'Falha ao executar a ferramenta.' }
      }

      if (acao) acoes.push(acao)
      messages.push({ role: 'tool', tool_call_id: toolCall.id, content: JSON.stringify(resultado) })
    }
  }

  return { resposta: 'Não consegui concluir sua solicitação. Pode reformular?', acoes }
}

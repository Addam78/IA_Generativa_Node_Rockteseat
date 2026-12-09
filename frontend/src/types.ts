export type Produto = {
  nome: string
  descricao: string
  similaridade: number
}

// O backend devolve uma acao por ferramenta que o agente chamou.
// O `dados` muda conforme o `tipo`.
export type Acao =
  | { tipo: 'produtos'; dados: { consulta: string; produtos: Produto[] } }
  | { tipo: 'receita'; dados: { pergunta: string; trechos: string[] } }
  | { tipo: 'carrinho'; dados: { pedido: string; produtos: string[] } }

export type Mensagem = {
  role: 'user' | 'assistant'
  content: string
  acoes?: Acao[]
}

export type RespostaChat = {
  resposta: string
  acoes: Acao[]
}

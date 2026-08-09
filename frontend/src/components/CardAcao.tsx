import type { Acao } from '../types'

type Props = {
  acao: Acao
  onAdicionar: (nome: string) => void
}

// Renderiza o resultado de uma ferramenta. É isso que diferencia o chat de um
// texto corrido: os produtos viram cards com botão de adicionar ao carrinho.
export function CardAcao({ acao, onAdicionar }: Props) {
  if (acao.tipo === 'produtos') {
    if (!acao.dados.produtos.length) return null

    return (
      <div className="card">
        <span className="card-titulo">Produtos encontrados</span>
        <ul className="lista-produtos">
          {acao.dados.produtos.map(p => (
            <li key={p.nome}>
              <div>
                <strong>{p.nome}</strong>
                <p>{p.descricao}</p>
                <span className="score">similaridade {p.similaridade.toFixed(2)}</span>
              </div>
              <button onClick={() => onAdicionar(p.nome)}>Adicionar</button>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  if (acao.tipo === 'carrinho') {
    if (!acao.dados.produtos.length) return null

    return (
      <div className="card">
        <span className="card-titulo">Sugestão de carrinho</span>
        <ul className="lista-simples">
          {acao.dados.produtos.map(nome => (
            <li key={nome}>
              <span>{nome}</span>
              <button onClick={() => onAdicionar(nome)}>Adicionar</button>
            </li>
          ))}
        </ul>
        <button
          className="botao-secundario"
          onClick={() => acao.dados.produtos.forEach(onAdicionar)}
        >
          Adicionar tudo ao carrinho
        </button>
      </div>
    )
  }

  return (
    <details className="card">
      <summary className="card-titulo">
        Trechos usados da base de receitas ({acao.dados.trechos.length})
      </summary>
      {acao.dados.trechos.map((t, i) => (
        <pre key={i} className="trecho">{t}</pre>
      ))}
    </details>
  )
}

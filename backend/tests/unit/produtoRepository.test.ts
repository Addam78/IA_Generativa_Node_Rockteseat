import { describe, it, expect, beforeAll } from 'vitest'
import { produtosSimilares, setarEmbedding, todosProdutos } from '../../src/repositories/produtoRepository.js'

// Embeddings fake de 2 dimensões, só para controlar o score.
// Contra a consulta [1, 0]: produto 0 dá 1.0, produto 1 dá ~0.9 e produto 2 dá 0.
beforeAll(() => {
  setarEmbedding(0, [1, 0])
  setarEmbedding(1, [0.9, 0.436])
  setarEmbedding(2, [0, 1])
})

describe('produtosSimilares', () => {
  it('ordena do mais para o menos similar', () => {
    const [primeiro, segundo] = produtosSimilares([1, 0])
    expect(primeiro?.similaridade).toBeGreaterThan(segundo?.similaridade ?? 0)
  })

  it('corta quem ficou longe do primeiro colocado', () => {
    const nomes = produtosSimilares([1, 0]).map(p => p.nome)
    const catalogo = todosProdutos()

    expect(nomes).toContain(catalogo[0]?.nome)
    expect(nomes).toContain(catalogo[1]?.nome)
    // 0 de score contra topo 1.0 fica muito abaixo do corte de 0.85
    expect(nomes).not.toContain(catalogo[2]?.nome)
  })

  it('respeita o limite', () => {
    expect(produtosSimilares([1, 0], { limite: 1, corte: 0 })).toHaveLength(1)
  })

  it('ignora produtos sem embedding', () => {
    // só 3 produtos receberam embedding no beforeAll
    expect(produtosSimilares([1, 0], { corte: 0 })).toHaveLength(3)
  })
})

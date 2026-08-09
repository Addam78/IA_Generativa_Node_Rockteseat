import { describe, it, expect } from 'vitest'
import { cosineSimilarity } from '../../src/utils/similarity.js'

describe('cosineSimilarity', () => {
  it('retorna 1 para vetores iguais', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1)
  })

  it('ignora a escala do vetor', () => {
    // o que importa é a direção, não o tamanho
    expect(cosineSimilarity([1, 2, 3], [2, 4, 6])).toBeCloseTo(1)
  })

  it('retorna 0 para vetores perpendiculares', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
  })

  it('retorna -1 para vetores opostos', () => {
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1)
  })

  it('retorna 0 (e não NaN) quando um vetor é todo zero', () => {
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0)
  })
})

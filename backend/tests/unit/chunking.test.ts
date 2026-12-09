import { describe, it, expect } from 'vitest'
import { dividirEmChunks } from '../../src/utils/chunking.js'

describe('dividirEmChunks', () => {
  // tamanho 3 força um chunk por parágrafo; com o padrão de 800 eles seriam agrupados.
  it('separa por parágrafo quando não cabe junto', () => {
    expect(dividirEmChunks('um\n\ndois\n\ntrês', 3)).toEqual(['um', 'dois', 'três'])
  })

  it('junta parágrafos curtos até o limite', () => {
    expect(dividirEmChunks('um\n\ndois', 100)).toEqual(['um\n\ndois'])
  })

  // Este é o bug que já apareceu: com CRLF, o arquivo inteiro virava um chunk só
  // e estourava o limite de tokens do modelo de embedding.
  it('separa igual com quebra de linha do Windows (CRLF)', () => {
    expect(dividirEmChunks('um\r\n\r\ndois', 3)).toEqual(['um', 'dois'])
  })

  it('descarta linhas vazias', () => {
    expect(dividirEmChunks('um\n\n\n\n   \n\ndois', 3)).toEqual(['um', 'dois'])
  })

  it('retorna lista vazia para texto vazio', () => {
    expect(dividirEmChunks('')).toEqual([])
  })
})

// Divide o texto em blocos por parágrafo, juntando até `tamanho` caracteres.
// O \r?\n é por causa do CRLF do Windows: sem ele o arquivo inteiro vira um chunk só
// e estoura o limite de tokens do modelo de embedding.
export function dividirEmChunks(texto: string, tamanho = 800): string[] {
  const paragrafos = texto.split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(Boolean)
  const chunks: string[] = []
  let atual = ''

  for (const paragrafo of paragrafos) {
    if (atual && (atual.length + paragrafo.length + 2) > tamanho) {
      chunks.push(atual)
      atual = paragrafo
    } else {
      atual = atual ? `${atual}\n\n${paragrafo}` : paragrafo
    }
  }
  if (atual) chunks.push(atual)

  return chunks
}

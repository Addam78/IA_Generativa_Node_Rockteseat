// Executa a tarefa em lotes em vez de disparar tudo de uma vez.
// Sem isso, indexar os 52 produtos + os chunks das receitas ao mesmo tempo dispara ~56
// requisições simultâneas na NVIDIA e volta 429 (rate limit) em algumas delas.
export async function emLotes<T>(
  itens: T[],
  tarefa: (item: T, index: number) => Promise<unknown>,
  tamanhoLote = 8
): Promise<PromiseSettledResult<unknown>[]> {
  const resultados: PromiseSettledResult<unknown>[] = []

  for (let i = 0; i < itens.length; i += tamanhoLote) {
    const lote = itens.slice(i, i + tamanhoLote)
    resultados.push(
      ...(await Promise.allSettled(lote.map((item, j) => tarefa(item, i + j))))
    )
  }

  return resultados
}

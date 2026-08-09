import type { Mensagem, RespostaChat } from './types'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3333'

export async function enviarMensagem(message: string, historico: Mensagem[]): Promise<RespostaChat> {
  const res = await fetch(`${API_URL}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // O backend é stateless: o histórico vai junto a cada request.
    // Mando só role e content porque as acoes já foram renderizadas aqui.
    body: JSON.stringify({
      message,
      historico: historico.map(m => ({ role: m.role, content: m.content })),
    }),
  })

  if (!res.ok) {
    throw new Error(`A API respondeu ${res.status}`)
  }

  return res.json()
}

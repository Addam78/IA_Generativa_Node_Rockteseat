import { useState, useRef, useEffect } from 'react'
import { enviarMensagem } from './api'
import { CardAcao } from './components/CardAcao'
import type { Mensagem } from './types'
import './App.css'

// Só perguntas que a base de receitas (static/receitas.md) consegue responder -
// sugestão que cai fora do arquivo vira resposta vazia logo no primeiro clique.
const SUGESTOES = [
  'Quero fazer uma feijoada',
  'Como faço uma moqueca de peixe?',
  'Como faço um arrumadinho nordestino?',
  'O que comprar junto com pão francês?',
]

export default function App() {
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [texto, setTexto] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [carrinho, setCarrinho] = useState<string[]>([])

  const fimDaLista = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fimDaLista.current?.scrollIntoView({ behavior: 'smooth' })
  }, [mensagens, carregando])

  function adicionarAoCarrinho(nome: string) {
    setCarrinho(atual => (atual.includes(nome) ? atual : [...atual, nome]))
  }

  async function enviar(pergunta: string) {
    if (!pergunta.trim() || carregando) return

    const novaMensagem: Mensagem = { role: 'user', content: pergunta }
    // Guardo o histórico antes do setState porque o backend precisa dele sem
    // a mensagem atual - ela vai no campo `message`.
    const historico = mensagens

    setMensagens([...historico, novaMensagem])
    setTexto('')
    setErro(null)
    setCarregando(true)

    try {
      const { resposta, acoes } = await enviarMensagem(pergunta, historico)
      setMensagens(atual => [...atual, { role: 'assistant', content: resposta, acoes }])
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao falar com a API')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <h1 className="logo">🛒 Grocery AI</h1>

        <section className="carrinho">
          <h2>Meu carrinho ({carrinho.length})</h2>
          {carrinho.length === 0 ? (
            <p className="vazio">Nenhum item ainda.</p>
          ) : (
            <ul>
              {carrinho.map(nome => (
                <li key={nome}>
                  <span>{nome}</span>
                  <button
                    className="remover"
                    onClick={() => setCarrinho(atual => atual.filter(i => i !== nome))}
                    aria-label={`Remover ${nome}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="dica">
          💡 O assistente decide sozinho se busca produtos, consulta receitas ou monta um carrinho.
        </p>
      </aside>

      <main className="conteudo">
        <header>
          <h2>Assistente de Compras</h2>
          <p>Seu chef pessoal e buscador de produtos</p>
        </header>

        <div className="mensagens">
          {mensagens.length === 0 && (
            <div className="boas-vindas">
              <span className="robo">🤖</span>
              <h3>Olá! Sou seu assistente culinário</h3>
              <p>Posso te ajudar com receitas e buscar produtos do catálogo.</p>
              <div className="sugestoes">
                {SUGESTOES.map(s => (
                  <button key={s} onClick={() => enviar(s)}>{s}</button>
                ))}
              </div>
            </div>
          )}

          {mensagens.map((m, i) => (
            <div key={i} className={`mensagem ${m.role}`}>
              <div className="balao">{m.content}</div>
              {m.acoes?.map((acao, j) => (
                <CardAcao key={j} acao={acao} onAdicionar={adicionarAoCarrinho} />
              ))}
            </div>
          ))}

          {carregando && <div className="mensagem assistant"><div className="balao pensando">Pensando…</div></div>}
          {erro && <div className="erro">{erro}</div>}

          <div ref={fimDaLista} />
        </div>

        <form
          className="entrada"
          onSubmit={e => {
            e.preventDefault()
            enviar(texto)
          }}
        >
          <input
            value={texto}
            onChange={e => setTexto(e.target.value)}
            placeholder="Digite sua mensagem..."
            disabled={carregando}
          />
          <button type="submit" disabled={carregando || !texto.trim()}>Enviar</button>
        </form>
      </main>
    </div>
  )
}

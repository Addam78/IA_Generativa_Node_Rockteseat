# Frontend

Front em React + Vite que conversa com a rota `POST /chat` do [backend](../backend).

> ⚠️ **Ainda em ajuste, não estável.** Veja o [README principal](../README.md) para o status completo do projeto e para testar pelo backend ([Scalar](../README.md#documentação-interativa-scalar) ou `curl`) enquanto isso.

## Como rodar

```bash
yarn install
yarn dev
```

Abre em `http://localhost:5173`. Precisa do backend rodando em `http://localhost:3333` (configurável em `.env`, veja `.env.example`).

## Estrutura

```
src/
├── api.ts                   # Client do POST /chat
├── App.tsx                  # Tela do chat + carrinho
└── components/CardAcao.tsx  # Renderiza cada ação devolvida pelo agente
```

Stack: React, TypeScript, Vite, Oxlint.

# AnimaSom · Agenda

Aplicação de gestão de eventos da **AnimaSom** — agenda visual, clientes, receitas e relatórios, com início de sessão protegido no servidor.

🔗 **Demo:** https://d378ehyvlm8n9t.cloudfront.net
👤 **Acesso:** utilizador `animasom` · palavra-passe `animasom`

## Funcionalidades

- **Login** — autenticação no servidor (token de sessão assinado, validade 12 h)
- **Painel** — KPIs (eventos do mês, receita, por realizar, realizados), próximos eventos e distribuição por tipo
- **Eventos** — lista com pesquisa e filtros (estado, tipo), criação/edição/eliminação. Formulário igual ao de referência: Data (Dia da Semana e Mês automáticos), Tipo de Evento (16 tipos, incl. **Aluguer**), Estado (Confirmado / Realizado), Nome do Cliente, **Contato** (telefone ou email), Local, Zona, Preço (€) e Notas
- **Realizados** — catálogo automático dos eventos já realizados: ao passar a data do evento (fuso Europe/Lisbon) o evento passa automaticamente para aqui, agrupado por **Ano → Mês → Dia**, com filtros por ano/mês, pesquisa, total por mês e edição
- **Clientes** — agregados automaticamente dos eventos, com contactos, nº de eventos e valor total
- **Locais** — registo pessoal dos locais por onde já passou (nome, zona/região, data da visita e notas), com pesquisa, edição e eliminação
- **Relatórios** — receita total, eventos realizados, por realizar, receita por tipo e **PDF por mês** (escolha do mês; exportação apenas em PDF)
- **Definições** — alteração da palavra-passe (guardada cifrada no servidor; as sessões abertas terminam ao alterar)

## Stack

- **Frontend:** SPA em JavaScript puro (ES modules), sem build step — HTML + CSS + JS
- **Backend:** função serverless Node.js 24 (`functions/api`) com dispatch por ações
- **Base de dados:** PostgreSQL (tabela `events`, criada automaticamente no primeiro acesso)
- **Plataforma:** [OpenKBS](https://platform.openkbs.com) (site estático + funções + Postgres)

## Estrutura

```
index.html             # aplicação (raiz do repositório — GitHub Pages)
404.html               # fallback de rotas no GitHub Pages (cópia do index)
manifest.webmanifest   # PWA (instalação no telemóvel)
sw.js                  # service worker (offline do ecrã base)
icons/                 # ícones da app (192/512/maskable/apple)
assets/                # frontend
  app.css              # design system
  app.js               # router + shell + login
  api.js               # cliente da API
  ui.js                # componentes (modal, toast, badges, ícones)
  dashboard.js         # painel
  events.js            # lista + formulário de evento
  realizados.js        # catálogo de eventos realizados (por dia, mês e ano)
  clients.js           # clientes
  locais.js            # registo de locais
  reports.js           # relatórios
  settings.js          # definições (alterar palavra-passe)
  pdf.js               # gerador de PDF mensal (sem dependências)
functions/api/
  index.mjs            # API (auth, eventos, dashboard, clientes)
  package.json
openkbs.json           # configuração do projeto OpenKBS
```

## Publicar no GitHub Pages

1. Extrair o zip para a **raiz do repositório** (o `index.html` tem de ficar na raiz, não dentro de uma pasta).
2. No repositório: **Settings → Pages → Build and deployment → Deploy from a branch**, escolher `main` (ou `master`) e a pasta `/ (root)`.
3. A app fica disponível em `https://<utilizador>.github.io/<repositorio>/` — funciona também em subpastas, o router adapta-se automaticamente.
4. O login e os dados continuam a funcionar: o backend (API + PostgreSQL) está alojado no OpenKBS e aceita pedidos de qualquer origem.

> Nota: o GitHub Pages aloja apenas o frontend. A API e a base de dados vivem no projeto OpenKBS (`functions/api` + Postgres). Para ter o backend próprio, ver abaixo.

## Instalar no telemóvel (PWA)

A aplicação é instalável como app (Progressive Web App), com o nome **Agenda**, ícone próprio e funcionamento offline do ecrã base:

- **Android (Chrome):** abrir o site → menu ⋮ → **"Instalar aplicação"** / "Adicionar ao ecrã principal".
- **iPhone (Safari):** abrir o site → botão **Partilhar** → **"Adicionar ao ecrã principal"**.

Ficheiros envolvidos: `manifest.webmanifest`, `sw.js` (service worker) e `icons/`. Os pedidos à API nunca são cacheados — os dados estão sempre atualizados.

## Correr o backend (OpenKBS)

1. Instalar o CLI OpenKBS e autenticar num projeto próprio.
2. Ajustar `projectId` em `openkbs.json` (e o URL da API em `assets/api.js` após o primeiro deploy da função).
3. Deploy:

```bash
openkbs deploy          # serviços (Postgres, storage) + função + site
openkbs fn deploy api   # só a função
openkbs site deploy     # só o site
```

O acesso inicial é `animasom` / `animasom`, semeado na base de dados (tabela `app_auth`) com hash scrypt + salt no primeiro arranque. A palavra-passe pode ser alterada em **Definições** dentro da app; ao alterá-la, todos os tokens de sessão anteriores deixam de ser válidos.

---

© AnimaSom — Animação & Som para eventos
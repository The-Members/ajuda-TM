# Contrato: ajuda e IA em todas as telas

Fonte única para as frentes A (painel `<tm-assist>` no shell), B (The Members IA embutida), C (backend da ajuda no `agent-tm`) e D (fábrica de conteúdo). Mudou algo aqui, avise as outras frentes.

Design aprovado: https://claude.ai/artifact/Arjo7wSQAtVQXfrABLLny1

## 1. Chave de tela

Formato: `app:caminho[#aba]`

- `app`: `admin` (admin-TM), `ai` (agent-tm, `/ai/*` e `/crm/*`), `mentoria` (`/app/*`), `player` (`/theplayer/*`).
- `caminho`: o pathname em minúsculas, sem barra final e sem query string. Segmento dinâmico (número, UUID, Snowflake, hash) vira `:id`.
- `aba`: opcional. Vem de `?tab=` (Checkout), `?section=` (Minha conta) ou `?index=` (Plataforma). Sub-aba entra depois de um ponto.
- Na Plataforma, `?index=N` vira nome: `0` conteudo, `1` community, `2` settings, `3` reports, `4` assessments, `5` tools.

Exemplos:

| Tela | Chave |
|---|---|
| Vendas do checkout | `admin:/checkout#vendas` |
| Criar curso | `admin:/content/create/course` |
| Alunos da plataforma | `admin:/plataformas/edit/:id#community.alunos` |
| Editar produto | `admin:/produto/edit/:id` |
| Minha conta, plano | `admin:/minhaconta#plan` |
| Agentes de IA | `ai:/ai/agentes` |

Resolução (do mais específico para o mais geral): chave completa, depois sem a sub-aba, depois sem a aba, depois o caminho pai. O backend faz essa busca e devolve a chave que casou.

## 2. API de leitura (agent-tm, middleware `tm-auth`)

A chave vai em query string (ela tem barras e `#`).

### `GET /ai/api/ajuda/tela?chave={chave}&idioma=pt`

Sempre `200`. Sem tutorial, `tutorial` vem `null` (o painel mostra o estado vazio).

```json
{
  "chave": "admin:/content/create/course",
  "chave_resolvida": "admin:/content/create/course",
  "titulo_tela": "Novo curso",
  "tutorial": {
    "titulo": "Como criar um curso",
    "resumo": "Em três passos seu curso fica pronto para receber módulos e aulas.",
    "passos": ["Dê um nome ao curso.", "Envie a capa.", "Escolha quem tem acesso e publique."],
    "texto_html": "<p>...</p>",
    "video_curto": { "url": "https://...", "poster": "https://...", "duracao_s": 45 },
    "video_longo": { "url": "https://...", "poster": "https://...", "duracao_s": 360, "titulo": "Aula completa: cursos, módulos e aulas" },
    "relacionados": [{ "chave": "admin:/content/create/course/module", "titulo": "Como criar um módulo" }],
    "atualizado_em": "2026-12-06T12:00:00Z",
    "url_pagina": "/ai/ajuda?chave=admin%3A%2Fcontent%2Fcreate%2Fcourse"
  }
}
```

`video_curto` e `video_longo` podem ser `null`. `texto_html` já vem sanitizado.

### `GET /ai/api/ajuda/busca?q={texto}&idioma=pt`

```json
{ "resultados": [{ "chave": "...", "titulo": "...", "trecho": "...", "url_pagina": "..." }] }
```

### `GET /ai/ajuda?chave={chave}`

Página cheia do mesmo conteúdo ("abrir em outra aba"). Sem `chave`, lista todos os tutoriais.

### `POST /ai/api/ajuda/eventos`

Uso do painel, para o painel de status: `{ "tipo": "abriu_painel" | "viu_video_curto" | "viu_video_longo" | "perguntou_ia" | "chamou_humano" | "enviou_audio", "chave": "..." }`. Resposta `204`.

`enviou_audio`: a pessoa mandou uma mensagem de voz para a The Members IA (botão do microfone, até 2 minutos). Quem grava é o backend, na hora do envio, com a tela onde a pessoa estava (fora do painel, `ai:/ai/themembers-ai`): o painel não precisa mandar este evento. O áudio é transcrito, o texto vira a mensagem e o arquivo é apagado depois da transcrição.

## 3. Mensagens entre o painel e a The Members IA (iframe, mesma origem)

O painel carrega `/ai/themembers-ai?embed=1` em um iframe. Toda mensagem é `postMessage` com `{ origem: "tm-assist", tipo, ... }` e só é aceita se `event.origin` for a própria origem.

| Direção | `tipo` | Dados | Para quê |
|---|---|---|---|
| painel para IA | `tela` | `{ chave, titulo, entidade: { tipo, id } \| null }` | Enviado ao carregar e a cada navegação. |
| painel para IA | `pedido` | `{ texto }` | Botão "Fazer isso para mim" da aba Ajuda: o texto (até 500 caracteres) entra no campo da conversa, sem enviar. Se a IA ainda não avisou `pronto`, o painel guarda e manda depois. |
| IA para painel | `pronto` | nenhum | Iframe carregou; o painel reenvia `tela` e manda o `pedido` guardado. |
| IA para painel | `abrir_ajuda` | `{ chave }` | A IA citou um tutorial; o painel troca para a aba Ajuda. |
| IA para painel | `dados_alterados` | `{ area }` | Uma ação mudou dados; o painel dispara `tm-shell:dados-alterados` em `window` para o app recarregar. |
| IA para painel | `chamar_humano` | `{ resumo }` | O painel abre o Intercom com `Intercom('showNewMessage', resumo)`. |
| IA para painel | `destacar` | `{ texto }` | "Mostrar onde fica": o painel procura na tela o botão, campo, aba ou menu com esse nome, rola até ele e destaca por 8 segundos. Sem achar, avisa no próprio painel. |

`entidade.tipo`: `curso`, `modulo`, `aula`, `produto`, `oferta`, `plataforma`, `aluno`.

Como a The Members IA cumpre isto (Frente B, `agent-tm`, branch `feat/assistant-everywhere`):

- Origem: em produção é a mesma. Em local as portas são diferentes, então a página embutida aceita e responde só para a própria origem ou a do painel (`App\Support\AdminPanel::origin()`, que vem de `SHELL_SCRIPT_URL`). O painel faz o mesmo com a origem do `agent-tm`.
- Moldura: com `?embed=1` a resposta leva `Content-Security-Policy: frame-ancestors 'self' {origem do painel}`.
- `pronto` sai depois que o Livewire sobe. A `tela` que chegar antes disso fica guardada e vale no próximo pedido.
- `tela`: a `chave` é normalizada no backend (mesma regra da seção 1). `titulo` vai até 80 caracteres. `entidade` fora da lista acima é ignorada.
- `abrir_ajuda` sai no clique do link do tutorial que a IA citou (`/ai/ajuda?chave=`), não sozinho. Fora do painel o mesmo link abre a página cheia.
- `dados_alterados.area` é a área do assistente da ferramenta que rodou: `conteudo`, `alunos`, `checkout`, `checkout_produtos`, `checkout_conta`, `eventos`, `videos`, `ias`, `crm`, `funis`, `contatos`, `conversas`, `automacoes`, `campanhas`, `integracoes`, `visual`, `mentoria` ou `geral`. Uma mensagem por área, uma vez por alteração feita.
- `destacar` sai no clique do link `[Mostrar onde fica](#mostrar=Nome+do+botão)` que a IA escreve (só dentro do painel e com tela conhecida; a regra vai no bloco "Tela atual" das instruções). O painel compara pelo nome visível, sem acento nem maiúsculas, e nunca usa o texto como seletor.
- Sugestões da tela vazia: dentro do painel vêm da tela (`AssistantSuggestions::forScreen`): tutorial da tela, item aberto e área. Fora dele, dos números da conta.
- `chamar_humano` sai uma vez quando a IA passa o caso, e de novo a cada clique em "Falar com o time". O `resumo` começa com `Tela: {titulo} ({chave})` quando há tela. O evento `chamou_humano` é gravado pelo backend nessa hora: o painel não precisa mandar `POST /ai/api/ajuda/eventos` para ele.

## 4. Repositório de conteúdo (`ajuda-TM`)

```
telas.yml
telas/<slug>/texto.md
telas/<slug>/roteiro.ts
```

`telas.yml`, uma entrada por tela:

```yaml
- chave: admin:/content/create/course
  slug: criar-curso
  titulo_tela: Novo curso
  area: conteudo
  prioridade: 1
  fontes:
    - admin-TM/src/pages/content/create/course/**
    - admin-TM/src/components/Templates/Course/**
  flag: null
```

`texto.md` com frontmatter:

```markdown
---
titulo: Como criar um curso
resumo: Em três passos seu curso fica pronto para receber módulos e aulas.
passos:
  - Dê um nome ao curso.
  - Envie a capa.
  - Escolha quem tem acesso e publique.
video_curto: { url: null, poster: null, duracao_s: null }
video_longo: { url: null, poster: null, duracao_s: null, titulo: null }
relacionados: [admin:/content/create/course/module]
idioma: pt
---

Texto completo em Markdown.
```

`php artisan ajuda:sincronizar {caminho}` lê `telas.yml` e os `texto.md`, grava as tabelas e reindexa a base vetorial global. O caminho padrão vem de `AJUDA_CONTEUDO_PATH`.

## 5. Flags (Pennant, api-TM)

- `ajuda:painel`: mostra o botão Ajuda e o painel.
- `ia:todas-telas`: mostra o botão e a aba The Members IA no painel. Atalho: Ctrl+J (Cmd+J no Mac).
- `mcp:clientes` (já existia): com ela, o fim do tutorial mostra "Conectar seu app de IA", que leva para `/construir-com-ia/mcp`.

Sem a flag, o topo continua com o link antigo da Central de Ajuda.

## 6. Regras de texto

Português simples, frases curtas, "você", sem travessão, sem emoji. Dados de exemplo fictícios (Ana Souza, valores redondos).

## 8. Central de ajuda interna (guias)

A central vive dentro do dashboard: o painel `<tm-assist>` mostra o guia da tela e tem um modo de tela cheia com início, áreas, busca e guia. O conteúdo vem da base escrita pela equipe de atendimento, importada por `yarn importar` para `guias/<idioma>/`.

### 8.1 Arquivos de conteúdo

- `guias/<idioma>/central.yml`: `comece_por_aqui` (lista de slugs) e `areas` (em ordem), cada uma com `slug`, `rotulo`, `titulo`, `descricao`, `onde` e `guias` (slugs em ordem; a ordem define anterior e próximo). Área sem guias aparece como "em produção".
- `guias/<idioma>/<area>/<slug>.yml`: um guia. Formato em `scripts/lib/guia.ts` (`Guia`, `Secao`, `Bloco`, `Passo`, `Marca`).
- `guias.yml` (na raiz, opcional por guia): mapa `slug -> { setup: "nome" (opcional), telas: [chave de tela], pedido_ia: "texto" | null, antigos: [URL da central antiga] }`.
- `setup` (opcional, minúsculas, ex.: `setup: checkout`): marca o guia como guia de configuração. Na tela, ele aparece primeiro para quem ainda não concluiu aquela configuração e some para quem já concluiu. Hoje existe `checkout` (cadastro para receber, verificação de identidade e regularização cadastral). Guia de uso não leva `setup`.
- Área `telas` ("Tours das telas"): um guia curto por tela ou aba, com slug `telas/<nome>`, ligado à chave da tela em `guias.yml`. O painel mostra esse guia no botão "Tour: <nome da aba>", ao lado do título da tela; sem ele, vale o primeiro guia da tela. O tour fala da tela (o que é, o que cada bloco mostra, o que dá para fazer ali), não de uma tarefa. Formato: uma seção com um bloco `passos` de 3 a 5 itens; cada item tem `titulo`, `onde`, um `texto` e uma `figura` com o destaque daquele bloco, e pode ter um `aviso` como dica. O painel conta 20 segundos por passo.
- Prints: só os guias com `setup: checkout` mostram a faixa amarela "Seu cadastro está quase pronto". Os prints dos guias de uso e dos tours saem de uma conta com o cadastro do checkout concluído (cenário com `/v1/organizations/status` em `completed`, como `cenarios/cadastro-concluido.yml`).
- `img/<pasta>/<n>.<idioma>.<formato>`: prints. No guia, `figura.imagem` vem sem idioma nem extensão (`criar-curso/1`). Print no tema claro, quando existir: `img/<pasta>/<n>.<idioma>.claro.<formato>`; o guia marca com `figura.claro: true`.
- Slug do guia: `area/nome` (ex.: `plataformas/criar-curso`).
- HTML dentro do guia: só `p, strong, b, em, i, a, code, br, ul, ol, li, span, small`. Links internos usam `href="guia:area/nome"`, `href="guia:area/nome#secao"`, `href="area:slug"` ou `href="central:"`. O backend limpa o HTML na sincronização e devolve esses links como estão; quem desenha a tela resolve.

### 8.2 API (agent-tm, mesmas regras de `tm-auth` e de origem das outras rotas da ajuda)

`GET /ai/api/ajuda/central?idioma=pt`

```json
{
  "areas": [{ "slug": "plataformas", "rotulo": "Área de membros", "titulo": "Plataformas", "descricao": "...", "onde": "Menu › Plataformas", "total": 79,
              "guias": [{ "slug": "plataformas/criar-curso", "titulo": "Como criar um curso", "resumo": "..." }] }],
  "comece_por_aqui": [{ "slug": "...", "titulo": "...", "resumo": "..." }],
  "mais_acessados": [{ "slug": "...", "titulo": "...", "area": "Plataformas" }],
  "mais_buscados": ["criar curso", "cupom"],
  "base_imagens": "https://.../ajuda/img"
}
```

`mais_acessados` (até 6, últimos 30 dias, evento `viu_guia`) e `mais_buscados` (até 8 termos com resultado, últimos 30 dias) vêm vazios enquanto não houver dado real. Nunca inventar.

`GET /ai/api/ajuda/guia?slug=plataformas/criar-curso&idioma=pt`: `200` com

```json
{
  "guia": {
    "slug": "plataformas/criar-curso", "titulo": "...", "resumo": "...", "fatos": ["<b>2</b> campos obrigatórios"],
    "area": { "slug": "plataformas", "titulo": "Plataformas" },
    "secoes": [{ "id": "passo-a-passo", "rotulo": "Como fazer", "titulo": "Passo a passo", "nota": "...", "blocos": [] }],
    "relacionados": [{ "slug": "...", "titulo": "...", "resumo": "...", "area": "Plataformas" }],
    "anterior": { "slug": "...", "titulo": "..." }, "proximo": { "slug": "...", "titulo": "..." },
    "pedido_ia": "Crie um curso chamado ...", "atualizado_em": "2026-12-06",
    "url_pagina": "/ai/ajuda/plataformas/criar-curso"
  },
  "base_imagens": "https://.../ajuda/img"
}
```

`404` com `{ "guia": null }` quando o slug não existe. URL de um print: `{base_imagens}/{imagem}.{idioma}.{formato}` (com `.claro` antes do formato quando `claro` for verdadeiro e o tema for claro).

`GET /ai/api/ajuda/tela?chave=...`: continua como na seção 2 e ganha `"guias": [{ "slug", "titulo", "resumo" }]`, os guias ligados à tela resolvida (pelo `guias.yml`), na ordem da central. O primeiro é o guia principal da tela. Lista vazia quando não houver.

`GET /ai/api/ajuda/busca?q=...`: cada resultado passa a ser `{ "slug", "titulo", "resumo", "area", "trecho" }` (guias). Mantém `chave` e `url_pagina` por compatibilidade quando houver.

`POST /ai/api/ajuda/eventos`: além dos tipos da seção 2, aceita

| `tipo` | Campos | Quando |
|---|---|---|
| `viu_guia` | `guia` | Abriu um guia (painel, central ou página). |
| `tempo_guia` | `guia`, `segundos` (1 a 3600) | Saiu do guia; só o tempo com a tela visível. |
| `buscou` | `termo`, `resultados` (quantos) | Busca enviada (depois de parar de digitar). |
| `clicou_busca` | `termo`, `guia` | Clicou em um resultado. |
| `avaliou_guia` | `guia`, `util` (bool), `motivo` (texto curto, opcional) | "Isso ajudou?" |
| `clicou_ia` | `guia` | Clicou em "Faça com a IA". |

Todos aceitam `origem`: `painel`, `central` ou `pagina`. `chave` continua opcional nesses tipos.

### 8.3 Páginas (agent-tm)

- `GET /ai/ajuda`, `GET /ai/ajuda/{area}`, `GET /ai/ajuda/{area}/{guia}`: central pública, só leitura, sem login, no mesmo desenho do painel (DS v2, claro e escuro). `?chave=` antigo redireciona para o guia da tela.
- `GET /ai/ajuda/desempenho`: só organização interna. Guias mais acessados, ranking do que foi buscado, buscas sem resultado, tempo médio de tela por guia, taxa de "ajudou", cliques em "Faça com a IA" e pedidos de humano por tela.

### 8.4 Abrir a ajuda de qualquer lugar do dashboard

`window.dispatchEvent(new CustomEvent('tm-shell:ajuda', { detail: { guia: 'plataformas/criar-curso' } }))` abre o painel no guia, sem trocar de página. `detail.central: true` abre o modo de tela cheia. O endereço ganha `?ajuda=<slug>` (ou `?ajuda=central`) para compartilhar e voltar com o botão do navegador.
